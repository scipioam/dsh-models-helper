import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, readFile, rm, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { makeHost } from './host-fixture.ts'
import { goTemplates, goPublic, goDev, routerPublic } from './public-catalog-fixture.ts'
import { expectLossless } from './lossless.ts'
import { bindingApply, bindingBind, bindingDiff, bindingLock, bindingUnbind, cloneApply, clonePlan, helperStatus } from '../src/host/actions.ts'
import { applyPlans, catalogList, clearPlans, confirmPrices, toolPlan } from '../src/host/updates.ts'
import { defaultApplySelection } from '../src/shared/selection.ts'
import { editGroups, groupsList, previewKeys, replaceKeys, routeIdentity } from '../src/host/groups.ts'
import { dataDir, legacyDir, readBindings, readPriceFile } from '../src/host/store.ts'
import { fetchCatalog, scopeOf } from '../src/host/catalog.ts'
import { history, undo } from '../src/host/journal.ts'
import { readState, saveState, settingsView } from '../src/host/state.ts'
import { runDue, startScheduler } from '../src/host/scheduler.ts'
import { GO_MODELS_URL, normalizeGo } from '../src/host/sources.ts'
import { pricesList } from '../src/host/prices.ts'
import { registerAgentTools, CHECK_TOOL, APPLY_TOOL, STATUS_TOOL } from '../src/host/tools.ts'
import type { HostContext, ToolDefinition } from '../src/host/dsh.ts'
import type { BindingDiff, Protocol, ApplySelection } from '../src/shared/rpc.ts'
import type { Policy } from '../src/shared/updates.ts'
import type { PiAiModel } from '../src/host/pi-ai.ts'

const api = 'openai-completions'
const baseURL = 'https://opencode.ai/inference/go/openai/v1'
const template = 'opencode-go'
const source = { kind: 'models-dev' as const, provider: template }
const templates: PiAiModel[] = []
vi.mock('../src/host/pi-ai.ts', () => ({
  loadTemplateCatalog: async () => ({
    version: '1.10.0', providers: () => [template],
    models: (id: string) => templates.filter(m => m.provider === id),
    findModel: (provider: string, id: string) => templates.find(m => m.provider === provider && m.id === id),
    findModelByAnyProvider: () => undefined,
  }),
}))
const homes: string[] = []
async function setup(ids = ['a'], routes = ['r'], profile = 'web', root?: string) {
  const home = root ?? await mkdtemp(join(tmpdir(), 'dmh-m4-'))
  if (!root) homes.push(home)
  templates.splice(0, templates.length, { id: 't', api, baseUrl: baseURL, provider: template })
  const hosts = makeHost({
    home, profile, declared: routes, credentials: Object.fromEntries(routes.map(r => [r + '_API_KEY', 'sensitive'])),
    providers: Object.fromEntries(routes.map(r => [r, {
      api, baseURL, apiKeyEnv: r + '_API_KEY', models: ids.map(id => ({ id, name: id })),
    }])),
    bindings: Object.fromEntries(routes.map(route => [route, { route, source, template, api, baseURL, locks: [], autoIncludeNew: true }])),
  })
  return { ...hosts, home }
}
afterEach(async () => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  for (const path of homes.splice(0)) await rm(path, { recursive: true, force: true })
})
// Positive models.dev fixtures explicitly declare tools. Missing and
// negative evidence are covered separately by the presence tests.
function doc(ids: string[], extra: Record<string, unknown> = {}) {
  return { [template]: { id: template, api: baseURL, npm: '@ai-sdk/openai-compatible',
    models: Object.fromEntries(ids.map(id => [id, { id, name: id, family: 'test', tool_call: true, ...extra }])) } }
}
function serve(body: unknown, status = 200) {
  const fn = vi.fn(async (_url: string, _init?: RequestInit) =>
    new Response(status === 304 ? null : JSON.stringify(body), { status, headers: { etag: '"v1"' } }))
  vi.stubGlobal('fetch', fn)
  return fn
}
const version = (ctx: HostContext) => {
  const { revision, llmRevision } = settingsView(ctx)
  return { revision, llmRevision }
}
async function group(ctx: HostContext, routes = ['r']) {
  const result = await editGroups(ctx, { method: 'groups.save', args: { ...version(ctx), name: 'Go', routes, confirm: true } })
  return result.groups.find(g => g.name === 'Go')!.groupId
}
async function policy(ctx: HostContext, groupId: string, policy: Policy) {
  return editGroups(ctx, { method: 'groups.policy', args: { ...version(ctx), groupId, policy } })
}
async function check(ctx: HostContext, route = 'r') {
  return (await bindingDiff(ctx, { route })).results[0]!
}
function selection(diff: BindingDiff, items: ApplySelection[] = [{ id: 'a', mode: 'update', fields: ['contextWindow'] }]) {
  return { route: diff.route, planId: diff.planId, revision: diff.revision, selection: items }
}

describe('confirmed membership and migration', () => {
  it('suggests four routes, keeps identity on rename, splits and refuses automatic reattachment', async () => {
    const routes = ['chat', 'responses', 'gemini', 'anthropic'].map(n => template + '-' + n)
    const { ctx, state } = await setup(['a'], routes)
    const apis: Protocol[] = [api, 'openai-responses', 'google-generative-ai', 'anthropic-messages']
    for (const [i, r] of routes.entries()) state.providers[r]!.api = state.bindings[r]!.api = apis[i]
    const original = structuredClone(state.providers)
    const before = await groupsList(ctx)
    expect(before.groups).toHaveLength(4)
    expect(before.suggestions).toEqual([routes])
    expect(before.enabled).toBe(false)
    expect(state.mutateCalls).toHaveLength(0)
    const groupId = await group(ctx, routes)
    const renamed = await editGroups(ctx, { method: 'groups.save', args: { ...version(ctx), groupId, name: 'Renamed' } })
    expect(renamed.groups).toMatchObject([{ groupId, name: 'Renamed' }])
    const routeId = routes[0]!
    const mapped = await editGroups(ctx, { method: 'groups.map', args: { ...version(ctx), groupId, routeId, modelId: 'a', canonicalId: 'vendor/a-2026' } })
    expect(mapped.groups[0]?.members[0]?.models[0]?.canonicalId).toBe('vendor/a-2026')
    await group(ctx, [routes[3]!])
    expect((await groupsList(ctx)).groups.map(g => g.members.length)).toEqual([3, 1])
    expect(state.providers).toEqual(original)
    delete state.providers[routeId]
    await groupsList(ctx)
    state.providers[routeId] = original[routeId]!
    expect((await groupsList(ctx)).groups[0]?.members[0]?.readOnly).toBe('detached')
  })

  it('isolates profiles, previews and migrates once without absorbing M3 ownership or permissions', async () => {
    const { ctx, state, home } = await setup()
    await mkdir(legacyDir(ctx), { recursive: true })
    const path = join(legacyDir(ctx), 'snapshots.json')
    const body = JSON.stringify({ routes: { r: { models: { a: { name: 'a' }, b: {} } } } })
    await writeFile(path, body)
    const preview = await groupsList(ctx)
    expect(preview.legacy[0]?.snapshot).toBe(true)
    expect(state.mutateCalls).toHaveLength(0)
    for (let i = 0; i < 2; i++) await editGroups(ctx, { method: 'groups.migrate', args: { ...version(ctx), confirm: true } })
    expect(state.mutateCalls).toHaveLength(1)
    expect(state.sync.enabled).toBe(false)
    expect(await readFile(path, 'utf8')).toBe(body)
    expect((await readState(ctx)).routes.r).toMatchObject({ owned: {}, deleted: ['b'] })
    const other = await setup(['a'], ['r'], 'other', home)
    expect((await readState(other.ctx)).routes).toEqual({})
  })

  it('counts configured built-ins, keeps clone choices isolated and only copies a key on confirmation', async () => {
    const { ctx, state } = await setup()
    state.providers[template] = { apiKeyEnv: 'r_API_KEY' }
    serve(doc(['a']))
    expect((await helperStatus(ctx)).routes.find(r => r.id === template)?.modelCount).toBe(1)
    const plan = await clonePlan(ctx, { provider: template })
    const args = { provider: template, source, planId: plan.planId, copyKey: true,
      groups: [{ modelIds: ['a'], api: api as Protocol, baseURL, routeId: 'new', displayName: 'New', autoIncludeNew: true }] }
    plan.groups[0]!.models[0]!.fields.name = 'forged'
    await cloneApply(ctx, args)
    expect(state.providers.new?.models).toEqual([{ id: 'a', name: 'a' }])
    expect(state.credentials.get('NEW_API_KEY')).toBe('sensitive')
    expect(state.sync.enabled).toBeUndefined()
  })
})

describe('scope, baseline and trust', () => {
  it('500/26, single-model isolation, one persistent subscribed addition, ignore and restore', async () => {
    const ids = Array.from({ length: 500 }, (_, i) => 'm' + i)
    const { ctx } = await setup(ids.slice(0, 26))
    const groupId = await group(ctx)
    await policy(ctx, groupId, { mode: 'subscribe', family: 'test' })
    serve(doc(ids))
    expect(await check(ctx)).toMatchObject({ added: [], candidates: [], updates: [], removed: [] })
    expect((await bindingDiff(ctx, { route: 'r', discover: true })).results[0]?.candidates).toHaveLength(474)
    serve(doc([...ids, 'new']))
    await bindingDiff(ctx, { route: 'r', modelId: 'm1' })
    expect((await readState(ctx)).routes.r?.seen.new).toBeUndefined()
    for (let n = 0; n < 2; n++) expect((await check(ctx)).added.map(r => r.id)).toEqual(['new'])
    for (const restore of [false, true]) {
      await editGroups(ctx, { method: 'groups.ignore', args: { ...version(ctx), groupId, rule: { routeId: 'r', kind: 'model', value: 'new' }, restore } })
      expect((await check(ctx)).added.length).toBe(restore ? 1 : 0)
    }
  })
  it('revalidates with 304 and diagnoses failures without shrinking or advancing the baseline', async () => {
    const { ctx } = await setup()
    serve({}, 401)
    expect(await check(ctx)).toMatchObject({ errorCode: 'models-helper/source-failed', staleReason: 'HTTP 401' })
    const body = doc(['a', 'b', 'c'], { cost: { input: 0, output: 0 } })
    serve(body)
    const first = await check(ctx)
    const fetch = serve({}, 304)
    expect(await check(ctx)).toMatchObject({ online: true, fetchedAt: first.fetchedAt })
    expect(fetch.mock.calls[0]?.[1]?.headers).toMatchObject({ 'if-none-match': '"v1"' })
    const cached = await catalogList(ctx, { route: 'r' })
    expect(cached?.models[0]?.quote?.input).toBe(0)
    for (const respond of [() => serve({}, 403), () => serve(doc([])), () => serve({ ...body, has_more: true }),
      () => serve(doc(['d'])), () => serve({}, 503)]) {
      respond()
      const bad = await check(ctx)
      expect(bad.planId).toBeUndefined()
      expect(bad.removed).toEqual([])
      expect(bad.fetchedAt).toBe(first.fetchedAt)
      expect((await readState(ctx)).routes.r?.size).toBe(3)
    }
    expect((await readPriceFile(ctx)).routes.r?.models.a?.input).toBe(0)
  })
  it('only authenticates Go to the fixed endpoint, refuses key rotation and isolates account history', async () => {
    const { ctx, state } = await setup()
    const groupId = await group(ctx)
    const grant = (access: 'go-public' | 'go-account') => editGroups(ctx, { method: 'groups.authorize', args: { ...version(ctx), groupId, access, confirm: true } })
    const fetch = serve({ data: [{ id: 't' }] })
    await grant('go-public')
    await check(ctx)
    expect(fetch.mock.calls[0]?.[1]?.headers).not.toHaveProperty('authorization')
    await grant('go-account')
    expect(await catalogList(ctx, { route: 'r' })).toBeNull()
    await check(ctx)
    expect(fetch).toHaveBeenLastCalledWith(GO_MODELS_URL, expect.objectContaining({ redirect: 'error', headers: expect.objectContaining({ authorization: 'Bearer sensitive' }) }))
    const failed = serve({}, 401)
    expect((await check(ctx)).staleReason).toBe('HTTP 401')
    state.credentials.set('r_API_KEY', 'other')
    expect((await check(ctx)).error).toBeDefined()
    expect(failed).toHaveBeenCalledTimes(1)
    await expect(catalogList(ctx, { route: 'r' })).rejects.toThrow()
    await grant('go-account')
    expect(await catalogList(ctx, { route: 'r' })).toBeNull()
    expect(JSON.stringify([state.sync, await readState(ctx)])).not.toContain('sensitive')
  })
  it('shows shared impacts, cancels, and reports credential failures per reference', async () => {
    const { ctx, state } = await setup(['a'], ['r', 's', 'outside'])
    state.providers.outside!.apiKeyEnv = 'r_API_KEY'
    const groupId = await group(ctx, ['r', 's'])
    const preview = await previewKeys(ctx, { groupId })
    expect(preview.references[0]?.routes).toEqual(['outside', 'r'])
    const args = { ...preview, groupId, value: 'replacement', confirm: false }
    expect((await replaceKeys(ctx, args)).map(r => r.status)).toEqual(['unattempted', 'unattempted'])
    vi.spyOn(ctx.get('credentials')!, 'set').mockRejectedValueOnce(new Error('sensitive'))
    const result = await replaceKeys(ctx, { ...args, confirm: true })
    expect(result.map(r => r.status)).toEqual(['failed', 'success'])
    expect(JSON.stringify(result)).not.toContain('sensitive')
  })
})

