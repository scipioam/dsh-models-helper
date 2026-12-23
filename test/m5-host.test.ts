import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeHost } from './host-fixture.ts'
import type { ApplyArgs, BindingDiff } from '../src/shared/rpc.ts'
import type { HostContext } from '../src/host/dsh.ts'
import { bindingLock, bindingSetAutoInclude, bindingUnbind, separateKey } from '../src/host/actions.ts'
import { editGroups, groupsList, previewKeys, replaceKeys } from '../src/host/groups.ts'
import { history, previewUndo, undo } from '../src/host/journal.ts'
import { runDue } from '../src/host/scheduler.ts'
import { readState, saveState, settingsView } from '../src/host/state.ts'
import { applyPlans, bindingDiff, catalogList, clearPlans, confirmPrices, pendingUpdates, publicCatalog } from '../src/host/updates.ts'

const api = 'openai-completions'
const baseURL = 'https://opencode.ai/inference/go/openai/v1'
const template = 'opencode-go'
const homes: string[] = []
vi.mock('../src/host/pi-ai.ts', () => ({
  loadTemplateCatalog: async () => ({
    models: () => [{ id: 't', api, baseUrl: baseURL, provider: template }],
    findModel: () => undefined,
  }),
}))

afterEach(async () => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  for (const home of homes.splice(0)) await rm(home, { recursive: true, force: true, maxRetries: 3 })
})

async function setup(routes = ['r'], declared = routes) {
  const home = await mkdtemp(join(tmpdir(), 'dmh-m5-'))
  homes.push(home)
  return makeHost({
    home, declared, credentials: { KEY: 'fixture-key' },
    providers: Object.fromEntries(routes.map(route => [route, {
      api, baseURL, apiKeyEnv: 'KEY', models: [{ id: 'a', name: 'a' }],
    }])),
    bindings: Object.fromEntries(routes.map(route => [route, {
      route, api, baseURL, template, source: { kind: 'models-dev', provider: template }, autoIncludeNew: true,
    }])),
  })
}
function serve(body: object, status = 200, headers: Record<string, string> = {}) {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => Response.json(body, { status, headers }))
  vi.stubGlobal('fetch', fetch)
  return fetch
}
function doc(ids: string[], extra: object = {}) {
  return { [template]: {
    id: template, api: baseURL, npm: '@ai-sdk/openai-compatible',
    models: Object.fromEntries(ids.map(id => [id, { id, name: id, family: 'series', tool_call: true, ...extra }])),
  } }
}
function go(...ids: string[]) {
  return { data: ids.map(id => ({
    id, name: id, type: 'chat', canonical_id: 'vendor/' + id, capabilities: { tools: { supported: true } },
    api: { 'chat-completions': { base_url: baseURL, sdk: { aisdk: '@ai-sdk/openai-compatible' } } },
  })) }
}
function version(ctx: HostContext) {
  const { llmRevision, revision } = settingsView(ctx)
  return { llmRevision, revision }
}
async function group(ctx: HostContext, routes = ['r']) {
  const view = await editGroups(ctx, { method: 'groups.save', args: { ...version(ctx), name: 'Go', routes, confirm: true } })
  return view.groups.find(g => g.confirmed)!.groupId
}
async function account(ctx: HostContext) {
  const groupId = await group(ctx)
  await editGroups(ctx, { method: 'groups.authorize', args: { ...version(ctx), groupId, access: 'go-account', confirm: true } })
  return groupId
}
function plan({ route, planId, revision }: BindingDiff, selection: ApplyArgs['selection']): ApplyArgs {
  return { route, planId, revision, selection }
}
function quick(diff: BindingDiff, id = 'b'): ApplyArgs {
  return { ...plan(diff, [{ id, mode: 'add' }]), quickAdd: true }
}
async function discover(ctx: HostContext, groupId?: string) {
  return (await bindingDiff(ctx, { groupId, discover: true })).results[0]!
}

