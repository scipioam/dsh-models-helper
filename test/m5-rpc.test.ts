import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeHost } from './host-fixture.ts'
import { apply } from '../src/host/index.ts'
import type { ConnectionFetchRoute, HostConnection, HostContext } from '../src/host/dsh.ts'
import { exclusive, settingsView } from '../src/host/state.ts'
import { createApi } from '../src/client/api.ts'
import { writeUpdates } from '../src/client/Updates.tsx'
import { summarize } from '../src/client/cost-view.ts'
import { loadPrices, priceTableSnapshot, resetPrices } from '../src/client/prices.ts'
import type { RpcResult } from '../src/shared/rpc.ts'
import { emptyPreferences } from '../src/shared/preferences.ts'

const api = 'openai-completions'
const baseURL = 'https://opencode.ai/inference/go/openai/v1'
const template = 'opencode-go'
vi.mock('../src/host/pi-ai.ts', () => ({
  resetTemplateCatalog: vi.fn(),
  loadTemplateCatalog: async () => ({
    models: () => [{ id: 't', api, baseUrl: baseURL, provider: template }],
    findModel: () => undefined,
    findModelByAnyProvider: () => undefined,
  }),
}))

const cleanup: (() => Promise<void>)[] = []
afterEach(async () => {
  vi.unstubAllGlobals()
  resetPrices()
  for (const dispose of cleanup.splice(0)) await dispose()
})

// Mount the plugin through its actual connection injection. Only the owner
// routing before connection.fetch and the services behind HostContext are fake.
async function mount() {
  const home = await mkdtemp(join(tmpdir(), 'dmh-m5-rpc-'))
  const { ctx, state } = makeHost({
    home, declared: ['r'], credentials: { KEY: 'original' },
    providers: { r: { api, baseURL, apiKeyEnv: 'KEY', models: [{ id: 'a', name: 'a' }] } },
    bindings: { r: { route: 'r', api, baseURL, template, source: { kind: 'models-dev', provider: template } } },
  })
  const disposers: (() => unknown)[] = []
  let endpoint!: ConnectionFetchRoute
  const unregister = vi.fn(async () => {})
  const connection: HostConnection = {
    fetch: { register(route) { endpoint = route; return unregister } },
  }
  const get = ctx.get
  ctx.get = ((name: string) => name === 'connection' ? connection : get(name)) as HostContext['get']
  ctx.inject = (keys, run) => { if (keys.includes('connection')) run(ctx) }
  ctx.effect = (setup) => {
    const dispose = setup()
    if (dispose) disposers.push(dispose)
    return async () => { await dispose?.() }
  }
  cleanup.push(async () => {
    for (const dispose of disposers.reverse()) await dispose()
    await exclusive(ctx, async () => {}) // drain queued startup reconciliation
    await rm(home, { recursive: true, force: true, maxRetries: 3 })
    expect(unregister).toHaveBeenCalledTimes(1)
  })
  apply(ctx)
  expect(endpoint).toMatchObject({ path: '/api/dsh-models-helper/rpc', methods: ['POST'], requestBody: 'buffered' })
  const request = (body: string, signal?: AbortSignal) => endpoint.fetch(new Request('https://fixture.invalid' + endpoint.path,
    { method: 'POST', headers: { 'content-type': 'application/json' }, body, signal }))
  let id = 0
  const send = async (payload: unknown, signal?: AbortSignal) => {
    const rpcId = 'rpc-' + ++id
    const response = await request(JSON.stringify({ type: 'client-request', rpcId, payload }), signal)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('application/json')
    const envelope = await response.json() as { result: RpcResult<unknown> }
    expect(envelope).toMatchObject({ type: 'server-response', rpcId })
    return envelope.result
  }
  const client = createApi({ rpc: { call: (channel, path, payload, signal) => {
    expect(channel + '/' + path).toBe(endpoint.path)
    return send(payload, signal)
  } } })
  return { ctx, state, request, send, client }
}

function value<T>(result: RpcResult<T>): T {
  if (!result.ok) throw new Error(result.error.code)
  return result.value
}