describe('plans and journal', () => {
  it('protects edited A, deleted B, unknown fields and other routes after applying C and restarting', async () => {
    const { ctx, state } = await setup(['a', 'b', 'c'], ['r', 's'])
    serve(doc(['a','b','c'], { limit: { context: 100 } }))
    const initial = await check(ctx)
    await bindingApply(ctx, selection(initial, ['a','b','c'].map(id => ({ id, mode: 'update', fields: ['contextWindow'] }))))
    state.providers.r!.models = [{ id: 'a', name: 'a', contextWindow: 123 }, { id: 'c', name: 'c', contextWindow: 100, custom: 42 }]
    serve(doc(['a','b','c'], { limit: { context: 200 } }))
    const second = await check(ctx)
    await bindingApply(ctx, selection(second, [{ id: 'c', mode: 'update', fields: ['contextWindow'] }]))
    clearPlans(ctx)
    const third = await check(ctx)
    expect(third.conflicts.map(m => m.id)).toEqual(['a'])
    expect(third.added).toHaveLength(0)
    expect((await readState(ctx)).routes.r).toMatchObject({ deleted: ['b'], owned: { a: { contextWindow: 100 }, c: { contextWindow: 200 } } })
    expect(state.providers.r?.models).toMatchObject([{ contextWindow: 123 }, { custom: 42 }])
    expect(state.providers.s?.models).toEqual(['a','b','c'].map(id => ({ id, name: id })))
  })

  it('interleaves plans without substitution, rejects cross-caller reuse, hand edits, locks and stale revisions', async () => {
    const { ctx, state } = await setup()
    serve(doc(['a'], { limit: { context: 100 } }))
    const first = await check(ctx)
    serve(doc(['a'], { limit: { context: 200 } }))
    const second = await check(ctx)
    await expect(bindingApply(ctx, selection(first), 'tool')).rejects.toThrow()
    await expect(bindingApply(ctx, { ...selection(first), planId: undefined })).rejects.toThrow()
    first.updates[0]!.fields[0]!.new = 999
    await bindingApply(ctx, selection(first))
    expect(state.providers.r?.models).toMatchObject([{ contextWindow: 100 }])
    await expect(bindingApply(ctx, selection(second))).rejects.toThrow()
    const pending = await check(ctx)
    state.providers.r!.models = [{ id: 'a', name: 'changed' }]
    await expect(bindingApply(ctx, selection(pending))).rejects.toThrow()
    await bindingLock(ctx, { route: 'r', model: 'a', field: 'contextWindow', locked: true })
    await expect(bindingApply(ctx, selection(pending))).rejects.toThrow()
  })

  it('batches routes, recovers each observed field once and undoes only unchanged fields', async () => {
    const { ctx, state } = await setup(['a'], ['r','s'])
    const groupId = await group(ctx, ['r','s'])
    const fetch = serve(doc(['a'], { limit: { context: 100, output: 20 } }))
    const { results } = await bindingDiff(ctx, { groupId })
    expect(fetch).toHaveBeenCalledTimes(1)
    const batch = await applyPlans(ctx, { plans: results.map(r => selection(r, [{ id: 'a', mode: 'update', fields: ['contextWindow','maxTokens'] }])) })
    expect(state.mutateCalls.at(-1)?.ops).toHaveLength(2)
    const data = await readState(ctx)
    for (const i of data.history[0]!.items) i.status = 'pending'
    await saveState(ctx, data)
    const before = state.mutateCalls.length
    expect((await history(ctx))[0]?.items.every(i => i.status === 'applied')).toBe(true)
    expect(state.mutateCalls).toHaveLength(before)
    state.providers.r!.models = [{ id: 'a', name: 'a', contextWindow: 99, maxTokens: 20 }]
    const rollback = await undo(ctx, { batchId: batch.batchId! })
    expect(rollback.results.find(r => r.route === 'r')?.skipped).toBe(1)
    expect(state.providers.r!.models).toEqual([{ id: 'a', name: 'a', contextWindow: 99 }])
    expect(state.providers.s!.models).toEqual([{ id: 'a', name: 'a' }])
  })

  it('reports partial writes without claiming failed fields and protects modified additions', async () => {
    const { ctx, state } = await setup(['a'], ['r','s'])
    serve(doc(['a','b']))
    const { results } = await bindingDiff(ctx, { discover: true })
    const settings = ctx.get('settings')!
    const original = settings.mutate
    vi.spyOn(settings, 'mutate').mockImplementationOnce(async (ns, ops, rev) => {
      await original(ns, ops.slice(0, 1), rev)
      throw new Error('interrupted')
    })
    const batch = await applyPlans(ctx, { plans: results.map(r => selection(r, [{ id: 'b', mode: 'add' }])) })
    expect(batch.results.map(r => r.changed)).toEqual([1, 0])
    expect(batch.results[1]?.errorCode).toBe('models-helper/write-failed')
    state.providers.r!.models = [{ id: 'a' }, { id: 'b', name: 'edited' }]
    expect((await undo(ctx, { batchId: batch.batchId! })).results[0]?.skipped).toBe(1)
  })

  it('keeps reads local and an approval rejection outside the writer', async () => {
    const { ctx, state } = await setup()
    const fetch = serve(doc(['a'], { limit: { context: 100 } }))
    await pricesList(ctx)
    await groupsList(ctx)
    await helperStatus(ctx)
    expect(fetch).not.toHaveBeenCalled()
    const tools = new Map<string, ToolDefinition>()
    let ask!: (call: unknown) => { kind: string }
    const scoped = { ...ctx, get: () => ({ register(t: ToolDefinition) { tools.set(t.name, t); return () => {} } }),
      on: (_: string, listener: typeof ask) => { ask = listener; return () => {} } } as unknown as HostContext
    registerAgentTools(scoped, ctx)
    const checked = await tools.get(CHECK_TOOL)!.execute({ route: 'r' }, {}) as { results: BindingDiff[] }
    const args = selection(checked.results[0]!)
    expect(ask({ name: APPLY_TOOL, arguments: args }).kind).toBe('ask')
    // Simulate host rejecting by stopping at pre-execute.
    expect(state.mutateCalls).toHaveLength(0)
    await expect(bindingApply(ctx, args)).rejects.toThrow()
    expect(await tools.get(APPLY_TOOL)!.execute(args, {})).toMatchObject({ changed: 1 })
  })
})


const tick = (ctx: HostContext) => runDue(ctx, new AbortController().signal)
const enable = (ctx: HostContext, enabled = true, intervalHours = 24) =>
  editGroups(ctx, { method: 'sync.configure', args: { ...version(ctx), enabled, intervalHours } })