describe('M5 discovery', () => {
  it('offers one-click only for a confirmed, unique writable route and commits once', async () => {
    const { ctx, state } = await setup()
    serve(doc(['a', 'b', 'c']))
    expect((await discover(ctx)).candidates[0]?.quickAdd).toBeUndefined()
    const groupId = await group(ctx)
    const diff = await discover(ctx, groupId)
    expect(diff.candidates[0]).toMatchObject({ id: 'b', quickAdd: true })
    const request = quick(diff)
    await expect(applyPlans(ctx, { plans: [{ ...request, selection: [...request.selection, { id: 'c', mode: 'add' }] }] }))
      .rejects.toMatchObject({ code: 'models-helper/selection-invalid' })
    const attempts = await Promise.allSettled([1, 2].map(() => applyPlans(ctx, { plans: [request] })))
    expect(attempts.map(r => r.status)).toEqual(['fulfilled', 'rejected'])
    expect(state.providers.r!.models).toEqual([{ id: 'a', name: 'a' }, { id: 'b', name: 'b' }])
    expect(state.mutateCalls.filter(c => c.ns === 'llm-pi-ai')).toHaveLength(1)
    expect((await history(ctx))[0]?.items).toEqual([{ routeId: 'r', modelId: 'b', field: 'add', status: 'applied' }])
  })

  it('keeps conflicting routes in preview even when the client edits the flag', async () => {
    const { ctx, state } = await setup(['r', 's'])
    const groupId = await group(ctx, ['r', 's'])
    serve(doc(['a', 'b']))
    const diff = await discover(ctx, groupId)
    const row = diff.candidates[0]!
    expect(row.requiresRouteChoice).toBe(true)
    expect(row.quickAdd).toBeUndefined()
    row.quickAdd = true
    await expect(applyPlans(ctx, { plans: [quick(diff)] })).rejects.toMatchObject({ code: 'models-helper/selection-invalid' })
    expect(await history(ctx)).toEqual([])
    await applyPlans(ctx, { plans: [plan(diff, [{ id: 'b', mode: 'add' }])] })
    expect(state.providers.s!.models).toHaveLength(1)
  })

  it('keeps inferred, ignored, manually deleted and native targets out of one-click', async () => {
    const { ctx, state } = await setup()
    const groupId = await group(ctx)
    serve(doc(['a', 'b'], { reasoning: true }))
    expect((await discover(ctx, groupId)).candidates[0]?.quickAdd).toBeUndefined()
    await editGroups(ctx, { method: 'groups.ignore', args: { ...version(ctx), groupId,
      rule: { routeId: 'r', kind: 'model', value: 'b' } } })
    state.providers.r!.models = [{ id: 'a' }, { id: 'c' }]
    serve(doc(['a', 'b', 'c']))
    await discover(ctx, groupId)
    state.providers.r!.models = [{ id: 'a' }]
    const rows = (await discover(ctx, groupId)).candidates
    expect(rows.map(row => row.quickAdd)).toEqual([undefined, undefined])
    expect(rows[0]).toMatchObject({ id: 'b', ignored: true })
    const local = await catalogList(ctx, { route: 'r' })
    expect(local?.models[1]?.ignored).toBe(true)
    expect(local?.models[2]?.deleted).toBe(true)
    const native = await setup(['r'], [])
    const id = await group(native.ctx)
    expect((await discover(native.ctx, id)).candidates[0]?.quickAdd).toBeUndefined()
  })

  it('fails closed for a newer unsuccessful observation', async () => {
    const { ctx } = await setup()
    const groupId = await group(ctx)
    serve(doc(['a', 'b']))
    const diff = await discover(ctx, groupId)
    serve({}, 503)
    await discover(ctx, groupId)
    await expect(applyPlans(ctx, { plans: [quick(diff)] })).rejects.toMatchObject({ code: 'models-helper/revision' })
    expect((await pendingUpdates(ctx)).results[0]?.errorCode).toBe('models-helper/source-failed')
    expect(await history(ctx)).toEqual([])
  })

  it('distinguishes same-millisecond successful checks before a one-click commit', async () => {
    const { ctx } = await setup()
    const groupId = await group(ctx)
    vi.spyOn(Date, 'now').mockReturnValue(Date.now())
    serve(doc(['a', 'b']))
    const first = await discover(ctx, groupId)
    serve(doc(['a', 'c']))
    const next = await discover(ctx, groupId)
    expect(first.catalog?.validatedAt).toBe(next.catalog?.validatedAt)
    await expect(applyPlans(ctx, { plans: [quick(first)] })).rejects.toMatchObject({ code: 'models-helper/revision' })
    expect(await history(ctx)).toEqual([])
  })
})