describe('M5 connection Fetch envelope and namespace revisions', () => {
  it('round trips new methods and typed failures without fetching a source', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const { client, send, state } = await mount()
    expect(value(await client.call('preferences.get', {}))).toEqual(emptyPreferences())
    const prefs = value(await client.call('preferences.change', { kind: 'enhanced', enabled: true }))
    expect(prefs.enhanced).toBe(true)
    expect(value(await client.call('preferences.get', {}))).toEqual(prefs)
    expect(value(await client.call('updates.pending', {}))).toEqual({ results: [] })
    for (const payload of [
      { method: 'preferences.change', args: { kind: 'enhanced', enabled: 1 } },
      { method: 'catalog.public', args: { groupId: 'not-authorized' } },
      { method: 'updates.previewUndo', args: { batchId: 'missing' } },
    ]) expect(await send(payload)).toMatchObject({ ok: false, error: { code: 'models-helper/bad-request' } })
    for (const method of ['toString', 'unknown', { toString: false }]) {
      expect(await send({ method })).toMatchObject({ ok: false, error: { code: 'models-helper/unknown-method' } })
    }
    expect(fetch).not.toHaveBeenCalled()
    expect(state.mutateCalls).toEqual([])
  })

  it('rejects malformed bodies and never dispatches a pre-cancelled write', async () => {
    const { request, send, client } = await mount()
    for (const body of ['{', 'null', '[]', '{}', '{"type":"client-request","rpcId":42}']) {
      expect((await request(body)).status).toBe(400)
    }
    await expect(send({ method: 'preferences.change', args: { kind: 'enhanced', enabled: true } },
      AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' })
    expect(value(await client.call('preferences.get', {}))).toEqual(emptyPreferences())
  })

  it('propagates a cancelled public browse to the underlying source request', async () => {
    const { client, send, ctx } = await mount()
    const { revision, llmRevision } = settingsView(ctx)
    const groups = value(await client.call('groups.save', { revision, llmRevision, name: 'Go', routes: ['r'], confirm: true }))
    const groupId = groups.groups[0]!.groupId
    value(await client.call('groups.authorize', {
      revision: groups.revision, llmRevision: groups.llmRevision, groupId, access: 'go-account', confirm: true,
    }))
    let started!: (s: AbortSignal) => void
    const source = new Promise<AbortSignal>(resolve => { started = resolve })
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => new Promise<Response>((_, reject) => {
      const signal = init.signal!
      started(signal)
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    }))
    const controller = new AbortController()
    const pending = send({ method: 'catalog.public', args: { groupId } }, controller.signal)
    const sourceSignal = await source
    controller.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    expect(sourceSignal.aborted).toBe(true)
  })

  it('rejects either stale revision independently and leaves both unchanged on key rotation', async () => {
    const { ctx, client, state } = await mount()
    const versions = () => {
      const { revision, llmRevision } = settingsView(ctx)
      return { revision, llmRevision }
    }
    const before = versions()
    const configure = (v: ReturnType<typeof versions>) => client.call('sync.configure', { ...v, intervalHours: 48, enabled: false })
    value(await configure(before))
    const afterHelper = versions()
    expect(afterHelper).toEqual({ revision: before.revision + 1, llmRevision: before.llmRevision })
    expect(await configure(before)).toMatchObject({ ok: false, error: { code: 'models-helper/revision' } })
    await ctx.get('credentials')!.set('KEY', 'rotated')
    expect(versions()).toEqual(afterHelper)
    await ctx.get('settings')!.mutate('llm-pi-ai', [
      { op: 'set', path: ['providers', 'r', 'displayName'], value: 'changed' },
    ], afterHelper.llmRevision)
    expect(versions()).toEqual({ revision: afterHelper.revision, llmRevision: before.llmRevision + 1 })
    expect(await configure(afterHelper)).toMatchObject({ ok: false, error: { code: 'models-helper/revision' } })
    expect(state.mutateCalls.map(c => c.ns)).toEqual(['models-helper', 'llm-pi-ai'])
  })

  it('prices a newly configured model and its inverse using the actual Host list and journal', async () => {
    const { client } = await mount()
    const fetch = vi.fn(async () => Response.json({ [template]: {
      id: template, api: baseURL, npm: '@ai-sdk/openai-compatible',
      models: { a: { id: 'a', name: 'a', tool_call: true }, b: { id: 'b', name: 'b', tool_call: true, cost: { input: 2, output: 3 } } },
    } }))
    vi.stubGlobal('fetch', fetch)
    const first = value(await client.call('binding.diff', { route: 'r', discover: true })).results[0]!
    await loadPrices(client)
    const cost = () => {
      expect(priceTableSnapshot().status).toBe('ready')
      return summarize({ r: { b: { input: 1_000_000, output: 0, cacheRead: 0, cacheWrite: 0 } } }, priceTableSnapshot().table)
    }
    expect(cost().missing).toBe(1)
    const result = value(await writeUpdates(client, { plans: [{
      route: 'r', revision: first.revision, planId: first.planId, selection: [{ id: 'b', mode: 'add' }],
    }] }))
    expect(cost()).toMatchObject({ priced: 1, amount: 2 })
    const batchId = result.batchId!
    const { token } = value(await client.call('updates.previewUndo', { batchId }))
    value(await writeUpdates(client, { batchId, token }))
    expect(cost().missing).toBe(1)
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})