describe('opt-in scheduler', () => {
  it('does no work by default, catches up once, respects a manual plan and backs off after failure', async () => {
    const { ctx, state } = await setup()
    vi.useFakeTimers({ toFake: ['Date'] })
    const advance = (ms: number) => vi.setSystemTime(Date.now() + ms)
    const fetch = serve(doc(['a'], { limit: { context: 100 } }))
    const groupId = await group(ctx)
    await policy(ctx, groupId, { mode: 'maintain' })
    await tick(ctx)
    expect(fetch).not.toHaveBeenCalled()
    await enable(ctx)
    await tick(ctx)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(state.providers.r!.models).toMatchObject([{ contextWindow: 100 }])
    advance(4 * 86400_000)
    await Promise.all([tick(ctx), tick(ctx)])
    await tick(ctx)
    expect(fetch).toHaveBeenCalledTimes(2)
    advance(86400_000)
    const fail = serve({}, 503)
    await tick(ctx)
    await tick(ctx)
    expect(fail).toHaveBeenCalledTimes(1)
    advance(301_000)
    serve(doc(['a'], { limit: { context: 50 } }))
    const approval = await check(ctx)
    await tick(ctx)
    expect(state.providers.r!.models).toMatchObject([{ contextWindow: 100 }])
    await bindingApply(ctx, selection(approval))
    expect(state.providers.r!.models).toMatchObject([{ contextWindow: 50 }])
    await enable(ctx, false)
    advance(86400_000)
    const manual = serve(doc(['a']))
    await tick(ctx)
    expect(manual).not.toHaveBeenCalled()
    expect((await check(ctx)).online).toBe(true)
  })

  it('automatically adds only fresh matched explicit models, protects unowned values, locks and deletions', async () => {
    const { ctx, state } = await setup()
    vi.useFakeTimers({ toFake: ['Date'] })
    const groupId = await group(ctx)
    await policy(ctx, groupId, { mode: 'follow', additions: 'add', fields: { name: 'auto', input: 'auto' } })
    await enable(ctx, true, 1)
    await bindingLock(ctx, { route: 'r', model: 'a', field: 'contextWindow', locked: true })
    const fields = { name: 'source', limit: { context: 100, output: 20 }, modalities: { input: ['text'] } }
    serve(doc(['a', 'b'], fields))
    await tick(ctx)
    expect(state.providers.r!.models).toEqual([{ id: 'a', name: 'a' }])
    vi.setSystemTime(Date.now() + 3600_000)
    const body = doc(['a','b','c'], fields)
    Object.assign(body[template].models, { inferred: { id: 'inferred', ...fields, tool_call: true, reasoning: true } })
    serve(body)
    await tick(ctx)
    expect(state.providers.r!.models).toMatchObject([{ id: 'a', name: 'a' }, { id: 'c', contextWindow: 100 }])
    state.providers.r!.models = [{ id: 'a', name: 'a' }]
    vi.setSystemTime(Date.now() + 3600_000)
    await tick(ctx)
    expect(state.providers.r!.models).toHaveLength(1)
    expect((await readState(ctx)).routes.r?.deleted).toContain('c')
  })

  it.each(['disable', 'revoke', 'unbind', 'dispose'] as const)('cancels an in-flight task on %s', async action => {
    const { ctx, state } = await setup()
    const groupId = await group(ctx)
    await policy(ctx, groupId, { mode: 'maintain' })
    await enable(ctx)
    const started = deferred<void>()
    const pending = deferred<Response>()
    const fetch = vi.fn((_url: string, _init?: RequestInit) => { started.resolve(); return pending.promise })
    vi.stubGlobal('fetch', fetch)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const scheduler = startScheduler(ctx)
    await vi.advanceTimersByTimeAsync(5000)
    await started.promise
    if (action === 'dispose') await scheduler.dispose()
    else {
      scheduler.cancel()
      if (action === 'disable') await enable(ctx, false)
      if (action === 'revoke') await editGroups(ctx, { method: 'groups.authorize', args: { ...version(ctx), groupId, access: 'binding', confirm: true } })
      if (action === 'unbind') await bindingUnbind(ctx, { route: 'r' })
      await scheduler.dispose()
    }
    expect(fetch.mock.calls[0]?.[1]?.signal?.aborted).toBe(true)
    pending.resolve(new Response(JSON.stringify(doc(['a'], { limit: { context: 300 } }))))
    await vi.advanceTimersByTimeAsync(86400_000)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(state.mutateCalls.filter(c => c.ns === 'llm-pi-ai')).toEqual([])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('shares a download with a manual check and rechecks authorization even without a notification', async () => {
    const { ctx, state } = await setup()
    const groupId = await group(ctx)
    await policy(ctx, groupId, { mode: 'maintain' })
    await enable(ctx)
    const pending = deferred<Response>()
    const started = deferred<void>()
    const fetch = vi.fn(() => { started.resolve(); return pending.promise })
    vi.stubGlobal('fetch', fetch)
    const job = tick(ctx)
    await started.promise
    const manual = check(ctx)
    await new Promise(resolve => setTimeout(resolve, 40))
    pending.resolve(new Response(JSON.stringify(doc(['a']))))
    await job
    expect((await manual).planId).toBeDefined()
    expect(fetch).toHaveBeenCalledTimes(1)
    state.credentials.set('r_API_KEY', 'other')
    expect((await check(ctx)).planId).toBeUndefined()
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}

describe('failure boundaries and compatibility', () => {
  it('protects catalog defaults and modelOverrides, binds an explicit model list without taking ownership', async () => {
    const { ctx, state } = await setup()
    delete state.bindings.r
    const profile = state.providers.r!
    const options = { route: 'r', option: { source, template, api, baseURL } }
    const fetch = serve(doc(['a','b'], { name: 'changed' }))
    profile.modelOverrides = { a: { name: 'manual' } }
    await expect(bindingBind(ctx, options)).rejects.toThrow()
    expect(fetch).not.toHaveBeenCalled()
    delete profile.modelOverrides
    const result = await bindingBind(ctx, options)
    expect(result.diff.conflicts.map(r => r.id)).toEqual(['a'])
    expect(result.diff.added).toHaveLength(0)
    expect(state.providers.r!.models).toEqual([{ id: 'a', name: 'a' }])
    delete profile.models
    expect((await check(ctx)).planId).toBeUndefined()
  })
  it('keeps single-model selections inside their scope, expires plans and never retries a stale submission', async () => {
    const { ctx, state } = await setup(['a','b'])
    vi.useFakeTimers({ toFake: ['Date'] })
    serve(doc(['a','b'], { limit: { context: 100 } }))
    const single = (await bindingDiff(ctx, { route: 'r', modelId: 'a' })).results[0]!
    expect(single.updates.map(m => m.id)).toEqual(['a'])
    await expect(bindingApply(ctx, selection(single, [{ id: 'b', mode: 'update', fields: ['contextWindow'] }]))).rejects.toThrow()
    vi.setSystemTime(Date.now() + 16 * 60_000)
    await expect(bindingApply(ctx, selection(single))).rejects.toThrow()
    const ready = await check(ctx)
    const mutate = vi.spyOn(ctx.get('settings')!, 'mutate').mockRejectedValueOnce(new Error('changed since it was read'))
    await expect(bindingApply(ctx, selection(ready))).rejects.toMatchObject({ code: 'models-helper/revision' })
    expect(mutate).toHaveBeenCalledTimes(1)
    expect(state.mutateCalls).toHaveLength(0)
    expect((await history(ctx))[0]?.items[0]?.status).toBe('failed')
  })
  it('confirms reviewed public quotes separately, preserves overrides and never substitutes template costs in catalog', async () => {
    const { ctx, state } = await setup()
    state.priceOverrides.r = { a: { input: 9, output: 10 } }
    const groupId = await group(ctx)
    templates[0]!.cost = { input: 100, output: 200 }
    await policy(ctx, groupId, { mode: 'manual', fields: { price: 'confirm' } })
    const body = doc(['a'], { cost: { input: 1, output: 2 } })
    Object.assign(body[template].models, { t: { id: 't' } })
    serve(body)
    const diff = await check(ctx)
    expect(diff.priceChanges[0]?.overridden).toBe(true)
    expect((await readPriceFile(ctx)).routes.r).toBeUndefined()
    await confirmPrices(ctx, { planId: diff.planId! })
    expect((await readPriceFile(ctx)).routes.r?.models.a?.input).toBe(1)
    expect((await catalogList(ctx, { route: 'r' }))?.models.find(m => m.modelId === 't')?.quote).toBeUndefined()
    expect((await pricesList(ctx)).routes[0]?.models[0]).toMatchObject({ source: 'override', price: { input: 9 } })
    expect(JSON.stringify(state.providers)).not.toContain('price')
  })
  it('supports Go v2 data, 304, private no-store and paginated responses without changing permissions', async () => {
    const { ctx } = await setup()
    const groupId = await group(ctx)
    await editGroups(ctx, { method: 'groups.authorize', args: { ...version(ctx), groupId, access: 'go-account', confirm: true } })
    const body = { data: [{ id: 'a', type: 'chat', name: 'a', owned_by: 'vendor',
      api: { 'chat-completions': { base_url: baseURL, sdk: { aisdk: '@ai-sdk/openai-compatible' } } },
      cost: { text: { input: { price: 1, cache: { read: 0.2 } }, output: { price: 5 } } },
      modalities: { input: ['text', 'image/png'] } }] }
    serve(body)
    const first = await check(ctx)
    const conditional = serve({}, 304)
    expect((await check(ctx)).fetchedAt).toBe(first.fetchedAt)
    expect(conditional.mock.calls[0]?.[1]?.headers).toMatchObject({ 'if-none-match': '"v1"' })
    expect((await catalogList(ctx, { route: 'r' }))?.models[0]).toMatchObject({
      input: ['text','image'], vendor: 'vendor', quote: { input: 1, output: 5, cacheRead: 0.2 },
    })
    serve({ ...body, nextPageToken: 'more' })
    expect((await check(ctx)).planId).toBeUndefined()
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify(body), { headers: { 'cache-control': 'private, no-store' } }))
    await check(ctx)
    expect(await catalogList(ctx, { route: 'r' })).toBeNull()
    expect((await readPriceFile(ctx)).routes.r).toBeUndefined()
  })
  it('fails closed for unverified targets, invalid templates, competing sources and missing evidence', async () => {
    const { ctx, state } = await setup()
    state.providers.r!.baseURL = state.bindings.r!.baseURL = 'https://example.test/models'
    const groupId = await group(ctx)
    const fetch = serve(doc(['a']))
    await expect(editGroups(ctx, { method: 'groups.authorize', args: { ...version(ctx), groupId, access: 'go-account', confirm: true } })).rejects.toThrow()
    expect(fetch).not.toHaveBeenCalled()
    expect((await check(ctx)).staleReason).toBe('template-missing')
    expect(fetch.mock.calls[0]?.[1]?.headers).not.toHaveProperty('authorization')
    const other = await setup()
    const conflict = doc(['a'])
    Object.assign(conflict[template].models, { duplicate: { id: 'a', name: 'different' } })
    serve(conflict)
    expect((await check(other.ctx)).staleReason).toBe('source-conflict')
    expect((await readState(other.ctx)).routes.r?.seen).toEqual({})
  })
})

describe('replacement accounts and recovery', () => {
  it('does not transfer write ownership or undo rights to a replacement account', async () => {
    const { ctx, state } = await setup()
    const groupId = await group(ctx)
    serve(doc(['a'], { limit: { context: 100 } }))
    const result = await bindingApply(ctx, selection(await check(ctx)))
    state.credentials.set('r_API_KEY', 'new-account')
    await editGroups(ctx, { method: 'groups.save', args: { ...version(ctx), groupId, name: 'New', routes: ['r'], confirm: true } })
    serve(doc(['a'], { limit: { context: 200 } }))
    const diff = await check(ctx)
    expect(diff.conflicts).toHaveLength(1)
    expect((await undo(ctx, { batchId: result.batchId! })).results[0]?.skipped).toBe(1)
    expect(state.providers.r!.models).toMatchObject([{ contextWindow: 100 }])
  })

  it('recovers a mixed intent from disk without replaying uncertain writes or removing the last model', async () => {
    const { ctx, state } = await setup(['a','b','c'])
    serve(doc(['a','b','c'], { limit: { context: 100 } }))
    const diff = await check(ctx)
    await bindingApply(ctx, selection(diff, ['a','b','c'].map(id => ({ id, mode: 'update', fields: ['contextWindow'] }))))
    const data = await readState(ctx)
    for (const item of data.history[0]!.items) item.status = 'pending'
    data.routes.r!.owned = {}
    state.providers.r!.models = [{ id: 'a', contextWindow: 100 }, { id: 'b' }, { id: 'c', contextWindow: 33 }]
    await saveState(ctx, data)
    clearPlans(ctx)
    const before = state.mutateCalls.length
    expect((await history(ctx))[0]?.items.map(i => i.status)).toEqual(['applied','failed','conflict'])
    expect((await readState(ctx)).routes.r?.owned).toEqual({ a: { contextWindow: 100 } })
    expect(state.mutateCalls).toHaveLength(before)
    serve(doc(['a','b','c','d']))
    const add = (await bindingDiff(ctx, { route: 'r', discover: true })).results[0]!
    const batch = await bindingApply(ctx, selection(add, [{ id: 'd', mode: 'add' }]))
    state.providers.r!.models = [{ id: 'd', name: 'd' }]
    expect((await undo(ctx, { batchId: batch.batchId! })).results[0]?.skipped).toBe(1)
    expect(state.providers.r!.models).toHaveLength(1)
  })

  it('does not lose a confirmed grant when the settings write conflicts', async () => {
    const { ctx } = await setup()
    const groupId = await group(ctx)
    vi.spyOn(ctx.get('settings')!, 'mutate').mockRejectedValueOnce(new Error('changed since it was read'))
    await expect(editGroups(ctx, { method: 'groups.authorize', args: { ...version(ctx), groupId, access: 'go-account', confirm: true } })).rejects.toMatchObject({ code: 'models-helper/revision' })
    const fetch = serve(doc(['a']))
    expect((await check(ctx)).online).toBe(true)
    expect(fetch.mock.calls[0]?.[1]?.headers).not.toHaveProperty('authorization')
  })
})

const requiredFields = { limit: { context: 200, output: 20 }, modalities: { input: ['text'] } }

describe('M4-R1 migration', () => {
  async function legacyFiles(ctx: HostContext, identity?: string) {
    await mkdir(legacyDir(ctx), { recursive: true })
    await writeFile(join(legacyDir(ctx), 'snapshots.json'), JSON.stringify({
      routes: { r: { identity, models: { a: { name: 'a' }, b: {} } } },
    }))
    await writeFile(join(legacyDir(ctx), 'prices.json'), JSON.stringify({
      routes: { r: { fetchedAt: '2026-11-18T00:00:00Z', models: { a: { input: 1, output: 2 }, b: { input: 3, output: 4 } } } },
    }))
  }
  const migrate = (ctx: HostContext) => editGroups(ctx, { method: 'groups.migrate', args: { ...version(ctx), confirm: true } })

  it.each(['group first', 'migration first'])('imports once and keeps deleted B out of follow (%s)', async order => {
    const { ctx, state } = await setup()
    await legacyFiles(ctx)
    if (order === 'migration first') await migrate(ctx)
    const groupId = await group(ctx)
    await policy(ctx, groupId, { mode: 'follow', additions: 'add' })
    const before = settingsView(ctx).config.groups
    await migrate(ctx)
    const count = state.mutateCalls.length
    expect((await migrate(ctx)).migrated).toBe(true)
    expect(state.mutateCalls).toHaveLength(count)
    expect(settingsView(ctx).config.groups).toEqual(before)
    expect.soft((await readPriceFile(ctx)).routes.r?.models).toEqual({ a: { input: 1, output: 2 } })
    expect.soft((await readState(ctx)).routes.r).toMatchObject({ deleted: ['b'], owned: {} })
    serve(doc(['a'], requiredFields))
    await check(ctx)
    await enable(ctx)
    serve(doc(['a', 'b', 'c'], requiredFields))
    await tick(ctx)
    expect(state.providers.r!.models).toMatchObject([{ id: 'a' }, { id: 'c' }])
  })

  it('merges evidence without replacing newer ownership, seen IDs, prices or group settings', async () => {
    const { ctx } = await setup()
    await legacyFiles(ctx)
    const groupId = await group(ctx)
    await policy(ctx, groupId, { mode: 'follow' })
    serve(doc(['a', 'old'], { ...requiredFields, cost: { input: 9, output: 9 } }))
    await bindingApply(ctx, selection(await check(ctx)))
    serve(doc(['a', 'old', 'b', 'c'], { ...requiredFields, cost: { input: 9, output: 9 } }))
    await check(ctx)
    const before = (await readState(ctx)).routes.r!
    await migrate(ctx)
    expect((await readState(ctx)).routes.r).toMatchObject({
      epoch: before.epoch, owned: before.owned, seen: before.seen, pending: ['c'], deleted: ['b'],
    })
    expect((await readPriceFile(ctx)).routes.r?.models.a?.input).toBe(9)
  })

  it('rolls back a migration revision conflict and fills only missing prices on retry', async () => {
    const { ctx } = await setup(['a', 'b'], ['r', 's'])
    await legacyFiles(ctx)
    const groupId = await group(ctx, ['r', 's'])
    await policy(ctx, groupId, { mode: 'maintain' })
    await enable(ctx)
    serve(doc(['a'], { cost: { input: 9, output: 10 } }))
    await check(ctx)
    const original = settingsView(ctx).config
    const before = await readState(ctx)
    vi.spyOn(ctx.get('settings')!, 'mutate').mockRejectedValueOnce(new Error('changed since it was read'))
    await expect(migrate(ctx)).rejects.toMatchObject({ code: 'models-helper/revision' })
    expect(settingsView(ctx).config).toEqual(original)
    expect(await readState(ctx)).toEqual(before)
    expect((await readPriceFile(ctx)).routes.r?.models.b).toBeUndefined()
    await migrate(ctx)
    expect(settingsView(ctx).config).toMatchObject({ groups: original.groups, enabled: true })
    expect((await pricesList(ctx)).routes.find(row => row.route === 'r')?.models).toMatchObject([
      { id: 'a', price: { input: 9 }, online: true },
      { id: 'b', price: { input: 3 }, online: false, fetchedAt: '2026-11-18T00:00:00Z' },
    ])
  })

  it.each(['rotation', 'identity', 'missing', 'corrupt', 'invalid-row', 'detached', 'unknown', 'no-overlap'])('does not mark an unsafe import complete (%s)', async problem => {
    const { ctx, state } = await setup()
    await legacyFiles(ctx, problem === 'identity' ? 'different' : undefined)
    await group(ctx)
    if (problem === 'unknown') state.credentials.clear()
    if (problem === 'no-overlap') state.providers.r!.models = [{ id: 'unrelated' }]
    if (problem === 'rotation' || problem === 'detached') state.credentials.set('r_API_KEY', 'different')
    if (problem === 'detached') await group(ctx)
    if (problem === 'missing') delete state.providers.r
    if (problem === 'corrupt') await writeFile(join(legacyDir(ctx), 'snapshots.json'), '{')
    if (problem === 'invalid-row') await writeFile(join(legacyDir(ctx), 'snapshots.json'), '{"routes":{"r":null}}')
    await expect(migrate(ctx)).rejects.toThrow()
    expect(settingsView(ctx).config.migrated).toBe(false)
    expect((await readState(ctx)).routes.r?.deleted ?? []).toEqual([])
    expect((await readPriceFile(ctx)).routes.r).toBeUndefined()
  })
})

describe('M4-R2 bounded undo', () => {
  it('leaves a legacy inverse with missing evidence unowned', async () => {
    const { ctx, state } = await setup()
    state.providers.r!.models = [{ id: 'a', name: 'a', contextWindow: 123 }]
    serve(doc(['a'], { limit: { context: 200 } }))
    const result = await bindingApply(ctx, selection(await check(ctx)))
    await undo(ctx, { batchId: result.batchId! })
    const data = await readState(ctx)
    const inverse = data.history[0]!
    const item = inverse.items[0]!
    data.history = [inverse]
    item.status = 'pending'
    delete item.restore
    data.routes.r!.owned.a = { contextWindow: 200 }
    await saveState(ctx, data)
    await history(ctx)
    expect((await readState(ctx)).routes.r?.owned.a?.contextWindow).toBeUndefined()
  })

  it.each([49, 50])('restores ownership and survives restart at %i batches', async count => {
    const ids = ['a', 'b', 'c', 'd']
    const { ctx, state } = await setup(ids)
    const groupId = await group(ctx)
    await policy(ctx, groupId, { mode: 'maintain' })
    const change = async (value: number, ...models: string[]) => {
      serve(doc(ids, { limit: { context: value } }))
      return bindingApply(ctx, selection(await check(ctx), models.map(id => ({ id, mode: 'update', fields: ['contextWindow'] }))))
    }
    const current = () => state.providers.r!.models as { id: string; contextWindow?: number }[]
    current()[0]!.contextWindow = 123
    await change(100, 'c')
    const batch = await change(200, 'a', 'c', 'd')
    for (let n = 1; n < count; n++) await change(200 + n, 'b')
    current()[3]!.contextWindow = 333
    const settings = ctx.get('settings')!
    const original = settings.mutate
    let pending!: Awaited<ReturnType<typeof readState>>
    vi.spyOn(settings, 'mutate').mockImplementationOnce(async (...args) => {
      pending = await readState(ctx)
      await original(...args)
    })
    const result = await undo(ctx, { batchId: batch.batchId! })
    expect(result.results[0]?.skipped).toBe(1)
    expect(current().map(m => m.contextWindow)).toEqual([123, 199 + count, 100, 333])
    expect(pending.history).toHaveLength(50)
    expect(pending.history.some(h => h.batchId === batch.batchId)).toBe(count === 49)
    expect.soft((await readState(ctx)).routes.r?.owned.a?.contextWindow).toBeUndefined()
    await saveState(ctx, pending)
    clearPlans(ctx)
    const writes = state.mutateCalls.length
    expect((await history(ctx))[0]?.items.map(i => i.status)).toEqual(['applied', 'applied'])
    expect(state.mutateCalls).toHaveLength(writes)
    const owned = (await readState(ctx)).routes.r!.owned
    expect.soft(owned.a?.contextWindow).toBeUndefined()
    expect(owned.c?.contextWindow).toBe(100)
    await enable(ctx)
    serve(doc(ids, { limit: { context: 200 } }))
    await tick(ctx)
    expect(current().map(m => m.contextWindow)).toEqual([123, 199 + count, 200, 333])
  })
})

describe('M4-R3 OpenRouter', () => {
  const chat = 'aion-labs/aion-2.0'
  const messages = 'anthropic/claude-fable-5'
  const gateway = 'https://openrouter.ai/api/v1'
  const official = (id: string) => ({ id, supported_parameters: ['tools'], context_length: 12345 })
  async function router(kind: 'openrouter' | 'models-dev') {
    const host = await setup([chat])
    const { state } = host
    state.providers.r!.baseURL = gateway
    Object.assign(state.bindings.r!, { baseURL: gateway, template: 'openrouter', source: { kind, provider: 'openrouter' } })
    templates.push({ provider: 'openrouter', id: chat, name: chat, api, baseUrl: gateway },
      { provider: 'openrouter', id: messages, api: 'anthropic-messages', baseUrl: 'https://openrouter.ai/api',
        compat: { forceAdaptiveThinking: true }, thinkingLevelMap: { high: 'foreign' } })
    return host
  }
  it.each(['openrouter', 'models-dev'] as const)('uses only target-compatible fields in a mixed catalog (%s)', async kind => {
    const { ctx, state } = await router(kind)
    serve(kind === 'openrouter' ? { data: [official(chat), official(messages)] } :
      { openrouter: { npm: '@openrouter/ai-sdk-provider', api: gateway,
        models: { [chat]: { id: chat, tool_call: true, limit: { context: 12345 } }, [messages]: { id: messages, tool_call: true, ...requiredFields } } } })
    const diff = await check(ctx)
    expect(diff.catalog?.complete).toBe(true)
    expect(diff.planId).toBeDefined()
    expect(diff.removed).toEqual([])
    expect(diff.updates[0]?.id).toBe(chat)
    const add = (await bindingDiff(ctx, { route: 'r', discover: true })).results[0]!
    expect(add.candidates.map(m => m.id)).toEqual([messages])
    await bindingApply(ctx, selection(add, [{ id: messages, mode: 'add' }]))
    const added = (state.providers.r!.models as Record<string, unknown>[])[1]!
    expect(added).not.toHaveProperty('compat')
    expect(added.reasoningEfforts === false || added.reasoningEfforts === undefined).toBe(true)
  })
  it('respects an explicit Messages target without borrowing Chat template fields', async () => {
    const { ctx, state } = await router('openrouter')
    Object.assign(state.providers.r!, { api: 'anthropic-messages', baseURL: 'https://openrouter.ai/api' })
    Object.assign(state.bindings.r!, { api: 'anthropic-messages', baseURL: 'https://openrouter.ai/api' })
    templates.find(t => t.id === chat)!.thinkingLevelMap = { high: 'foreign' }
    serve({ data: [chat, messages].map(id => ({ ...official(id), endpoints: ['/api/v1/chat/completions', '/api/v1/messages'] })) })
    const diff = await check(ctx)
    expect(diff.catalog?.complete).toBe(true)
    expect(diff.removed).toEqual([])
    expect(JSON.stringify(diff.updates)).not.toContain('foreign')
    expect((await catalogList(ctx, { route: 'r' }))?.models.map(m => m.api)).toEqual(['anthropic-messages', 'anthropic-messages'])
  })

  it('does not mark a configured model removed when its source switches endpoints without a template', async () => {
    const { ctx, state } = await router('openrouter')
    state.providers.r!.models = [{ id: 'new/model' }]
    serve({ data: [official(chat), official('new/model')] })
    await check(ctx)
    serve({ data: [official(chat), official('other/model'), { ...official('new/model'), endpoints: ['/api/v1/messages'] }] })
    const diff = await check(ctx)
    expect(diff.removed).toEqual([])
    expect(diff.catalog).toMatchObject({ complete: false, issues: [{ modelId: 'new/model' }] })
    expect((await readState(ctx)).routes.r?.seen).not.toHaveProperty('other/model')
  })

  it('isolates duplicate IDs in a read-only first observation and waits for a complete baseline', async () => {
    const { ctx } = await router('openrouter')
    const groupId = await group(ctx)
    await policy(ctx, groupId, { mode: 'follow', additions: 'add' })
    serve({ data: [official(chat), official(messages), { ...official(messages), context_length: 42 }] })
    const bad = await check(ctx)
    expect(bad.catalog).toMatchObject({ complete: false, issues: [{ modelId: messages, reason: 'source-conflict' }] })
    expect(bad.planId).toBeUndefined()
    expect((await catalogList(ctx, { route: 'r' }))?.models.map(m => m.modelId)).toEqual([chat])
    expect((await readState(ctx)).routes.r?.seen).toEqual({})
    expect((await readPriceFile(ctx)).routes.r).toBeUndefined()
    serve({ data: [official(chat), official(messages)] })
    const good = await check(ctx)
    expect(good.catalog?.complete).toBe(true)
    expect(good.added).toEqual([])
  })

  it('isolates contradictory endpoints without removal, baseline advancement or automatic writes', async () => {
    const { ctx, state } = await router('openrouter')
    const groupId = await group(ctx)
    await policy(ctx, groupId, { mode: 'follow', additions: 'add' })
    serve({ data: [official(chat)] })
    await check(ctx)
    const before = (await readState(ctx)).routes.r!
    serve({ data: [{ ...official(chat), endpoints: ['/api/v1/messages'] }, official('vendor/new')] })
    const result = await check(ctx)
    expect(result.catalog).toMatchObject({ complete: false, reason: 'source-conflict',
      issues: [{ modelId: chat, reason: 'source-conflict' }] })
    expect(result.removed).toEqual([])
    expect(result.updates).toEqual([])
    await enable(ctx)
    await tick(ctx)
    expect(state.mutateCalls.filter(c => c.ns === 'llm-pi-ai')).toHaveLength(0)
    expect((await readState(ctx)).routes.r).toMatchObject({ seen: before.seen, size: 1, validatedAt: before.validatedAt })
  })
})

describe('M4-R4 Go v2', () => {
  function go(id: string, tools?: boolean) {
    return { id, name: id, type: 'chat', owned_by: 'opencode-go', canonical_id: 'vendor/' + id,
      api: { 'chat-completions': { base_url: baseURL, sdk: { aisdk: '@ai-sdk/openai-compatible' } } },
      ...requiredFields, capabilities: { tools: { supported: tools }, reasoning: { supported: true, effort: ['low', 'high'] } } }
  }
  async function granted(access: 'go-public' | 'go-account', settings: Policy) {
    const host = await setup()
    const { ctx } = host
    const groupId = await group(ctx)
    await editGroups(ctx, { method: 'groups.authorize', args: { ...version(ctx), groupId, access, confirm: true } })
    await policy(ctx, groupId, settings)
    serve({ data: [go('a', true)] })
    expect((await check(ctx)).catalog?.complete).toBe(true)
    return host
  }
  it('parses nested capabilities, canonical identity and legacy evidence without inventing support', () => {
    const rows = normalizeGo(JSON.stringify({ data: [
      go('blocked', false), { ...go('unknown'), canonical_id: undefined, capabilities: {} },
      { ...go('legacy'), capabilities: { tool_call: true, reasoning: true }, reasoning_options: [{ type: 'effort', values: ['high'] }] },
    ] }))
    expect(rows[0]).toMatchObject({ id: 'blocked', tools: false, canonicalId: 'vendor/blocked', vendor: 'vendor',
      reasoning: { supported: true, kind: 'effort', efforts: ['low', 'high'] } })
    expect(rows[1]?.reasoning).toBeUndefined()
    expect(rows[1]).not.toHaveProperty('tools', true)
    expect(rows[1]?.vendor).toBeUndefined()
    expect(rows[2]).toMatchObject({ tools: true, reasoning: { supported: true, efforts: ['high'] } })
  })

  it.each(['go-public', 'go-account'] as const)('automatically writes only supported explicit additions (%s)', async access => {
    const { ctx, state } = await granted(access, { mode: 'follow', additions: 'add' })
    const fetch = serve({ data: [go('a', true), go('blocked', false), go('unknown'), go('ok', true),
      { ...go('inferred'), capabilities: { tools: { supported: true }, reasoning: { supported: true } } },
      { ...go('other-protocol', true), api: { messages: { base_url: 'https://opencode.ai/inference/go/anthropic/v1' } } },
    ] })
    await enable(ctx)
    await tick(ctx)
    expect(fetch.mock.calls[0]?.[1]?.headers).toEqual(access === 'go-account'
      ? expect.objectContaining({ authorization: 'Bearer sensitive' }) : expect.not.objectContaining({ authorization: expect.anything() }))
    expect(state.providers.r!.models).toMatchObject([{ id: 'a' }, { id: 'ok', reasoningEfforts: { low: 'low', high: 'high' } }])
    expect((await history(ctx))[0]?.origin).toBe('background')
    const catalog = await catalogList(ctx, { route: 'r' })
    expect(catalog?.models.find(m => m.modelId === 'blocked')).toMatchObject({ tools: false, reasoning: true, canonicalId: 'vendor/blocked' })
    expect(catalog?.models.find(m => m.modelId === 'inferred')?.provenance.reasoningEfforts).toBe('inferred')
    expect(catalog?.models.map(m => m.modelId)).not.toContain('other-protocol')
  })

  it('requires endpoint evidence and never promotes template defaults to explicit efforts', async () => {
    const { ctx, state } = await granted('go-public', { mode: 'follow', additions: 'add' })
    templates.push(...['missing-url', 'implicit', 'levels'].map(id => ({
      provider: template, id, api, baseUrl: baseURL, thinkingLevelMap: { high: 'other' },
    })))
    serve({ data: [go('a', true), { ...go('missing-url', true), api: undefined },
      { ...go('implicit', true), capabilities: { tools: { supported: true }, reasoning: { supported: true } } },
      go('levels', true)] })
    await enable(ctx)
    await tick(ctx)
    expect(state.providers.r!.models).toMatchObject([{ id: 'a' }, { id: 'levels' }])
    expect((state.providers.r!.models as Record<string, unknown>[])[1]?.reasoningEfforts).toEqual({ low: 'low', high: 'high' })
  })

  it('subscribes by canonical vendor and supported reasoning, never by channel or unknown owner', async () => {
    const { ctx, state } = await granted('go-account', { mode: 'subscribe', vendor: 'vendor', capability: 'reasoning', additions: 'add' })
    serve({ data: [go('a', true), go('match', true),
      { ...go('foreign', true), canonical_id: 'other/x' },
      { ...go('unknown', true), owned_by: 'vendor', canonical_id: undefined },
      { ...go('channel', true), owned_by: 'vendor', canonical_id: 'opencode-go/wrong' },
      { ...go('unsupported', true), capabilities: { tools: { supported: true }, reasoning: { supported: false } } },
    ] })
    await enable(ctx)
    await tick(ctx)
    expect(state.providers.r!.models).toMatchObject([{ id: 'a' }, { id: 'match' }])
  })
})

describe('M4-R5 price noise', () => {
  const ids = Array.from({ length: 500 }, (_, i) => 'm' + i)
  const active = ids.slice(0, 26)
  const first = { input: 1, output: 2 }
  const next = { input: 3, output: 4 }
  it('confirms 26 configured prices, retains 500 quotes and supports explicit discovery and subscription', async () => {
    const { ctx, state } = await setup(active)
    state.priceOverrides.r = { m0: { input: 9, output: 9 } }
    const groupId = await group(ctx)
    await policy(ctx, groupId, { mode: 'follow', fields: { price: 'confirm' } })
    serve(doc(ids, { cost: first }))
    const diff = await check(ctx)
    expect(diff.priceChanges).toHaveLength(26)
    expect(diff.priceChanges[0]?.overridden).toBe(true)
    expect(await confirmPrices(ctx, { planId: diff.planId! })).toEqual({ changed: 26 })
    expect(Object.keys((await readPriceFile(ctx)).routes.r!.models)).toEqual(active)
    expect((await catalogList(ctx, { route: 'r' }))?.models.filter(m => m.quote)).toHaveLength(500)
    expect((await bindingDiff(ctx, { route: 'r', discover: true })).results[0]?.candidates).toHaveLength(474)
    const single = (await bindingDiff(ctx, { route: 'r', modelId: 'm99' })).results[0]!
    expect(single.priceChanges.map(p => p.id)).toEqual(['m99'])
    serve(doc([...ids, 'new'], { cost: first }))
    expect((await check(ctx)).priceChanges.map(p => p.id)).toEqual(['new'])
    expect((await pricesList(ctx)).routes[0]?.models[0]).toMatchObject({ source: 'override', price: { input: 9 } })
  })

  it('keeps all 474 changed old candidate quotes out of a routine update', async () => {
    const { ctx } = await setup(active)
    serve(doc(ids, { cost: first }))
    await check(ctx)
    const changed = doc(ids, { cost: next })
    Object.assign(changed[template].models, doc(active, { cost: first })[template].models)
    serve(changed)
    expect((await check(ctx)).priceChanges).toHaveLength(0)
    const quotes = (await catalogList(ctx, { route: 'r' }))!.models
    expect(quotes.filter(m => m.quote?.input === 3)).toHaveLength(474)
    expect((await readPriceFile(ctx)).routes.r?.models.m499).toEqual(next)
    serve(doc(ids, { cost: next }))
    expect((await check(ctx)).priceChanges.map(p => p.id)).toEqual(active)
  })
})

describe('M4-R6 local ignores', () => {
  it.each(['model', 'family', 'vendor', 'change'] as const)('projects %s ignore and restore immediately across checks', async kind => {
    const { ctx } = await setup()
    const groupId = await group(ctx)
    await policy(ctx, groupId, { mode: 'follow' })
    serve(doc(['a']))
    await check(ctx)
    const fetch = serve(doc(['a', 'maker/new']))
    const change = (await check(ctx)).added[0]!.changeId!
    const rule = { kind, routeId: 'r', value: { model: 'maker/new', family: 'test', vendor: 'maker', change }[kind] }
    const pending = async () => (await catalogList(ctx, { route: 'r' }))!.models.find(m => m.modelId === 'maker/new')!.pending
    const before = (await readState(ctx)).routes.r!
    expect(await pending()).toBe(true)
    for (const restore of [false, true]) {
      const calls = fetch.mock.calls.length
      await editGroups(ctx, { method: 'groups.ignore', args: { ...version(ctx), groupId, rule, restore } })
      clearPlans(ctx)
      expect.soft(await pending()).toBe(restore)
      expect(fetch).toHaveBeenCalledTimes(calls)
      const result = await check(ctx)
      expect(result.added.map(m => m.changeId)).toEqual(restore ? [change] : [])
      expect((await readState(ctx)).routes.r).toMatchObject({ pending: ['maker/new'], seen: before.seen })
    }
  })
})

describe('M4-R7 binding lifetime', () => {
  const options = { route: 'r', option: { source, template, api, baseURL } }
  const accountRow = (id: string) => ({
    id, name: id, limit: { context: 64000, output: 16000 }, modalities: { input: ['text'] },
    api: { 'chat-completions': { base_url: baseURL } }, capabilities: { tools: { supported: true } },
  })
  const grant = (ctx: HostContext, groupId: string) => editGroups(ctx, {
    method: 'groups.authorize', args: { ...version(ctx), groupId, access: 'go-account', confirm: true },
  })
  const writes = (host: ReturnType<typeof makeHost>) => host.state.mutateCalls.filter(row => row.ns === 'llm-pi-ai')
  function restart(host: Awaited<ReturnType<typeof setup>>) {
    const { home, state } = host
    const fresh = makeHost({ home, declared: Object.keys(state.providers), providers: state.providers,
      bindings: state.bindings, credentials: Object.fromEntries(state.credentials) })
    fresh.state.sync = structuredClone(state.sync)
    return { ...fresh, home }
  }
  async function authorizedHost(mode: 'maintain' | 'follow' = 'maintain', routes = ['r'], members = ['r']) {
    const host = await setup(['a'], routes)
    const { ctx } = host
    const groupId = await group(ctx, members)
    await grant(ctx, groupId)
    await policy(ctx, groupId, { mode, additions: 'add' })
    await enable(ctx)
    let authenticated = 0
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (new Headers(init?.headers).has('authorization')) {
        authenticated++
        if (url !== GO_MODELS_URL) throw new Error('unexpected authentication target')
        return Response.json({ data: (authenticated > 2 ? ['a', 'b'] : ['a']).map(accountRow) })
      }
      return Response.json(doc(['a'], { tool_call: true, limit: { context: 1234 } }))
    })
    vi.stubGlobal('fetch', fetch)
    const old = await check(ctx)
    expect(old.planId).toBeDefined()
    expect(authenticated).toBe(1)
    const generation = settingsView(ctx).config.groups[0]!.generation
    return { host, fetch, authenticated: () => authenticated, old, generation, groupId }
  }

  it.each([
    ['immediate', 'maintain'], ['list', 'maintain'], ['restart', 'maintain'],
    ['immediate', 'follow'], ['list', 'follow'], ['restart', 'follow'],
  ] as const)('rebinds publicly after %s under %s and requires fresh consent', async (path, mode) => {
    const { host, old, fetch, authenticated, generation } = await authorizedHost(mode)
    const original = structuredClone(host.state.providers)
    await bindingUnbind(host.ctx, { route: 'r' })
    expect.soft((await readState(host.ctx)).verifiers).not.toHaveProperty(generation)
    expect.soft(settingsView(host.ctx).config.groups.map(g => g.generation)).not.toContain(generation)
    if (path === 'list') await groupsList(host.ctx)
    const rebound = path === 'restart' ? restart(host) : host
    const { ctx, state } = rebound
    const result = await bindingBind(ctx, options)
    expect.soft(result.diff.catalog).toMatchObject({ access: 'binding', complete: true })
    await expect(bindingApply(ctx, selection(old))).rejects.toThrow()
    await tick(ctx)
    expect.soft(authenticated()).toBe(1)
    expect.soft(fetch).toHaveBeenCalledTimes(2)
    expect.soft(writes(rebound)).toHaveLength(0)
    expect.soft(state.providers).toEqual(original)
    expect(state.credentials.get('r_API_KEY')).toBe('sensitive')
    const manual = await check(ctx)
    expect(manual.catalog).toMatchObject({ access: 'binding', complete: true })
    expect(manual.updates[0]?.fields).toContainEqual(expect.objectContaining({ field: 'contextWindow', new: 1234 }))
    expect(authenticated()).toBe(1)
    const membership = (await groupsList(ctx)).groups.find(g => g.members.some(m => m.routeId === 'r'))!
    expect(membership).toMatchObject({ policy: { mode: 'manual' }, access: 'binding' })
    const id = membership.confirmed ? membership.groupId : await group(ctx)
    await grant(ctx, id)
    await tick(ctx)
    expect(authenticated()).toBe(1)
    await policy(ctx, id, { mode, additions: 'add' })
    await tick(ctx)
    expect(authenticated()).toBe(2)
    expect(writes(rebound)).toHaveLength(1)
    expect(state.providers.r!.models).toMatchObject([{ id: 'a', contextWindow: 64000, maxTokens: 16000 }])
  })

  it('revokes the shared generation while keeping unrelated groups active', async () => {
    const { host, generation, groupId, authenticated } = await authorizedHost('maintain', ['r', 's', 'other'], ['r', 's'])
    const { ctx, state } = host
    const view = await editGroups(ctx, { method: 'groups.save', args: {
      ...version(ctx), name: 'Independent', routes: ['other'], confirm: true,
    } })
    const independent = view.groups.find(g => g.name === 'Independent')!.groupId
    await grant(ctx, independent)
    await policy(ctx, independent, { mode: 'maintain' })
    const before = settingsView(ctx).config.groups.find(g => g.groupId === independent)
    const disk = await readState(ctx)
    disk.timers[generation] = { failures: 0, next: 0 }
    await saveState(ctx, disk)
    await bindingUnbind(ctx, { route: 'r' })
    await bindingBind(ctx, options)
    await tick(ctx)
    const groups = settingsView(ctx).config.groups
    expect(groups.find(g => g.groupId === independent)).toEqual(before)
    expect(groups.find(g => g.groupId === groupId)).toMatchObject({
      members: [{ routeId: 's' }], access: 'binding', policy: { mode: 'manual' },
    })
    expect((await readState(ctx)).timers).not.toHaveProperty(generation)
    expect((await readState(ctx)).verifiers).not.toHaveProperty(generation)
    expect(authenticated()).toBe(2)
    expect(writes(host)).toHaveLength(1)
    expect(state.providers.other!.models).toMatchObject([{ contextWindow: 64000 }])
    expect(state.providers.s!.models).toEqual([{ id: 'a', name: 'a' }])
    expect((await check(ctx, 's')).catalog).toMatchObject({ access: 'binding', complete: true })
  })

  it.each(['before', 'unset-only', 'after'] as const)('fails closed across interrupted settings writes (%s)', async point => {
    const { host, old, authenticated } = await authorizedHost()
    const settings = host.ctx.get('settings')!
    const mutate = settings.mutate
    vi.spyOn(settings, 'mutate').mockImplementationOnce(async (ns, ops, revision) => {
      if (point !== 'before') await mutate(ns, point === 'after' ? ops : ops.filter(op => op.op === 'unset'), revision)
      throw new Error('interrupted')
    })
    await expect(bindingUnbind(host.ctx, { route: 'r' })).rejects.toThrow()
    await expect(bindingApply(host.ctx, selection(old))).rejects.toThrow()
    const resumed = restart(host)
    await tick(resumed.ctx)
    expect(authenticated()).toBe(1)
    if (resumed.state.bindings.r) await bindingUnbind(resumed.ctx, { route: 'r' })
    expect((await bindingBind(resumed.ctx, options)).diff.catalog).toMatchObject({ access: 'binding', complete: true })
    await tick(resumed.ctx)
    expect(authenticated()).toBe(1)
    expect(writes(resumed)).toHaveLength(0)
  })

  it('preserves independent scheduling if the process exits between revocation and settings', async () => {
    const { host, authenticated } = await authorizedHost('maintain', ['r', 'other'])
    const { ctx } = host
    const result = await editGroups(ctx, { method: 'groups.save', args: {
      ...version(ctx), name: 'Independent', routes: ['other'], confirm: true,
    } })
    const id = result.groups.find(g => g.name === 'Independent')!.groupId
    await grant(ctx, id)
    await policy(ctx, id, { mode: 'maintain' })
    const resumed = restart(host)
    const settings = ctx.get('settings')!
    const mutate = settings.mutate
    let interrupted!: string
    vi.spyOn(settings, 'mutate').mockImplementationOnce(async (...args) => {
      interrupted = await readFile(join(dataDir(ctx), 'state.json'), 'utf8')
      await mutate(...args)
    })
    await bindingUnbind(ctx, { route: 'r' })
    // Restart with the exact on-disk revocation and pre-edit settings.
    await writeFile(join(dataDir(ctx), 'state.json'), interrupted)
    await tick(resumed.ctx)
    expect(authenticated()).toBe(2)
    expect(resumed.state.providers.r!.models).toEqual([{ id: 'a', name: 'a' }])
    expect(resumed.state.providers.other!.models).toMatchObject([{ contextWindow: 64000 }])
    expect(writes(resumed)).toHaveLength(1)
    await bindingUnbind(resumed.ctx, { route: 'r' })
    expect((await bindingBind(resumed.ctx, options)).diff.catalog?.access).toBe('binding')
    expect(authenticated()).toBe(2)
  })

  it('clears a dangling pre-fix membership before binding the same identity', async () => {
    const { host, authenticated } = await authorizedHost()
    delete host.state.bindings.r
    const resumed = restart(host)
    const result = await bindingBind(resumed.ctx, options)
    await tick(resumed.ctx)
    expect(authenticated()).toBe(1)
    expect(result.diff.catalog).toMatchObject({ access: 'binding', complete: true })
    expect(writes(resumed)).toHaveLength(0)
  })

  it('cancels queued authorization and gives a repeated binding a different identity', async () => {
    const { host, authenticated } = await authorizedHost('maintain', ['r', 'other'])
    const { ctx } = host
    const identity = routeIdentity(ctx, 'r')
    const started = deferred<void>()
    const pending = deferred<Response>()
    vi.mocked(globalThis.fetch).mockImplementationOnce(() => { started.resolve(); return pending.promise })
    const busy = check(ctx, 'other').catch(() => undefined)
    await started.promise
    const authorize = vi.fn(async () => 'test')
    const queued = fetchCatalog(ctx, readBindings(ctx).r!, settingsView(ctx).config.groups[0],
      authorize, new AbortController().signal).then(() => 'completed', () => 'cancelled')
    await bindingUnbind(ctx, { route: 'r' })
    pending.resolve(Response.json(doc(['a'])))
    await busy
    expect(await queued).toBe('cancelled')
    expect(authorize).not.toHaveBeenCalled()
    await bindingBind(ctx, options)
    expect(routeIdentity(ctx, 'r')).not.toBe(identity)
    expect(authenticated()).toBe(1)
  })

  it('aborts a shared in-flight account request on direct unbind', async () => {
    const { host } = await authorizedHost()
    const { ctx } = host
    const started = deferred<AbortSignal>()
    const pending = deferred<Response>()
    vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => {
      started.resolve(init!.signal!)
      return pending.promise
    }))
    const running = tick(ctx)
    const signal = await started.promise
    const manual = check(ctx).catch(() => undefined)
    await bindingUnbind(ctx, { route: 'r' })
    expect.soft(signal.aborted).toBe(true)
    pending.resolve(Response.json({ data: [accountRow('a')] }))
    await running
    await manual
    expect(writes(host)).toHaveLength(0)
    expect(await catalogList(ctx, { route: 'r' })).toBeNull()
  })
})