describe('M5 group membership and credential impact', () => {
  it('retains only the remaining routes’ ignores and mappings after a partial transfer', async () => {
    const { ctx } = await setup(['r', 's', 't'])
    const groupId = await group(ctx, ['r', 's'])
    for (const routeId of ['r', 's']) {
      await editGroups(ctx, { method: 'groups.map', args: { ...version(ctx), groupId,
        routeId, modelId: 'a', canonicalId: 'vendor/a' } })
      await editGroups(ctx, { method: 'groups.ignore', args: { ...version(ctx), groupId,
        rule: { routeId, kind: 'model', value: 'b' } } })
    }
    const view = await editGroups(ctx, { method: 'groups.save', args: {
      ...version(ctx), name: 'New', routes: ['s', 't'], confirm: true,
    } })
    const rule = { routeId: 'r', kind: 'model' as const, value: 'b' }
    expect(view.groups.flatMap(g => g.ignores)).toEqual([rule])
    expect(settingsView(ctx).config.groups.flatMap(g => g.mappings)).toEqual([
      { routeId: 'r', modelId: 'a', canonicalId: 'vendor/a' },
    ])
    const restored = await editGroups(ctx, { method: 'groups.ignore', args: {
      ...version(ctx), groupId, rule, restore: true,
    } })
    expect(restored.groups.flatMap(g => g.ignores)).toEqual([])
  })

  it('requires a fresh preview when a built-in route implicitly shares a replacement key', async () => {
    const { ctx, state } = await setup()
    const ref = 'OPENAI_API_KEY'
    state.providers.r!.apiKeyEnv = ref
    state.credentials.set(ref, 'original')
    const groupId = await group(ctx)
    const before = await previewKeys(ctx, { groupId })
    expect(before.references).toEqual([{ ref, routes: ['r'] }])
    const llm = ctx.get('llm')!
    const directory = llm.listConfigurableProviders()
    vi.spyOn(llm, 'listConfigurableProviders').mockReturnValue([...directory, {
      provider: 'openai', displayName: 'OpenAI', declared: false,
      settingsNs: 'llm-pi-ai', settingsPath: ['providers', 'openai'],
    }])
    const args = { groupId, confirm: true, value: 'replacement' }
    await expect(replaceKeys(ctx, { ...before, ...args })).rejects.toMatchObject({ code: 'models-helper/bad-request' })
    expect(state.credentials.get(ref)).toBe('original')
    const after = await previewKeys(ctx, { groupId })
    expect(after.references).toEqual([{ ref, routes: ['openai', 'r'] }])
    expect(await replaceKeys(ctx, { ...after, ...args })).toEqual([{ ref, status: 'success' }])
    expect(state.credentials.get(ref)).toBe('replacement')
  })
})

