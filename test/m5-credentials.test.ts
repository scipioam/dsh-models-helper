import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { separateKey } from '../src/host/actions.ts'
import { editGroups, previewKeys, replaceKeys } from '../src/host/groups.ts'
import { settingsView } from '../src/host/state.ts'
import { makeHost } from './host-fixture.ts'

vi.mock('../src/host/pi-ai.ts', () => ({ loadTemplateCatalog: async () => ({ models: () => [] }) }))

const homes: string[] = []
const source = 'SHARED_KEY'
const target = 'R_API_KEY'
const original = 'fixture-original'
const rotated = 'fixture-rotated'

async function setup() {
  const home = await mkdtemp(join(tmpdir(), 'dmh-m5-keys-'))
  homes.push(home)
  const api = 'openai-completions'
  const baseURL = 'https://supplier.invalid/v1'
  const { ctx, state } = makeHost({
    home, declared: ['r'], credentials: { [source]: original },
    providers: { r: { api, baseURL, apiKeyEnv: source, models: [{ id: 'a' }] } },
    bindings: { r: { api, baseURL, template: 'example', source: { kind: 'models-dev', provider: 'example' } } },
  })
  const request = () => {
    const { revision, llmRevision } = settingsView(ctx)
    return { route: 'r', revision, llmRevision }
  }
  return { ctx, state, request, credentials: ctx.get('credentials')!, settings: ctx.get('settings')! }
}

afterEach(async () => {
  vi.restoreAllMocks()
  for (const home of homes.splice(0)) await rm(home, { recursive: true, force: true, maxRetries: 3 })
})