describe('M4-R8 presence and eligibility', () => {
  const gateway = 'https://openrouter.ai/api/v1'
  const ids = ['a', 'b', 'c', 'd', 'e']
  type Source = 'openrouter' | 'models-dev' | 'go-public' | 'go-account'
  const rows = (kind: Source, list = ids) => list.map(id => {
    if (kind === 'openrouter') return { id, name: id, supported_parameters: ['tools'], context_length: 32000,
      top_provider: { max_completion_tokens: 4000 }, architecture: { input_modalities: ['text'] } }
    if (kind === 'models-dev') return { id, name: id, ...requiredFields, tool_call: true }
    return { id, name: id, ...requiredFields, api: { 'chat-completions': { base_url: baseURL } },
      capabilities: { tools: { supported: true } } }
  })
  function respond(kind: Source, data: { id: string; [key: string]: unknown }[], extra = {}) {
    return serve(kind === 'models-dev' ? { [template]: { ...doc([])[template],
      models: Object.fromEntries(data.map(m => [m.id, m])) }, ...extra } : { data, ...extra })
  }
  async function baseline(kind: Source) {
    const host = await setup(['a', 'b'])
    const { ctx, state } = host
    if (kind === 'openrouter') {
      state.providers.r!.baseURL = gateway
      Object.assign(state.bindings.r!, { source: { kind }, template: kind, baseURL: gateway })
      templates.push({ id: 't', api, baseUrl: gateway, provider: kind })
    }
    const groupId = await group(ctx)
    if (kind === 'go-account' || kind === 'go-public') {
      await editGroups(ctx, { method: 'groups.authorize', args: { ...version(ctx), groupId, access: kind, confirm: true } })
    }
    await policy(ctx, groupId, { mode: 'follow', additions: 'add' })
    respond(kind, rows(kind))
    expect((await check(ctx)).catalog?.complete).toBe(true)
    return host
  }

  it.each([
    ['openrouter', false], ['openrouter', undefined], ['models-dev', false], ['models-dev', undefined],
    ['go-account', false], ['go-account', undefined], ['go-public', false], ['go-public', undefined],
  ] as const)('keeps present %s models read-only when tool support is %s', async (kind, tools) => {
    const { ctx, state } = await baseline(kind)
    const body = rows(kind, [...ids, 'new'])
    const fields = kind === 'openrouter' ? { supported_parameters: tools === false ? ['top_p'] : undefined }
      : kind === 'models-dev' ? { tool_call: tools } : { capabilities: { tools: { supported: tools } } }
    for (const index of [0, 5]) Object.assign(body[index]!, fields)
    respond(kind, body)
    const diff = await check(ctx)
    expect.soft(diff.removed).toEqual([])
    expect.soft([...diff.updates, ...diff.conflicts, ...diff.added, ...diff.candidates].map(r => r.id)).toEqual(['b'])
    await expect.soft(bindingApply(ctx, selection(diff, [{ id: 'a', mode: 'remove' }]))).rejects.toThrow()
    const local = await catalogList(ctx, { route: 'r' })
    expect.soft(local?.models).toHaveLength(6)
    expect.soft(local?.models.find(m => m.modelId === 'a')).toMatchObject({
      configured: true, eligibility: tools === false ? 'tools-unsupported' : 'tools-unknown',
    })
    expect.soft(local?.models.find(m => m.modelId === 'new')?.pending).toBe(false)
    expect.soft((await readState(ctx)).routes.r?.size).toBe(6)
    await enable(ctx)
    await tick(ctx)
    expect.soft(state.providers.r!.models).toMatchObject([{ id: 'a' }, { id: 'b', contextWindow: kind === 'openrouter' ? 32000 : 200 }])
    expect.soft((state.providers.r!.models as { id: string }[])[0]).toEqual({ id: 'a', name: 'a' })
    expect.soft(state.mutateCalls.filter(c => c.ns === 'llm-pi-ai')).toHaveLength(1)
    respond(kind, rows(kind, [...ids, 'new']))
    expect((await check(ctx)).added).toEqual([])
  })

  it.each(['openrouter', 'models-dev', 'go-public', 'go-account'] as const)('still permits confirmed removal for a genuinely absent ID in %s', async kind => {
    const { ctx, state } = await baseline(kind)
    respond(kind, rows(kind, ids.slice(1)))
    const diff = await check(ctx)
    expect(diff.catalog?.complete).toBe(true)
    expect(diff.removed).toMatchObject([{ id: 'a', defaultChecked: false }])
    expect(state.providers.r!.models).toHaveLength(2)
    await bindingApply(ctx, selection(diff, [{ id: 'a', mode: 'remove' }]))
    expect(state.providers.r!.models).toEqual([{ id: 'b', name: 'b' }])
  })

  it('keeps a Go row with only template endpoint evidence out of automatic maintenance', async () => {
    const { ctx, state } = await baseline('go-account')
    templates.push({ id: 'a', api, baseUrl: baseURL, provider: template })
    const data = rows('go-account')
    Object.assign(data[0]!, { api: undefined })
    respond('go-account', data)
    await enable(ctx)
    await tick(ctx)
    expect((state.providers.r!.models as unknown[])[0]).toEqual({ id: 'a', name: 'a' })
    expect((await catalogList(ctx, { route: 'r' }))?.models[0]).toMatchObject({ eligibility: 'endpoint-unknown' })
  })

  it.each(['responses', 'messages'])('skips unrelated %s endpoints but rejects a configured switch', async endpoint => {
    const { ctx } = await baseline('openrouter')
    const detached = { ...rows('openrouter', ['other'])[0]!, endpoints: ['/api/v1/' + endpoint] }
    respond('openrouter', [...rows('openrouter'), detached])
    const valid = await check(ctx)
    expect(valid.catalog?.complete).toBe(true)
    expect(valid.planId).toBeDefined()
    expect(valid.removed).toEqual([])
    expect((await readState(ctx)).routes.r?.seen).not.toHaveProperty('other')
    const body = rows('openrouter', [...ids, 'unseen'])
    Object.assign(body[0]!, { endpoints: detached.endpoints })
    respond('openrouter', body)
    const invalid = await check(ctx)
    expect(invalid.catalog).toMatchObject({ complete: false, issues: [{ modelId: 'a' }] })
    expect(invalid.planId).toBeUndefined()
    expect(invalid.removed).toEqual([])
    expect((await readState(ctx)).routes.r?.seen).not.toHaveProperty('unseen')
  })

  it('guards non-chat metadata, unknown protocols, pagination and shrink independently of tool filtering', async () => {
    const { ctx } = await baseline('openrouter')
    const body = rows('openrouter')
    Object.assign(body[0]!, { architecture: { output_modalities: ['image'] } })
    respond('openrouter', body)
    const nonChat = await check(ctx)
    expect(nonChat.removed).toEqual([])
    expect((await catalogList(ctx, { route: 'r' }))?.models.find(m => m.modelId === 'a')).toMatchObject({ eligibility: 'non-chat' })
    for (const send of [
      () => respond('openrouter', [...rows('openrouter'), { id: 'unknown', endpoints: ['/unknown'], supported_parameters: ['tools'] }]),
      () => respond('openrouter', rows('openrouter', ids.slice(1)), { has_more: true }),
      () => respond('openrouter', rows('openrouter', ids.slice(2))),
    ]) {
      send()
      const failed = await check(ctx)
      expect(failed.planId).toBeUndefined()
      expect(failed.removed).toEqual([])
      expect((await readState(ctx)).routes.r?.size).toBe(5)
    }
  })
})