describe('M5 account and public evidence', () => {
  it('rejects old public-screen requests before reading a newly authorized account', async () => {
    const { ctx } = await setup()
    const groupId = await group(ctx)
    const old = version(ctx)
    await editGroups(ctx, { method: 'groups.authorize', args: { ...old, groupId, access: 'go-account', confirm: true } })
    const fetch = serve(go('a', 'b'))
    await expect(bindingDiff(ctx, { ...old, groupId, discover: true })).rejects.toMatchObject({ code: 'models-helper/revision' })
    await expect(bindingDiff(ctx, { ...old, route: 'r', modelId: 'a' })).rejects.toMatchObject({ code: 'models-helper/revision' })
    await expect(bindingDiff(ctx, { ...old })).rejects.toMatchObject({ code: 'models-helper/revision' })
    await expect(publicCatalog(ctx, { ...old, groupId })).rejects.toMatchObject({ code: 'models-helper/revision' })
    await expect(catalogList(ctx, { ...old, route: 'r' })).rejects.toMatchObject({ code: 'models-helper/revision' })
    await expect(bindingDiff(ctx, { groupId, revision: old.revision })).rejects.toMatchObject({ code: 'models-helper/bad-request' })
    expect(fetch).not.toHaveBeenCalled()
    await bindingDiff(ctx, { ...version(ctx), groupId })
    const local = await catalogList(ctx, { ...version(ctx), route: 'r' })
    expect(local?.access).toBe('go-account')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('uses the original vendor for rules even after an explicit display mapping', async () => {
    const { ctx } = await setup()
    const groupId = await account(ctx)
    serve(go('a', 'b'))
    await discover(ctx, groupId)
    await editGroups(ctx, { method: 'groups.map', args: { ...version(ctx), groupId,
      routeId: 'r', modelId: 'b', canonicalId: 'custom/different' } })
    const model = async () => (await catalogList(ctx, { route: 'r' }))!.models[1]!
    expect(await model()).toMatchObject({ canonicalId: 'custom/different', subscriptionVendor: 'vendor' })
    await editGroups(ctx, { method: 'groups.ignore', args: { ...version(ctx), groupId,
      rule: { routeId: 'r', kind: 'vendor', value: (await model()).subscriptionVendor! } } })
    expect((await model()).ignored).toBe(true)
    expect((await discover(ctx, groupId)).candidates[0]?.ignored).toBe(true)
  })

  it('queries anonymously on demand, reuses only the scoped public cache and preserves account state', async () => {
    const { ctx } = await setup()
    const groupId = await account(ctx)
    serve(go('a', 'private'))
    await discover(ctx, groupId)
    const privateState = await readState(ctx)
    serve({}, 503)
    await expect(publicCatalog(ctx, { groupId })).rejects.toMatchObject({ code: 'models-helper/source-failed' })
    const fetch = serve(go('a', 'public'))
    const [first] = await publicCatalog(ctx, { groupId })
    expect(first).toMatchObject({ routeId: 'r', access: 'go-public', online: true, complete: true })
    expect(fetch.mock.calls[0]?.[1].headers).not.toHaveProperty('authorization')
    expect(first?.models.map(m => m.modelId)).toEqual(['a', 'public'])
    serve({}, 503)
    const [stale] = await publicCatalog(ctx, { groupId })
    expect(stale).toMatchObject({ online: false, reason: 'HTTP 503', fetchedAt: first!.fetchedAt })
    expect(stale?.models.map(m => m.modelId)).toEqual(['a', 'public'])
    expect(await readState(ctx)).toEqual(privateState)
    expect((await catalogList(ctx, { route: 'r' }))?.models.map(m => m.modelId)).toEqual(['a', 'private'])
  })
  it('shows no-store data only on explicit UI discovery without persistent prices or review fields', async () => {
    const { ctx } = await setup()
    const groupId = await account(ctx)
    serve(go('a', 'b'), 200, { 'cache-control': 'private, no-store' })
    const diff = await discover(ctx, groupId)
    expect(diff.temporaryCatalog?.models.map(m => m.modelId)).toEqual(['a', 'b'])
    expect(diff.candidates[0]?.quickAdd).toBeUndefined()
    expect((await bindingDiff(ctx, { groupId, discover: true }, 'tool')).results[0]?.temporaryCatalog).toBeUndefined()
    expect(await catalogList(ctx, { route: 'r' })).toBeNull()
    expect((await readState(ctx)).routes.r?.review).toBeUndefined()
    expect((await pendingUpdates(ctx)).results).toEqual([])
  })
  it('expires an account snapshot when a 304 starts requiring no-store', async () => {
    const { ctx } = await setup()
    const groupId = await account(ctx)
    serve(go('a', 'b'), 200, { etag: '"account"' })
    await discover(ctx, groupId)
    expect((await readState(ctx)).routes.r?.review).toBeDefined()
    vi.stubGlobal('fetch', async () => new Response(null, { status: 304, headers: { 'cache-control': 'no-store' } }))
    const fresh = await discover(ctx, groupId)
    expect(fresh.temporaryCatalog?.models.map(m => m.modelId)).toEqual(['a', 'b'])
    expect((await readState(ctx)).routes.r?.review).toBeUndefined()
    expect(await catalogList(ctx, { route: 'r' })).toBeNull()
    expect((await discover(ctx, groupId)).temporaryCatalog).toBeUndefined()
  })
  it('cancels public discovery on unbind instead of serving a previous cache', async () => {
    const { ctx } = await setup()
    const groupId = await account(ctx)
    serve(go('a', 'public'))
    await publicCatalog(ctx, { groupId })
    let start!: (signal: AbortSignal) => void
    const started = new Promise<AbortSignal>(resolve => { start = resolve })
    vi.stubGlobal('fetch', (_url: string, init: RequestInit) => new Promise<Response>((_, reject) => {
      const signal = init.signal!
      start(signal)
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    }))
    const request = publicCatalog(ctx, { groupId }).then(() => 'returned', () => 'cancelled')
    const signal = await started
    await bindingUnbind(ctx, { route: 'r' })
    expect(signal.aborted).toBe(true)
    expect(await request).toBe('cancelled')
  })
  it('hides the inbox on rotation, renews the draft scope and never reuses the public cache across grants', async () => {
    const { ctx, state } = await setup()
    const groupId = await account(ctx)
    serve(go('a', 'b'))
    await discover(ctx, groupId)
    await publicCatalog(ctx, { groupId })
    const scope = async () => (await groupsList(ctx)).groups[0]!.scopeId
    const initial = await scope()
    expect(initial).toBeTruthy()
    state.credentials.set('KEY', 'different-key')
    expect(await scope()).toBeUndefined()
    const fetch = serve({}, 503)
    expect((await pendingUpdates(ctx)).results).toEqual([])
    await expect(publicCatalog(ctx, { groupId })).rejects.toMatchObject({ code: 'models-helper/revision' })
    expect(fetch).not.toHaveBeenCalled()
    await editGroups(ctx, { method: 'groups.authorize', args: { ...version(ctx), groupId, access: 'go-account', confirm: true } })
    expect(await scope()).not.toBe(initial)
    await expect(publicCatalog(ctx, { groupId })).rejects.toMatchObject({ code: 'models-helper/source-failed' })
  })
})

describe('M5 local review and undo', () => {
  it('does not unbind, copy a key or change a preference on behalf of an older route', async () => {
    const { ctx, state } = await setup()
    const previous = { ...version(ctx), route: 'r' }
    await group(ctx)
    const mutations = state.mutateAttempts
    await expect(bindingSetAutoInclude(ctx, { ...previous, autoIncludeNew: false })).rejects.toMatchObject({ code: 'models-helper/revision' })
    await expect(separateKey(ctx, previous)).rejects.toMatchObject({ code: 'models-helper/revision' })
    await expect(bindingUnbind(ctx, previous)).rejects.toMatchObject({ code: 'models-helper/revision' })
    expect(state.mutateAttempts).toBe(mutations)
    expect(state.credentials.has('R_API_KEY')).toBe(false)
    const pref = await bindingSetAutoInclude(ctx, { route: 'r', ...version(ctx), autoIncludeNew: false })
    expect(pref.autoIncludeNew).toBe(false)
    state.credentials.set('KEY', 'rotated')
    await expect(separateKey(ctx, { route: 'r', ...version(ctx) })).rejects.toMatchObject({ code: 'models-helper/revision' })
    expect(state.credentials.has('R_API_KEY')).toBe(false)
    await bindingUnbind(ctx, { route: 'r', ...version(ctx) })
    expect(state.bindings.r).toBeUndefined()
  })

  it('refuses a credential copy if the route changed during key resolution', async () => {
    const { ctx, state } = await setup()
    const service = ctx.get('credentials')!
    const original = service.resolve.bind(service)
    vi.spyOn(service, 'resolve').mockImplementation(async ref => {
      if (ref === 'KEY') state.llmRevision++
      return original(ref)
    })
    await expect(separateKey(ctx, { route: 'r', ...version(ctx) })).rejects.toMatchObject({ code: 'models-helper/revision' })
    expect(state.credentials.has('R_API_KEY')).toBe(false)
    expect(state.mutateAttempts).toBe(0)
  })

  it('rejects stale lock decisions across account, version and in-flight settings changes', async () => {
    const { ctx, state } = await setup()
    await group(ctx)
    const lock = { route: 'r', model: 'a', field: 'maxTokens' as const, locked: true, ...version(ctx) }
    const before = state.mutateAttempts
    await expect(bindingLock(ctx, { ...lock, revision: lock.revision - 1 })).rejects.toMatchObject({ code: 'models-helper/revision' })
    await expect(bindingLock(ctx, { ...lock, llmRevision: lock.llmRevision - 1 })).rejects.toMatchObject({ code: 'models-helper/revision' })
    state.credentials.set('KEY', 'another')
    await expect(bindingLock(ctx, lock)).rejects.toMatchObject({ code: 'models-helper/revision' })
    expect(state.mutateAttempts).toBe(before)
    state.credentials.set('KEY', 'fixture-key')
    const mutate = vi.spyOn(ctx.get('settings')!, 'mutate').mockRejectedValueOnce(new Error('changed since it was read'))
    await expect(bindingLock(ctx, lock)).rejects.toMatchObject({ code: 'models-helper/revision' })
    expect(mutate).toHaveBeenCalledTimes(1)
    expect(await bindingLock(ctx, lock)).toEqual({ locked: ['a/maxTokens'] })
  })

  it('does not combine stale review fields with a catalog refreshed by an older bundle', async () => {
    const { ctx } = await setup()
    const groupId = await group(ctx)
    serve(doc(['a'], { limit: { context: 500 } }))
    await bindingDiff(ctx, { groupId })
    const data = await readState(ctx)
    const saved = data.routes.r!.review!
    expect(saved.models.a).toMatchObject({ contextWindow: 500 })
    for (const review of [{ ...saved, sourceScope: 'other' }, { ...saved, validatedAt: 'old' }, undefined]) {
      data.routes.r!.review = review
      await saveState(ctx, data)
      expect((await pendingUpdates(ctx)).results[0]).toMatchObject({ updates: [], conflicts: [], removed: [] })
    }
  })

  it('preserves other rows across a single-model check and a partial application', async () => {
    const { ctx, state } = await setup()
    state.providers.r!.models = [{ id: 'a', name: 'a' }, { id: 'b', name: 'b' }, { id: 'missing' }]
    const groupId = await group(ctx)
    serve(doc(['a', 'b', 'old'], { limit: { context: 128, output: 24 } }))
    await bindingDiff(ctx, { groupId })
    const single = (await bindingDiff(ctx, { route: 'r', modelId: 'a' })).results[0]!
    expect(single.updates.map(m => m.id)).toEqual(['a'])
    await applyPlans(ctx, { plans: [plan(single, [{ id: 'a', mode: 'update', fields: ['maxTokens'] }])] })
    const pending = (await pendingUpdates(ctx)).results[0]!
    expect(pending.updates.map(m => [m.id, m.fields.map(f => f.field)])).toEqual([
      ['a', ['contextWindow']], ['b', ['contextWindow', 'maxTokens']],
    ])
    expect(pending.removed.map(m => m.id)).toEqual(['missing'])
    expect(pending.candidates).toEqual([])
  })

  it('keeps only outstanding changes and new subscriptions after scheduled maintenance, with no local I/O to sources', async () => {
    const { ctx, state } = await setup()
    const groupId = await group(ctx)
    await editGroups(ctx, { method: 'groups.policy', args: { ...version(ctx), groupId,
      policy: { mode: 'follow', fields: { maxTokens: 'confirm' } } } })
    serve(doc(['a', 'old']))
    await bindingDiff(ctx, { groupId })
    await editGroups(ctx, { method: 'sync.configure', args: { ...version(ctx), enabled: true } })
    const fetch = serve(doc(['a', 'old', 'new'], { limit: { context: 120, output: 30 } }))
    await runDue(ctx, new AbortController().signal)
    clearPlans(ctx)
    expect(state.providers.r!.models).toEqual([{ id: 'a', name: 'a', contextWindow: 120 }])
    const before = await readState(ctx)
    const diff = (await pendingUpdates(ctx)).results[0]!
    expect(diff.planId).toBeUndefined()
    expect(diff.added.map(r => r.id)).toEqual(['new'])
    expect(diff.updates[0]?.fields.map(f => f.field)).toEqual(['maxTokens'])
    expect(await readState(ctx)).toEqual(before)
    await bindingLock(ctx, { route: 'r', model: 'a', field: 'maxTokens', locked: true })
    expect((await pendingUpdates(ctx)).results[0]?.updates).toEqual([])
    await editGroups(ctx, { method: 'groups.ignore', args: { ...version(ctx), groupId,
      rule: { routeId: 'r', kind: 'change', value: diff.added[0]!.changeId! } } })
    expect((await pendingUpdates(ctx)).results[0]?.added).toEqual([])
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('preserves three-way evidence and honors keeping the current change across rechecks', async () => {
    const { ctx, state } = await setup()
    const groupId = await group(ctx)
    serve(doc(['a'], { limit: { context: 100 } }))
    const first = (await bindingDiff(ctx, { groupId })).results[0]!
    await applyPlans(ctx, { plans: [plan(first, [{ id: 'a', mode: 'update', fields: ['contextWindow'] }])] })
    state.providers.r!.models = [{ id: 'a', name: 'a', contextWindow: 110 }]
    serve(doc(['a'], { limit: { context: 120 } }))
    const conflict = (await bindingDiff(ctx, { groupId })).results[0]!.conflicts[0]!
    expect(conflict.fields[0]).toMatchObject({ field: 'contextWindow', baseline: 100, old: 110, new: 120 })
    expect((await pendingUpdates(ctx)).results[0]?.conflicts[0]).toEqual(conflict)
    await editGroups(ctx, { method: 'groups.ignore', args: { ...version(ctx), groupId,
      rule: { routeId: 'r', kind: 'change', value: conflict.changeId! } } })
    expect((await pendingUpdates(ctx)).results[0]?.conflicts).toEqual([])
    expect((await bindingDiff(ctx, { groupId })).results[0]?.conflicts).toEqual([])
    serve(doc(['a'], { limit: { context: 130 } }))
    expect((await bindingDiff(ctx, { groupId })).results[0]?.conflicts).toHaveLength(1)
  })

  it('shows only prices still requiring confirmation and never promotes old catalog candidates', async () => {
    const { ctx } = await setup()
    const groupId = await group(ctx)
    await editGroups(ctx, { method: 'groups.policy', args: { ...version(ctx), groupId,
      policy: { mode: 'maintain', fields: { price: 'confirm' } } } })
    serve(doc(['a', 'b'], { cost: { input: 1, output: 2 } }))
    const diff = (await bindingDiff(ctx, { groupId })).results[0]!
    expect((await pendingUpdates(ctx)).results[0]?.priceChanges.map(p => p.id)).toEqual(['a'])
    await confirmPrices(ctx, { planId: diff.planId! })
    expect((await pendingUpdates(ctx)).results[0]).toMatchObject({ priceChanges: [], candidates: [] })
  })

  it('allows a local inverse after secret rotation, without restoring account access or bypassing later edits', async () => {
    const { ctx, state } = await setup()
    const groupId = await account(ctx)
    serve({ data: go('a').data.map(m => ({ ...m, limit: { context: 100, output: 20 } })) })
    const first = (await bindingDiff(ctx, { groupId })).results[0]!
    const batch = await applyPlans(ctx, { plans: [plan(first, [{ id: 'a', mode: 'update', fields: ['contextWindow', 'maxTokens'] }])] })
    const before = version(ctx)
    await ctx.get('credentials')!.set('KEY', 'rotated')
    expect(version(ctx)).toEqual(before)
    const fetch = serve({}, 500)
    const args = { batchId: batch.batchId! }
    const resolve = vi.spyOn(ctx.get('credentials')!, 'resolve')
    const preview = await previewUndo(ctx, args)
    expect(preview.items.map(i => i.reason)).toEqual([undefined, undefined])
    const result = await undo(ctx, { ...args, token: preview.token })
    expect(result.results[0]).toMatchObject({ changed: 1, skipped: 0 })
    expect(state.providers.r!.models).toEqual([{ id: 'a', name: 'a' }])
    expect(resolve).not.toHaveBeenCalled()
    expect(state.credentials.get('KEY')).toBe('rotated')
    const blocked = await bindingDiff(ctx, { groupId, ...version(ctx) })
    expect(blocked.results[0]?.errorCode).toBe('models-helper/unavailable')
    expect(blocked.results[0]?.planId).toBeUndefined()
    expect((await groupsList(ctx)).groups[0]?.scopeId).toBeUndefined()
    await expect(publicCatalog(ctx, { groupId })).rejects.toMatchObject({ code: 'models-helper/revision' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('keeps the lifetime boundary when the account grant has been replaced', async () => {
    const { ctx, state } = await setup()
    const groupId = await group(ctx)
    serve(doc(['a'], { limit: { context: 100 } }))
    const first = (await bindingDiff(ctx, { groupId })).results[0]!
    const batch = await applyPlans(ctx, { plans: [plan(first, [{ id: 'a', mode: 'update', fields: ['contextWindow'] }])] })
    state.credentials.set('KEY', 'new-account')
    await editGroups(ctx, { method: 'groups.authorize', args: { ...version(ctx), groupId, access: 'binding', confirm: true } })
    const args = { batchId: batch.batchId! }
    const preview = await previewUndo(ctx, args)
    expect(preview.items[0]?.reason).toBe('readOnly')
    expect((await undo(ctx, { ...args, token: preview.token })).results[0]).toMatchObject({ changed: 0, skipped: 1 })
  })

  it('lists non-restorable fields before undo, invalidates changed previews, and uses only the reviewed inverse', async () => {
    const { ctx, state } = await setup()
    const groupId = await group(ctx)
    serve(doc(['a'], { limit: { context: 100, output: 20 } }))
    const first = (await bindingDiff(ctx, { groupId })).results[0]!
    const batch = await applyPlans(ctx, { plans: [plan(first, [{ id: 'a', mode: 'update', fields: ['contextWindow', 'maxTokens'] }])] })
    const args = { batchId: batch.batchId! }
    const before = state.mutateCalls.length
    const initial = await previewUndo(ctx, args)
    expect(initial.items.every(item => !item.reason)).toBe(true)
    state.providers.r!.models = [{ id: 'a', name: 'a', contextWindow: 110, maxTokens: 20 }]
    await expect(undo(ctx, { ...args, token: initial.token })).rejects.toMatchObject({ code: 'models-helper/revision' })
    const next = await previewUndo(ctx, args)
    expect(next.items.map(item => item.reason)).toEqual(['changed', undefined])
    expect(state.mutateCalls).toHaveLength(before)
    const result = await undo(ctx, { ...args, token: next.token })
    expect(result.results[0]).toMatchObject({ changed: 1, skipped: 1 })
    expect(state.providers.r!.models).toEqual([{ id: 'a', name: 'a', contextWindow: 110 }])
    expect((await previewUndo(ctx, args)).items[1]?.reason).toBe('inactive')
  })
})
