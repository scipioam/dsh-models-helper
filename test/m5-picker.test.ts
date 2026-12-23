import { describe, expect, it, vi } from 'vitest'
import { emptyPreferences, type PreferenceChange } from '../src/shared/preferences.ts'
import type { GroupView } from '../src/shared/updates.ts'
import type { ClientContext, SlotRegistration } from '../src/client/dsh.ts'
import type { HelperApi } from '../src/client/api.ts'
import { registerPicker } from '../src/client/Picker.tsx'
import { appEn, appZh } from '../src/client/app-locales.ts'
import { pickerEn, pickerZh } from '../src/client/picker-locales.ts'
import { workspace } from '../src/client/workspace.ts'
import {
  effortOptions, pickerSections, requestSelection, submitChoice, type Directory, type DirectorySnapshot,
} from '../src/client/picker-state.ts'

const ref = (routeId: string, modelId = 'test/v1') => ({ routeId, modelId })
const model = {
  id: 'test/v1', name: 'Test Model',
  reasoning: { defaultEffort: 'low', efforts: [{ id: 'off', name: 'Off' }, { id: 'low', name: 'Low' }, { id: 'high', name: 'High' }] },
}
const directory: DirectorySnapshot = {
  current: { provider: 'chat', model: model.id, reasoningEffort: 'high' },
  pending: null, status: 'ready', failures: [],
  groups: ['chat', 'messages', 'responses', 'gemini', 'other'].map(id => ({ id, name: id, models: [model] })),
}
const group = (groupId: string, ...routes: string[]): GroupView => ({
  groupId, confirmed: true, name: 'Same name', go: false, access: 'binding',
  ignores: [], policy: { mode: 'manual' },
  members: routes.map(routeId => ({ routeId, configured: true, models: [] })),
})
const groups = [group('a', 'chat', 'messages', 'responses', 'gemini'), group('b', 'other')]
const prefs = {
  ...emptyPreferences(),
  favorites: [ref('other'), ref('messages'), ref('missing')],
  recent: [ref('other'), ref('chat'), ref('chat')],
}