describe('M4-R9 Go transports', () => {
  const multi = 'minimax-m4'
  const routes = ['chat', 'responses', 'anthropic', 'gemini']
  const ids = ['deepseek-v4.1-flash', 'grok-4.7', 'minimax-m3', 'gemini-4-argon']
  const minimax = goPublic.find(m => m.id === multi)!
  async function fourRoutes(access: 'binding' | 'go-public' | 'go-account', configured = true) {
    const host = await setup([], routes)
    const { state, ctx } = host
    templates.splice(0, templates.length, ...structuredClone(goTemplates))
    Object.assign(templates.find(m => m.id === multi)!, {
      thinkingLevelMap: { high: 'foreign' }, compat: { supportsLongCacheRetention: true },
    })
    routes.forEach((route, index) => {
      const id = ids[index]!
      const t = templates.find(m => m.id === id)!
      const target = { api: t.api, baseURL: t.baseUrl }
      const models = [{ id }]
      if (configured && route === 'chat') models.push({ id: multi })
      Object.assign(state.providers[route]!, target, { models })
      Object.assign(state.bindings[route]!, target)
    })
    const groupId = await group(ctx, routes)
    if (access !== 'binding') await editGroups(ctx, { method: 'groups.authorize',
      args: { ...version(ctx), groupId, access, confirm: true } })
    return { ...host, groupId }
  }

  it.each(['go-public', 'go-account'] as const)('matches each of four routes once, independent of API order (%s)', async access => {
    const { ctx, groupId, state } = await fourRoutes(access)
    const original = structuredClone(state.providers)
    for (const data of [goPublic, goPublic.map(m => ({ ...m, api: Object.fromEntries(Object.entries(m.api).reverse()) }))]) {
      const fetch = serve({ data })
      const { results } = await bindingDiff(ctx, { groupId })
      expect(fetch).toHaveBeenCalledTimes(1)
      const [url, init] = fetch.mock.calls[0]!
      expect(url).toBe(GO_MODELS_URL)
      expect(init?.redirect).toBe('error')
      expect(new Headers(init?.headers).has('authorization')).toBe(access === 'go-account')
      expect(results).toHaveLength(4)
      for (const diff of results) {
        expect(diff.planId).toBeDefined()
        expect(diff.removed).toEqual([])
        const list = (await catalogList(ctx, { route: diff.route }))!.models
        const expected = [ids[routes.indexOf(diff.route)]]
        if (['chat', 'anthropic'].includes(diff.route)) expected.push(multi)
        expect(list.map(m => m.modelId)).toEqual(expected)
        expect(list.every(m => m.api === diff.api && m.eligibility === 'eligible')).toBe(true)
      }
      const chat = results.find(d => d.route === 'chat')!.updates.find(m => m.id === multi)!
      expect(chat.fields.map(f => f.field)).not.toContain('compat')
      expect(chat.fields.find(f => f.field === 'reasoningEfforts')).toMatchObject({
        provenance: 'source', new: { low: 'low', max: 'max' },
      })
      expect(JSON.stringify(chat)).not.toContain('foreign')
    }
    expect(state.providers).toEqual(original)
  })

  it('isolates models.dev template disagreement without guessing, fetching Go or losing other plans', async () => {
    const { ctx, groupId, state } = await fourRoutes('binding')
    const body = { ...doc([]) }
    Object.assign(body[template].models, Object.fromEntries(goDev.map(m => [m.id, m])))
    const fetch = serve(body)
    await policy(ctx, groupId, { mode: 'maintain' })
    const { results } = await bindingDiff(ctx, { groupId })
    for (const diff of results) {
      expect(diff.planId).toBeDefined()
      expect(diff.updates.map(m => m.id)).toEqual([ids[routes.indexOf(diff.route)]])
      expect(diff.removed).toEqual([])
      if (['chat', 'anthropic'].includes(diff.route)) {
        expect(diff.catalog?.issues).toMatchObject([{ modelId: multi, reason: 'protocol-unverified' }])
        const local = await catalogList(ctx, { route: diff.route })
        expect(local?.models.find(m => m.modelId === multi)?.eligibility).toBe('protocol-unverified')
      }
    }
    const discover = await bindingDiff(ctx, { groupId, discover: true })
    expect(discover.results.flatMap(d => d.candidates)).toEqual([])
    await enable(ctx)
    await tick(ctx)
    expect(fetch.mock.calls.every(([url]) => url === 'https://models.dev/api.json')).toBe(true)
    expect(state.providers.chat!.models).toEqual([expect.objectContaining({ contextWindow: 1000000 }), { id: multi }])
  })

  it('uses only Messages capabilities and no Chat template fields in the reverse direction', async () => {
    const { ctx, state } = await fourRoutes('go-public', false)
    Object.assign(templates.find(m => m.id === multi)!, { api, baseUrl: baseURL })
    const chat = { ...minimax.api['chat-completions'], capabilities: { tools: { supported: false } } }
    const messages = { ...minimax.api.messages, capabilities: { reasoning: { effort: ['low'] } } }
    const extra = { ...minimax, id: 'interactions-only', api: { interactions: goPublic[3]!.api.interactions } }
    serve({ data: [...goPublic.filter(m => m.id !== multi), extra, { ...minimax, api: { messages, 'chat-completions': chat } }] })
    const { results } = await bindingDiff(ctx, { discover: true })
    expect(results.every(r => r.planId)).toBe(true)
    expect(results.flatMap(r => r.candidates.map(m => [r.route, m.id]))).toEqual([['anthropic', multi]])
    const plan = results.find(r => r.route === 'anthropic')!
    await bindingApply(ctx, selection(plan, [{ id: multi, mode: 'add' }]))
    const added = (state.providers.anthropic!.models as Record<string, unknown>[])[1]!
    expect(added.reasoningEfforts).toEqual({ low: 'low' })
    expect(added).not.toHaveProperty('compat')
    expect(added).not.toHaveProperty('api')
    expect(added).not.toHaveProperty('baseURL')
  })

  it('keeps a multi-route addition unchecked while applying an unambiguous new model', async () => {
    const { ctx, groupId, state } = await fourRoutes('go-account', false)
    await policy(ctx, groupId, { mode: 'follow', additions: 'add' })
    serve({ data: goPublic.filter(m => m.id !== multi) })
    expect((await bindingDiff(ctx, { groupId })).results.every(d => d.planId)).toBe(true)
    serve({ data: [...goPublic, { ...goPublic[0], id: 'new-chat' }] })
    const { results } = await bindingDiff(ctx, { groupId })
    const candidates = results.flatMap(d => d.candidates.filter(m => m.id === multi))
    expect(candidates).toHaveLength(2)
    expect(candidates.every(m => !m.defaultChecked)).toBe(true)
    await enable(ctx)
    await tick(ctx)
    expect(JSON.stringify(state.providers)).not.toContain(multi)
    expect(state.providers.chat!.models).toContainEqual(expect.objectContaining({ id: 'new-chat' }))
    expect(state.mutateCalls.filter(c => c.ns === 'llm-pi-ai')).toHaveLength(1)
  })

  it('rejects a configured switch, wrong URL, incompatible SDK, duplicate or unknown API without removal', async () => {
    const { ctx } = await fourRoutes('go-public')
    const chat = minimax.api['chat-completions']!
    for (const api of [
      { messages: minimax.api.messages },
      { ...minimax.api, 'chat-completions': { ...chat, base_url: 'https://invalid.test/v1' } },
      { ...minimax.api, 'chat-completions': { ...chat, sdk: { aisdk: '@ai-sdk/anthropic' } } },
      { unknown: chat },
      minimax.api,
    ]) {
      serve({ data: [...goPublic.filter(m => m.id !== multi || api === minimax.api), { ...minimax, api }] })
      const result = await check(ctx, 'chat')
      expect(result.planId).toBeUndefined()
      expect(result.removed).toEqual([])
      expect(result.catalog?.issues).toContainEqual(expect.objectContaining({ modelId: multi }))
      expect((await readState(ctx)).routes.chat!.seen).toEqual({})
    }
  })

  it('discards a v3 conditional cache and preserves transports across a fresh 304', async () => {
    const { ctx } = await fourRoutes('go-public')
    const { doc } = scopeOf(readBindings(ctx).chat!, settingsView(ctx).config.groups[0])
    const dir = join(dataDir(ctx), 'cache', doc)
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, 'go.json'), JSON.stringify({ version: 3, fetchedAt: 1, etag: 'old', models: [{ id: multi }] }))
    const first = serve({ data: goPublic })
    const good = await check(ctx, 'chat')
    expect(first.mock.calls[0]![1]!.headers).not.toHaveProperty('if-none-match')
    expect(good.planId).toBeDefined()
    const next = serve(null, 304)
    const { results } = await bindingDiff(ctx, {})
    expect(next.mock.calls[0]![1]!.headers).toHaveProperty('if-none-match', '"v1"')
    expect(results.every(d => d.planId && !d.removed.length)).toBe(true)
    expect((await catalogList(ctx, { route: 'anthropic' }))?.models.map(m => m.modelId)).toContain(multi)
  })
})

