import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeHost } from './host-fixture.ts'
import { changePreference, readPreferences } from '../src/host/preferences.ts'
import { dataDir, writeJson } from '../src/host/store.ts'
import { emptyPreferences } from '../src/shared/preferences.ts'
import { loadPrices, priceTableSnapshot, resetPrices } from '../src/client/prices.ts'
import type { HelperApi } from '../src/client/api.ts'
import type { ClientContext, ConversationSlotProps, SlotRegistration } from '../src/client/dsh.ts'

const homes: string[] = []
async function setup() {
  const home = await mkdtemp(join(tmpdir(), 'dmh-m5-profile-'))
  homes.push(home)
  return { home, ...makeHost({ home, profile: 'a' }) }
}

afterEach(async () => {
  vi.unstubAllGlobals()
  for (const home of homes.splice(0)) await rm(home, { recursive: true, force: true })
})

describe('M5 local preferences', () => {
  it('defaults to native, serializes independent edits and keeps route identities separate across profiles', async () => {
    const { ctx, home, state } = await setup()
    const second = makeHost({ home, profile: 'b' })
    expect(await readPreferences(ctx)).toEqual(emptyPreferences())
    const ref = { routeId: 'first', modelId: 'same' }
    const other = { ...ref, routeId: 'second' }
    await Promise.all([
      changePreference(ctx, { kind: 'favorite', ref: { ...ref, canonicalId: 'display-only' }, enabled: true }),
      changePreference(ctx, { kind: 'favorite', ref: other, enabled: true }),
      changePreference(ctx, { kind: 'hide', ref, enabled: true }),
      changePreference(ctx, { kind: 'enhanced', enabled: true }),
      changePreference(ctx, { kind: 'group', groupId: 'selected' }),
    ])
    const fresh = makeHost({ home, profile: 'a' })
    expect(await readPreferences(fresh.ctx)).toEqual({
      version: 1, favorites: [other, ref], hidden: [ref], recent: [], lastGroup: 'selected', enhanced: true,
    })
    expect(await readPreferences(second.ctx)).toEqual(emptyPreferences())
    expect(state.mutateCalls).toHaveLength(0)
    expect((await changePreference(ctx, { kind: 'favorite', ref, enabled: false })).favorites).toEqual([other])
  })

  it('keeps recents unique and bounded and does not overwrite an unknown file version', async () => {
    const { ctx } = await setup()
    const visit = (modelId: string) => changePreference(ctx, { kind: 'recent', enabled: true, ref: { modelId, routeId: 'x' } })
    for (let i = 0; i < 22; i++) await visit('id-' + i)
    const { recent } = await visit('id-3')
    expect(recent).toHaveLength(20)
    expect(recent[0]?.modelId).toBe('id-3')
    expect(new Set(recent.map(m => m.modelId)).size).toBe(20)
    await expect(visit('')).rejects.toMatchObject({ code: 'models-helper/bad-request' })
    await writeJson(join(dataDir(ctx), 'preferences.json'), { version: 2 })
    await expect(visit('ok')).rejects.toMatchObject({ code: 'models-helper/unavailable' })
    await expect(readPreferences(ctx)).rejects.toMatchObject({ code: 'models-helper/unavailable' })
  })

  it('discards an old connection price response after reconnect', async () => {
    let resolve!: () => void
    const late = new Promise<void>(yes => { resolve = yes })
    const response = (route: string) => ({ ok: true, value: { routes: [{ route }] } })
    const api = { call: vi.fn().mockReturnValueOnce(late.then(() => response('old'))).mockResolvedValueOnce(response('new')) }
    const first = loadPrices(api as HelperApi, true)
    resetPrices()
    await loadPrices(api as HelperApi, true)
    resolve()
    await first
    expect(priceTableSnapshot().table?.routes.map(row => row.route)).toEqual(['new'])
    resetPrices()
  })
})

it('pairs the global panel, sidebar and settings without claiming the conversation or fetching a catalog', async () => {
  const entries = new Map<string, SlotRegistration>()
  const key = 'dsh-models-helper'
  // rc.4 list seats use id. Keyed seats (main and provider-card) use key.
  const seats = new Map<string, Partial<SlotRegistration>>([
    ['main', { key }],
    ['sidebar.panellist', { id: key }],
    ['settings.section', { id: key }],
    ['settings.section.icon', { id: key }],
    ['settings.models.provider-card', { key: 'llm-pi-ai' }],
    ['settings.models.footer', { id: key }],
    ['conversation.chat.turnTail', { id: key + '-turn-cost' }],
    ['conversation.session.header.utilities', { id: key + '-session-cost' }],
  ])
  let header!: (props: ConversationSlotProps & { api: HelperApi }) => unknown
  const dispose: (() => void)[] = []
  let factory!: (require: (id: string) => unknown) => { apply(ctx: ClientContext): void }
  vi.stubGlobal('window', { __ModuleLoader__: { load: (def: { factory: typeof factory }) => { factory = def.factory } } })
  vi.resetModules()
  await import('../src/client/index.tsx')
  const selectPanel = vi.fn()
  const rpc = vi.fn()
  const context = {
    connection: { rpc: { call: rpc } },
    layout: { selectPanel },
    inject: (keys: string[], active: (c: unknown) => void) => { if (keys.includes('layout')) active(context) },
    locale: { bind: () => (key: string) => key, register: () => () => {} },
    slots: {
      register: (opts: SlotRegistration, component: typeof header) => {
        expect(entries.has(opts.name)).toBe(false)
        expect({ key: opts.key, id: opts.id }).toEqual(seats.get(opts.name))
        if (opts.name === 'conversation.session.header.utilities') header = component
        entries.set(opts.name, opts)
        return () => entries.delete(opts.name)
      },
      inject: (_: string, install: () => () => void) => { dispose.push(install()) },
    },
    effect: (setup: () => () => void) => { dispose.push(setup()) },
  }
  // Exercise the registered header before the first projection. The browser
  // fixture in test/m5-ui covers subsequent renders with React itself.
  factory(id => {
    expect(id).toBe('react')
    return { useState: (initial: unknown) => [initial, vi.fn()], useEffect: vi.fn() }
  }).apply(context as unknown as ClientContext)
  expect(new Set(entries.keys())).toEqual(new Set(seats.keys()))
  const useProjection = vi.fn(() => undefined)
  const read = vi.fn()
  const useSessions: NonNullable<ConversationSlotProps['useSessions']> = select => {
    read(select)
    return select({ byId: {} })
  }
  const injected = entries.get('conversation.session.header.utilities')!.inject!('session-a') as { api: HelperApi }
  expect(header({ ...injected, sessionId: 'session-a', t: k => k, useProjection, useSessions })).toBeNull()
  expect(useProjection).toHaveBeenCalledWith('modelsHelperUsage')
  expect(read).toHaveBeenCalledWith(expect.any(Function))
  const face = entries.get('settings.models.footer')!.inject!() as { open(route: string): boolean }
  expect(face.open('route')).toBe(true)
  expect(selectPanel).toHaveBeenCalledWith(key)
  expect(rpc).not.toHaveBeenCalled()
  for (const fn of dispose.reverse()) fn()
  expect(entries.size).toBe(0)
  expect(face.open('route')).toBe(false)
})