describe('M5 independent credential copy', () => {
  it.each([
    ['settings changed since it was read', 'models-helper/revision'],
    ['write rejected', 'models-helper/write-failed'],
  ])('cleans up and allows retry after %s', async (message, code) => {
    const { ctx, state, request, credentials, settings } = await setup()
    const unset = vi.spyOn(credentials, 'unset')
    vi.spyOn(settings, 'mutate').mockRejectedValueOnce(new Error(message + ' ' + original))
    const error = await separateKey(ctx, request()).catch((e: unknown) => e)
    expect(error).toMatchObject({ code, details: {} })
    expect(String(error)).not.toContain(original)
    expect(unset).toHaveBeenCalledExactlyOnceWith(target)
    expect(state.credentials).toEqual(new Map([[source, original]]))
    expect(state.providers.r!.apiKeyEnv).toBe(source)
    expect(await separateKey(ctx, request())).toEqual({ ref: target, copied: true })
    expect(state.providers.r!.apiKeyEnv).toBe(target)
    expect(state.credentials.get(target)).toBe(original)
  })

  it('refuses to adopt or clear a pre-existing target even when the values match', async () => {
    const { ctx, state, request, credentials } = await setup()
    state.credentials.set(target, original)
    const set = vi.spyOn(credentials, 'set')
    const unset = vi.spyOn(credentials, 'unset')
    await expect(separateKey(ctx, request())).rejects.toMatchObject({ code: 'models-helper/bad-request' })
    expect(set).not.toHaveBeenCalled()
    expect(unset).not.toHaveBeenCalled()
    expect(state.mutateAttempts).toBe(0)
  })

  it('checks the source again before copying even without a settings revision change', async () => {
    const { ctx, state, request, credentials } = await setup()
    const resolve = credentials.resolve.bind(credentials)
    const set = vi.spyOn(credentials, 'set')
    vi.spyOn(credentials, 'resolve').mockImplementation(async ref => {
      const result = await resolve(ref)
      if (ref === source) state.credentials.set(source, rotated)
      return result
    })
    const before = request()
    await expect(separateKey(ctx, before)).rejects.toMatchObject({ code: 'models-helper/revision' })
    expect(request()).toEqual(before)
    expect(set).not.toHaveBeenCalled()
    expect(state.mutateAttempts).toBe(0)
  })

  it.each(['source', 'helperRevision', 'llmRevision'] as const)(
    'discards the copy when %s changes during the credential write', async change => {
      const { ctx, state, request, credentials } = await setup()
      vi.spyOn(credentials, 'set').mockImplementationOnce(async (ref, value) => {
        state.credentials.set(ref, value)
        if (change === 'source') state.credentials.set(source, rotated)
        else state[change]++
      })
      await expect(separateKey(ctx, request())).rejects.toMatchObject({ code: 'models-helper/revision' })
      expect(state.credentials.has(target)).toBe(false)
      expect(state.credentials.get(source)).toBe(change === 'source' ? rotated : original)
      expect(state.providers.r!.apiKeyEnv).toBe(source)
      expect(state.mutateAttempts).toBe(0)
    })

  it.each(['rotated', 'shared', 'committed'])('preserves a %s target when the settings call throws', async change => {
    const { ctx, state, request, credentials, settings } = await setup()
    const unset = vi.spyOn(credentials, 'unset')
    vi.spyOn(settings, 'mutate').mockImplementationOnce(async () => {
      if (change === 'rotated') state.credentials.set(target, rotated)
      else if (change === 'shared') state.providers.other = { apiKeyEnv: target }
      else state.providers.r!.apiKeyEnv = target
      throw new Error(original)
    })
    await expect(separateKey(ctx, request())).rejects.toMatchObject({ code: 'models-helper/key-copy-partial', details: {} })
    expect(unset).not.toHaveBeenCalled()
    expect(state.credentials.get(target)).toBe(change === 'rotated' ? rotated : original)
  })

  it('reports an uncertain credential write without deleting a key whose ownership is unknown', async () => {
    const { ctx, state, request, credentials } = await setup()
    const unset = vi.spyOn(credentials, 'unset')
    vi.spyOn(credentials, 'set').mockImplementationOnce(async (ref, value) => {
      state.credentials.set(ref, value)
      throw new Error(value)
    })
    await expect(separateKey(ctx, request())).rejects.toMatchObject({ code: 'models-helper/key-copy-partial', details: {} })
    expect(unset).not.toHaveBeenCalled()
    expect(state.mutateAttempts).toBe(0)
  })

  it.each(['throw', 'no-op'])('reports incomplete cleanup when unset is a %s', async failure => {
    const { ctx, state, request, credentials, settings } = await setup()
    vi.spyOn(settings, 'mutate').mockRejectedValueOnce(new Error('write rejected'))
    vi.spyOn(credentials, 'unset').mockImplementationOnce(async () => {
      if (failure === 'throw') throw new Error(original)
    })
    const error = await separateKey(ctx, request()).catch((e: unknown) => e)
    expect(error).toMatchObject({ code: 'models-helper/key-copy-partial', details: {} })
    expect(String(error)).not.toContain(original)
    expect(state.credentials.get(target)).toBe(original)
    expect(state.providers.r!.apiKeyEnv).toBe(source)
  })
})

it('validates, saves and verifies the same trimmed replacement value', async () => {
  const { ctx, state, request, credentials } = await setup()
  const groups = await editGroups(ctx, { method: 'groups.save', args: {
    ...request(), name: 'Example', routes: ['r'], confirm: true,
  } })
  const groupId = groups.groups[0]!.groupId
  const args = { groupId, confirm: true, ...await previewKeys(ctx, { groupId }) }
  const set = vi.spyOn(credentials, 'set')
  await expect(replaceKeys(ctx, { ...args, value: ' \t\r\n' })).rejects.toMatchObject({ code: 'models-helper/bad-request' })
  expect(set).not.toHaveBeenCalled()
  const result = await replaceKeys(ctx, { ...args, value: ' \t' + rotated + '\r\n' })
  expect(set).toHaveBeenCalledExactlyOnceWith(source, rotated)
  expect(result).toEqual([{ ref: source, status: 'success' }])
  expect(state.credentials.get(source)).toBe(rotated)
})