describe('M4-R10 OpenRouter Batch', () => {
  const chat = 'aion-labs/aion-2.0'
  const gateway = 'https://openrouter.ai/api/v1'
  async function router() {
    const host = await setup([chat])
    host.state.providers.r!.baseURL = gateway
    // The reduced source has no display name. Avoid an unrelated hand-edit conflict.
    host.state.providers.r!.models = [{ id: chat }]
    Object.assign(host.state.bindings.r!, { template: 'openrouter', source: { kind: 'openrouter' }, baseURL: gateway })
    templates.push({ id: chat, provider: 'openrouter', api, baseUrl: gateway })
    return host
  }
  it('skips Batch-only tools and text even with a template, keeping Chat writable', async () => {
    const { ctx, state } = await router()
    templates.push({ ...templates[1]!, id: routerPublic[0]!.id })
    const groupId = await group(ctx)
    await policy(ctx, groupId, { mode: 'follow', additions: 'add' })
    serve({ data: routerPublic.filter(m => m.id === chat) })
    expect((await check(ctx)).planId).toBeDefined()
    serve({ data: routerPublic })
    const diff = await check(ctx)
    expect(diff.planId).toBeDefined()
    expect(diff.added).toEqual([])
    expect((await bindingDiff(ctx, { discover: true })).results[0]!.candidates).toEqual([])
    expect((await catalogList(ctx, { route: 'r' }))?.models.map(m => m.modelId)).toEqual([chat])
    await enable(ctx)
    await tick(ctx)
    expect(state.providers.r!.models).toMatchObject([{ id: chat, contextWindow: 131072 }])
  })
  it('protects configured IDs, duplicate Batch, unknown endpoints and incomplete total_count', async () => {
    const { ctx } = await router()
    const batch = routerPublic[0]!
    const good = routerPublic.find(m => m.id === chat)!
    for (const body of [
      { data: [{ ...batch, id: chat }] },
      { data: [good, batch, batch] },
      { data: [good, { ...batch, endpoints: [...batch.endpoints, '/unknown'] }] },
      { data: [good], total_count: 2 },
    ]) {
      serve(body)
      const diff = await check(ctx)
      expect(diff.planId).toBeUndefined()
      expect(diff.removed).toEqual([])
      expect((await readState(ctx)).routes.r!.seen).toEqual({})
    }
  })

  it('does not auto-add the same Chat and Messages gateway model to both routes', async () => {
    const { ctx, state } = await setup([chat], ['chat', 'messages'])
    for (const route of ['chat', 'messages']) {
      const target = route === 'chat' ? { api, baseURL: gateway }
        : { api: 'anthropic-messages', baseURL: 'https://openrouter.ai/api' }
      Object.assign(state.providers[route]!, target, { models: [{ id: chat }] })
      Object.assign(state.bindings[route]!, target, { template: 'openrouter', source: { kind: 'openrouter' } })
      templates.push({ id: route === 'chat' ? chat : 'other', provider: 'openrouter', api: target.api, baseUrl: target.baseURL })
    }
    const groupId = await group(ctx, ['chat', 'messages'])
    await policy(ctx, groupId, { mode: 'follow', additions: 'add' })
    const good = routerPublic.find(m => m.id === chat)!
    serve({ data: [good] })
    expect((await bindingDiff(ctx, { groupId })).results.every(d => d.planId)).toBe(true)
    serve({ data: [good, { ...good, id: 'new/both', architecture: { input_modalities: ['text'] },
      top_provider: { max_completion_tokens: 4000 } }] })
    await enable(ctx)
    await tick(ctx)
    for (const route of ['chat', 'messages']) {
      expect(state.providers[route]!.models).toMatchObject([{ id: chat, contextWindow: 131072 }])
      const diff = await check(ctx, route)
      expect(diff.candidates).toMatchObject([{ id: 'new/both', defaultChecked: false }])
    }
  })
})