describe('M5 session picker', () => {
  it('explains the native first choice and how to return to the enhanced menu in both locales', () => {
    expect(appZh['app.compat']).toMatch(/未选模型或当前模型已不可用.*原生列表.*先选.*再打开菜单/)
    expect(appEn['app.compat']).toMatch(/no model is selected or the current model is unavailable.*native list.*Select.*first.*reopen the menu/)
    expect(appZh['app.compat']).toContain(pickerZh['picker.title'])
    expect(appEn['app.compat']).toContain(pickerEn['picker.title'])
  })

  it('keeps the active group open, deduplicates shortcuts and never conflates accounts', () => {
    const sections = pickerSections(directory, groups, prefs, '')
    expect(sections.map(s => [s.key, s.open, s.rows.map(r => r.ref.routeId)])).toEqual([
      ['favorites', true, ['other', 'messages']],
      ['recent', true, ['chat']],
      ['group:a', true, ['chat', 'messages', 'responses', 'gemini']],
      ['group:b', false, ['other']],
    ])
    expect(sections[0]!.rows[0]!.current).toBe(false)
    expect(sections[1]!.rows[0]!.current).toBe(true)
  })

  it('renders only loaded DSH choices, hides shortcuts in search and expands every match', () => {
    const sections = pickerSections(directory, groups, { ...prefs, hidden: [ref('gemini')] }, 'Same TEST/v1')
    expect(sections.every(s => s.open)).toBe(true)
    expect(sections.flatMap(s => s.rows.map(r => r.ref.routeId))).toEqual(['chat', 'messages', 'responses', 'other'])
    expect(pickerSections(directory, groups, prefs, 'other')[0]?.rows.map(r => r.ref)).toEqual([ref('other')])
    expect(pickerSections(directory, groups, prefs, 'missing')).toEqual([])
  })

  it('ignores detached account associations and still identifies routes containing slashes', () => {
    const detached = group('old', 'a/b', 'a')
    detached.members[0]!.readOnly = 'detached'
    const state = {
      ...directory, groups: [
        { id: 'a/b', name: 'Route', models: [{ ...model, id: 'c' }] },
        { id: 'a', name: 'Route', models: [{ ...model, id: 'b/c' }] },
      ],
    }
    const sections = pickerSections(state, [detached], prefs, '')
    expect(sections.map(s => s.key)).toEqual(['route:a/b', 'group:old'])
    expect(sections[0]!.rows[0]!.key).not.toBe(sections[1]!.rows[0]!.key)
  })

  it('preserves current effort, resolves the target default and rejects stale or unlisted efforts', () => {
    expect(requestSelection(directory, ref('chat'))).toEqual({ unchanged: true, value: directory.current })
    expect(requestSelection(directory, ref('other'))).toEqual({
      unchanged: false, value: { provider: 'other', model: model.id, reasoningEffort: 'low' },
    })
    expect(requestSelection(directory, ref('chat'), 'low')?.value.reasoningEffort).toBe('low')
    expect(requestSelection(directory, ref('chat'), 'unknown')).toBeUndefined()
    expect(requestSelection(directory, ref('other'), 'high')).toBeUndefined()
    expect(requestSelection(directory, ref('missing'))).toBeUndefined()
    expect(requestSelection({ ...directory, pending: directory.current }, ref('other'))).toBeUndefined()
    expect(requestSelection({ ...directory, status: 'loading' }, ref('other'))).toBeUndefined()
  })

  it('honors provider-specific off restrictions and supports a directory without a default effort', () => {
    const state = {
      ...directory, current: { provider: 'deepseek-account', model: model.id, reasoningEffort: 'high' },
      groups: [{ id: 'deepseek-account', name: 'Account', models: [
        { ...model, reasoning: { efforts: model.reasoning.efforts } },
      ] }],
    }
    expect(effortOptions(state)?.choices.map(choice => choice.id)).toEqual([null, 'low', 'high'])
    expect(requestSelection(state, ref('deepseek-account'), 'off')).toBeUndefined()
    expect(requestSelection(state, ref('deepseek-account'), null)?.value).toEqual({
      provider: 'deepseek-account', model: model.id,
    })
  })

  it('follows the live session projection and discards late success after disconnect', async () => {
    let live = true
    let state = directory
    const select = vi.fn<Directory['select']>()
    const face: Directory = {
      store: { getSnapshot: () => state, subscribe: () => () => {} },
      load: vi.fn(), select,
    }
    const choose = (locked = false) => submitChoice(face, () => live, locked, ref('messages'))
    expect(await choose(true)).toBeUndefined()
    expect(select).not.toHaveBeenCalled()
    select.mockResolvedValueOnce({ ok: false, error: { code: 'session/writer-held' } })
    expect(await choose()).toBe('busy')
    expect(state.current?.provider).toBe('chat')
    select.mockResolvedValueOnce({ ok: true })
    expect(await choose()).toBe('saved')
    expect(select).toHaveBeenLastCalledWith({ provider: 'messages', model: model.id, reasoningEffort: 'low' })
    state = { ...directory, current: { provider: 'messages', model: model.id } }
    expect(await choose()).toBe('unchanged')
    state = directory
    select.mockResolvedValueOnce({ ok: true })
    const interrupted = choose()
    live = false
    expect(await interrupted).toBeUndefined()
    expect(select).toHaveBeenCalledTimes(3)
  })

  it('installs and releases only its own option and pane, retaining native and team entries', async () => {
    let saved = emptyPreferences()
    const api = {
      call: vi.fn(async (method: string, change: PreferenceChange) => {
        if (method === 'preferences.change' && change.kind === 'enhanced') saved = { ...saved, enhanced: change.enabled }
        return { ok: true, value: saved }
      }),
    } as unknown as HelperApi
    const original = ['conversation.input.model', 'conversation.input.model.options:agent-team', 'conversation.input.model.pane:agent-team']
    const active = new Map<string, SlotRegistration>(original.map(name => [name, { name }]))
    const bindings = new Map([['parent', {}], ['child', {}], ['locked', {}]])
    let release!: () => void
    let reset!: () => void
    const scope = {
      slots: {
        inject: (_: string, install: () => () => void) => install(),
        register: (opts: SlotRegistration) => {
          const namespace = 'dsh-models-helper'
          if (opts.name === 'conversation.input.model.options') {
            expect(opts.id).toBe(namespace)
            expect(opts.key).toBeUndefined()
          } else {
            expect(opts.name).toBe('conversation.input.model.pane')
            expect(opts.key).toBe(namespace)
            expect(opts.id).toBeUndefined()
            expect(opts.inject).toBeTypeOf('function')
          }
          const key = opts.name + ':' + (opts.key ?? opts.id)
          expect(active.has(key)).toBe(false)
          active.set(key, opts)
          return () => active.delete(key)
        },
      },
      sessions: {
        binding: (id: string) => bindings.get(id),
        subagentAddress: (id: string) => id === 'parent' ? undefined : { mode: id === 'child' ? 'continuable' : 'external' },
      },
      modelDirectories: { directoryFor: (id: string) => ({ id }) },
      on: (_: string, fn: () => void) => { reset = fn },
      effect: (fn: () => () => void) => { release = fn() },
    }
    const ctx = { inject: (_: string[], start: (s: typeof scope) => void) => start(scope) } as unknown as ClientContext
    const toggle = (enabled: boolean) => workspace(api).prefer({ kind: 'enhanced', enabled })
    registerPicker(ctx, api, vi.fn())
    expect([...active.keys()]).toEqual(original)
    await toggle(true)
    expect(active.size).toBe(original.length + 2)
    const inject = active.get('conversation.input.model.pane:dsh-models-helper')!.inject!
    const child = inject('child') as { directory: { id: string }; valid(): boolean; generation(): number; active: Set<() => void> }
    expect(child.directory.id).toBe('child')
    expect(inject('locked')).toMatchObject({ directory: undefined })
    const generation = child.generation()
    reset()
    expect(child.generation()).not.toBe(generation)
    bindings.delete('child')
    expect(child.valid()).toBe(false)
    const dismiss = vi.fn()
    child.active.add(dismiss)
    await toggle(false)
    expect(dismiss).toHaveBeenCalledOnce()
    expect([...active.keys()]).toEqual(original)
    await toggle(true)
    expect(active.size).toBe(original.length + 2)
    release()
    await toggle(false)
    await toggle(true)
    expect([...active.keys()]).toEqual(original)
  })
})