describe('M4-R11 registered tools', () => {
  it('keeps successful plans, model diagnostics and apply output lossless after a sibling failure', async () => {
    const { ctx, state } = await setup(['a'], ['bad', 'ok'])
    state.bindings.bad!.source = { kind: 'models-dev', provider: 'broken' }
    const tools = new Map<string, ToolDefinition>()
    const scoped = { ...ctx, get: () => ({ register(t: ToolDefinition) { tools.set(t.name, t); return () => {} } }),
      on: () => () => {} } as unknown as HostContext
    registerAgentTools(scoped, ctx)
    const run = async (name: string, args = {}) => {
      const tool = tools.get(name)!
      const result = await tool.execute(args, {})
      expectLossless(result)
      expectLossless(tool.output.render(args, result))
      return result
    }
    const valid = doc(['a'], requiredFields)
    serve({ ...valid, broken: { ...valid[template], models: { one: { id: 'dup' }, two: { id: 'dup', name: 'sensitive' } } } })
    await run(STATUS_TOOL)
    const result = await run(CHECK_TOOL) as { results: BindingDiff[] }
    expect(result.results).toHaveLength(2)
    const [bad, ok] = result.results
    expect(bad).not.toHaveProperty('planId')
    expect(bad).toMatchObject({ error: 'source-conflict', issues: [{ modelId: 'dup', reason: 'source-conflict', detail: 'duplicate-id' }] })
    expect(JSON.stringify(result)).not.toContain('sensitive')
    expect(ok?.planId).toBeDefined()
    await expect(run(APPLY_TOOL, selection(bad!))).rejects.toThrow(/diff is no longer available/i)
    expect(await run(APPLY_TOOL, selection(ok!))).toMatchObject({ changed: 1 })
    serve({}, 403)
    const failed = await run(CHECK_TOOL, { route: 'ok' })
    expect(failed).toMatchObject({ results: [{ error: 'HTTP 403' }] })
    await run(STATUS_TOOL)
  })
})

describe('M4-R12 group addition targets', () => {
  const fresh = 'demo/review-fresh'
  const limits = { limit: { context: 64000, output: 16000 }, modalities: { input: ['text'] } }
  const follow = { mode: 'follow', additions: 'add' } as const
  const gateway = 'https://openrouter.ai/api/v1'
  const chat = '/api/v1/chat/completions'
  const messages = '/api/v1/messages'

  function routerModel(id: string, endpoints?: string[]) {
    return { id, name: id, endpoints, supported_parameters: ['tools'],
      ...id.endsWith('-old') ? {} : { context_length: 64000, top_provider: { max_completion_tokens: 16000 },
        architecture: { input_modalities: ['text'], output_modalities: ['text'] } } }
  }

  function expectChoice(diff: BindingDiff) {
    expect(diff.planId).toBeDefined()
    expect(diff.added.some(m => m.id === fresh)).toBe(false)
    expect(diff.candidates.find(m => m.id === fresh)).toMatchObject({
      kind: 'candidate', defaultChecked: false, requiresRouteChoice: true,
    })
    expect(defaultApplySelection(diff).some(m => m.id === fresh)).toBe(false)
  }

  async function twoChats(kind: 'models-dev' | 'legacy' | 'openrouter' | 'go-public', autoIncludeNew = true) {
    const routes = ['chat-a', 'chat-b']
    const host = await setup([], routes)
    const { ctx, state } = host
    const old = routes.map(r => r + '-old')
    for (const route of routes) {
      const id = route + '-old'
      state.providers[route]!.models = [{ id, name: id }]
      state.bindings[route]!.autoIncludeNew = autoIncludeNew
      if (kind === 'legacy' || kind === 'openrouter') {
        state.providers[route]!.baseURL = gateway
        Object.assign(state.bindings[route]!, { template: 'openrouter', source: { kind: 'openrouter' }, baseURL: gateway })
      }
    }
    templates.push({ id: 'router-template', provider: 'openrouter', api, baseUrl: gateway })
    const groupId = await group(ctx, routes)
    if (kind === 'go-public') await editGroups(ctx, { method: 'groups.authorize',
      args: { ...version(ctx), groupId, access: kind, confirm: true } })
    await policy(ctx, groupId, follow)
    function respond(ids: string[]) {
      if (kind === 'go-public') return serve({ data: ids.map(id => ({
        id, name: id, tool_call: true, api: { 'chat-completions': { base_url: baseURL } }, ...id === fresh ? limits : {},
      })) })
      if (kind !== 'models-dev') return serve({ data: ids.map(id => routerModel(id, kind === 'legacy' ? undefined : [chat])) })
      const body = doc(ids)
      if (ids.includes(fresh)) Object.assign(body[template].models[fresh]!, limits)
      return serve(body)
    }
    respond(old)
    const baseline = await bindingDiff(ctx, { groupId })
    expect(baseline.results).toHaveLength(2)
    expect(baseline.results.every(d => d.planId && !d.added.length && !d.candidates.length)).toBe(true)
    respond([...old, fresh])
    return { ...host, groupId }
  }

  it.each([
    ['models-dev', false], ['models-dev', true], ['legacy', false], ['legacy', true],
    ['go-public', true], ['openrouter', true],
  ] as const)('keeps both Chat routes pending with %s and autoIncludeNew=%s', async (kind, preference) => {
    const { ctx, state, groupId } = await twoChats(kind, preference)
    const before = structuredClone(state.providers)
    const single = await check(ctx, 'chat-a')
    await enable(ctx)
    await tick(ctx)
    expect(state.providers).toEqual(before)
    expect(await history(ctx)).toEqual([])
    expect(Object.values((await readState(ctx)).timers)).toMatchObject([{ failures: 0 }])
    expectChoice(single)
    const { results } = await bindingDiff(ctx, { groupId })
    expect(results).toHaveLength(2)
    for (const diff of results) expectChoice(diff)
  })

  async function mixed(reverse = false) {
    const routes = reverse ? ['messages', 'chat'] : ['chat', 'messages']
    const host = await setup([], routes)
    const { ctx, state } = host
    for (const route of routes) {
      const target = route === 'chat' ? { api, baseURL: gateway }
        : { api: 'anthropic-messages', baseURL: 'https://openrouter.ai/api' }
      const id = route + '-old'
      Object.assign(state.providers[route]!, target, { models: [{ id, name: id }] })
      Object.assign(state.bindings[route]!, target, { template: 'openrouter', source: route === 'chat'
        ? { kind: 'models-dev', provider: 'openrouter' } : { kind: 'openrouter' } })
      templates.push({ id, provider: 'openrouter', api: target.api, baseUrl: target.baseURL })
    }
    const groupId = await group(ctx, routes)
    await policy(ctx, groupId, follow)
    function respond(dev: string[], official: string[], endpoints = [messages], status = 200) {
      const body = { openrouter: { id: 'openrouter', api: gateway, npm: '@openrouter/ai-sdk-provider',
        models: { 'chat-old': { id: 'chat-old', name: 'chat-old', tool_call: true },
          ...Object.fromEntries(dev.map(id => [id, { id, name: id, tool_call: true, ...limits }])) } } }
      const data = [routerModel('messages-old', [messages]), ...official.map(id => routerModel(id, endpoints))]
      const fetch = vi.fn(async (url: string) => url === 'https://models.dev/api.json'
        ? Response.json(body) : Response.json({ data }, { status }))
      vi.stubGlobal('fetch', fetch)
      return fetch
    }
    respond([], [])
    const baseline = await bindingDiff(ctx, { groupId })
    expect(baseline.results.every(d => d.planId && d.catalog?.complete)).toBe(true)
    return { ...host, groupId, respond }
  }

  it.each(['messages', 'both'])('protects both sides of mixed sources when the official endpoint is %s', async kind => {
    const { ctx, state, respond } = await mixed(kind === 'both')
    const before = structuredClone(state.providers)
    const fetch = respond([fresh], [fresh], kind === 'both' ? [chat, messages] : [messages])
    const single = await check(ctx, 'chat')
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(['https://models.dev/api.json'])
    expect((await readState(ctx)).routes.messages?.seen[fresh]).toBeUndefined()
    const all = await bindingDiff(ctx, {}, 'tool')
    await enable(ctx)
    await tick(ctx)
    expect(state.providers).toEqual(before)
    expect(await history(ctx)).toEqual([])
    expectChoice(single)
    expect(all.results).toHaveLength(2)
    for (const diff of all.results) {
      expectChoice(diff)
      expectChoice(toolPlan(ctx, diff.route, diff.planId)!.diff)
    }
    expectChoice((await bindingDiff(ctx, { route: 'chat', modelId: fresh })).results[0]!)
  })

  it('keeps an explicit second transport protected even before the other source lists the ID', async () => {
    const { ctx, state, respond, groupId } = await mixed()
    const before = structuredClone(state.providers)
    respond([], [fresh], [chat, messages])
    const { results } = await bindingDiff(ctx, { groupId })
    await enable(ctx)
    await tick(ctx)
    expect(state.providers).toEqual(before)
    expect(await history(ctx)).toEqual([])
    expectChoice(results.find(d => d.route === 'messages')!)
  })

  it('keeps unique additions in the same batch and protects a shared ID before automatic filtering', async () => {
    const { ctx, state, respond, groupId } = await mixed()
    await editGroups(ctx, { method: 'groups.ignore', args: { ...version(ctx), groupId,
      rule: { kind: 'model', value: fresh, routeId: 'messages' } } })
    respond([fresh, 'chat-only'], [fresh, 'messages-only'])
    const { results } = await bindingDiff(ctx, { groupId })
    await enable(ctx)
    await tick(ctx)
    for (const diff of results) {
      const route = diff.route
      expect(state.providers[route]!.models).toMatchObject([{ id: route + '-old' }, { id: route + '-only' }])
      expect(diff.added.map(m => m.id)).toEqual([route + '-only'])
    }
    expectChoice(results.find(d => d.route === 'chat')!)
    expect(await history(ctx)).toMatchObject([{ origin: 'background', items: [
      { routeId: 'chat', modelId: 'chat-only', field: 'add', status: 'applied' },
      { routeId: 'messages', modelId: 'messages-only', field: 'add', status: 'applied' },
    ] }])
  })

  it('does not infer uniqueness from an unavailable sibling or its old catalog', async () => {
    const { ctx, state, respond, groupId } = await mixed()
    const before = structuredClone(state.providers)
    respond([fresh], [], [messages], 503)
    const { results } = await bindingDiff(ctx, { groupId })
    expect(results[1]?.planId).toBeUndefined()
    await enable(ctx)
    await tick(ctx)
    expect(state.providers).toEqual(before)
    expect(await history(ctx)).toEqual([])
    expectChoice(results[0]!)
  })

  it('allows an explicit route, then maintains it without adding the same ID on its sibling', async () => {
    const { ctx, state, groupId } = await twoChats('models-dev')
    const diff = await check(ctx, 'chat-b')
    await bindingApply(ctx, selection(diff, [{ id: fresh, mode: 'add' }]))
    const next = doc(['chat-a-old', 'chat-b-old', fresh])
    Object.assign(next[template].models[fresh]!, limits, { limit: { context: 128000, output: 16000 } })
    serve(next)
    await enable(ctx)
    await tick(ctx)
    expect(state.providers['chat-a']!.models).toEqual([{ id: 'chat-a-old', name: 'chat-a-old' }])
    expect(state.providers['chat-b']!.models).toMatchObject([{ id: 'chat-b-old' }, { id: fresh, contextWindow: 128000 }])
    expect(await history(ctx)).toMatchObject([
      { origin: 'background', items: [{ routeId: 'chat-b', modelId: fresh, field: 'contextWindow', status: 'applied' }] },
      { origin: 'ui', items: [{ routeId: 'chat-b', modelId: fresh, field: 'add', status: 'applied' }] },
    ])
    expectChoice((await bindingDiff(ctx, { groupId })).results[0]!)
  })

  it('rejects an ambiguous background add even if the caller edits the returned diff', async () => {
    const { ctx, state, groupId } = await twoChats('models-dev')
    const before = structuredClone(state.providers)
    await enable(ctx)
    const diff = (await bindingDiff(ctx, { groupId }, 'background')).results[0]!
    const row = [...diff.added, ...diff.candidates].find(m => m.id === fresh)!
    row.requiresRouteChoice = false
    const plans = [selection(diff, [{ id: fresh, mode: 'add' }])]
    await expect(applyPlans(ctx, { plans }, 'background')).rejects.toMatchObject({ code: 'models-helper/selection-invalid' })
    expect(state.providers).toEqual(before)
    expect(await history(ctx)).toEqual([])
  })

  it('rechecks an unselected sibling if a manual check finds another target before commit', async () => {
    const { ctx, state, respond, groupId } = await mixed()
    const before = structuredClone(state.providers)
    await enable(ctx)
    respond([fresh], [])
    const diff = (await bindingDiff(ctx, { groupId }, 'background')).results[0]!
    expect(diff.added.map(m => m.id)).toEqual([fresh])
    const plans = [selection(diff, [{ id: fresh, mode: 'add' }])]
    respond([fresh], [fresh])
    expectChoice(await check(ctx, 'messages'))
    await expect(applyPlans(ctx, { plans }, 'background')).rejects.toMatchObject({ code: 'models-helper/revision' })
    expect(state.providers).toEqual(before)
    expect(await history(ctx)).toEqual([])
  })

  it.each([true, false])('proves a unique target from one shared document with autoIncludeNew=%s', async preference => {
    const { ctx, state } = await setup([], ['chat', 'messages'])
    templates.splice(0, templates.length, ...structuredClone(goTemplates))
    const other = templates.find(t => t.api === 'anthropic-messages')!
    const target = { api: other.api, baseURL: other.baseUrl }
    Object.assign(state.bindings.messages!, target)
    state.bindings.chat!.autoIncludeNew = preference
    Object.assign(state.providers.messages!, target, { models: [{ id: other.id }] })
    state.providers.chat!.models = [{ id: 'chat-old', name: 'chat-old' }]
    const groupId = await group(ctx, ['chat', 'messages'])
    await policy(ctx, groupId, follow)
    const body = doc(['chat-old'])
    Object.assign(body[template].models, { [other.id]: { id: other.id, tool_call: true,
      provider: { npm: '@ai-sdk/anthropic', api: other.baseUrl } } })
    serve(body)
    expect((await bindingDiff(ctx, { groupId })).results.every(d => d.planId)).toBe(true)
    const sibling = (await readState(ctx)).routes.messages
    Object.assign(body[template].models, { [fresh]: { id: fresh, tool_call: true, ...limits } })
    const fetch = serve(body)
    const diff = await check(ctx, 'chat')
    const rows = preference ? diff.added : diff.candidates
    expect(rows).toMatchObject([{ id: fresh, defaultChecked: preference }])
    expect(rows[0]?.requiresRouteChoice).not.toBe(true)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect((await readState(ctx)).routes.messages).toEqual(sibling)
    await enable(ctx)
    await tick(ctx)
    expect(state.providers.chat!.models).toMatchObject([{ id: 'chat-old' }, { id: fresh }])
    expect(state.providers.messages!.models).toEqual([{ id: other.id }])
    expect(await history(ctx)).toMatchObject([{ origin: 'background', items: [
      { routeId: 'chat', modelId: fresh, field: 'add', status: 'applied' },
    ] }])
  })

  it('adds once per independent account, including when the check spans both groups', async () => {
    const { ctx, state } = await setup(['old'], ['a', 'b'])
    state.credentials.set('b_API_KEY', 'other-account')
    for (const route of ['a', 'b']) {
      const saved = await editGroups(ctx, { method: 'groups.save', args: {
        ...version(ctx), name: route, routes: [route], confirm: true,
      } })
      await policy(ctx, saved.groups.find(g => g.name === route && g.confirmed)!.groupId, follow)
    }
    serve(doc(['old']))
    await bindingDiff(ctx, {})
    const body = doc(['old', fresh])
    Object.assign(body[template].models[fresh]!, limits)
    serve(body)
    const { results } = await bindingDiff(ctx, {})
    expect(results.map(d => d.added.map(m => m.id))).toEqual([[fresh], [fresh]])
    await enable(ctx)
    await tick(ctx)
    for (const route of ['a', 'b']) expect(state.providers[route]!.models).toMatchObject([{ id: 'old' }, { id: fresh }])
    expect((await history(ctx)).map(batch => batch.items)).toEqual(['b', 'a'].map(routeId =>
      [{ routeId, modelId: fresh, field: 'add', status: 'applied' }]))
  })
})
