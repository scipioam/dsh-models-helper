import { randomUUID } from 'node:crypto'
import type { ApplyArgs, ApplyResult, BindingDiff, DiffArgs, DiffResult, ModelDiff, PlannedModel, Price } from '../shared/rpc.ts'
import type { BatchResult, CatalogInfo, CatalogModel, CatalogView, HistoryEntry, Policy, UpdateMethods } from '../shared/updates.ts'
import type { Binding, PriceFile, RawModel } from './domain.ts'
import type { HostContext } from './dsh.ts'
import { GO_MODELS_URL, MODELS_DEV_URL, OPENROUTER_MODELS_URL, type SourceModel } from './sources.ts'
import { cachedPublic, fetchCatalog, matchCatalog, scopeOf, type Observation } from './catalog.ts'
import { authorized, observeDetached, readOnly, routeIdentity, validatePolicy } from './groups.ts'
import { checkReviewedVersion, checkVersion, digest, emptyRoute, exclusive, groupFor, invalid, readState, safeId, saveState,
  settingsView, stale, type Group, type LocalState, type RouteState } from './state.ts'
import { readBindings, readPriceFile, readPriceOverrides, readSnapshotFile, writePriceFile } from './store.ts'
import { effectiveProfile, isDeclared, userModels } from './routes.ts'
import { commit, recover, removalSafe } from './journal.ts'
import { selectionProblem } from '../shared/selection.ts'
import { applySelection } from './apply.ts'
import { RpcError } from './rpc.ts'
import { loadTemplateCatalog, type TemplateCatalog } from './pi-ai.ts'
import { planGroup } from './merge.ts'
import { computeDiff } from './diff.ts'
import { deepEqual, iso } from './util.ts'

type Origin = Exclude<HistoryEntry['origin'], 'undo'>
interface Plan {
  origin: Origin
  observation?: string
  expires: number
  diff: BindingDiff
  rawDigest: string
  desired: PlannedModel[]
  ownership: string
  bindingDigest: string
}
const stores = new WeakMap<HostContext, Map<string, Plan>>()
function store(ctx: HostContext) {
  const plans = stores.get(ctx) ?? new Map<string, Plan>()
  stores.set(ctx, plans)
  for (const [key, plan] of plans) if (plan.expires <= Date.now()) plans.delete(key)
  return plans
}
export function clearPlans(ctx: HostContext, routes?: Set<string>) {
  if (!routes) {
    stores.delete(ctx)
    return
  }
  const plans = stores.get(ctx)
  if (!plans) return
  for (const [id, plan] of plans) if (routes.has(plan.diff.route)) plans.delete(id)
}
function draftPlan(origin: Origin, diff: BindingDiff, desired: PlannedModel[], raw: RawModel[],
  data: RouteState, binding: Binding): Plan {
  const ids = new Set([...diff.candidates, ...diff.updates, ...diff.conflicts].map(m => m.id))
  return {
    origin, observation: data.review?.observation, expires: Date.now() + 15 * 60_000,
    diff, desired: desired.filter(m => ids.has(m.id)), rawDigest: digest(raw),
    ownership: ownership(data), bindingDigest: digest(binding),
  }
}
function remember(ctx: HostContext, plan: Plan) {
  const plans = store(ctx)
  const id = plan.diff.planId = randomUUID()
  const sameOrigin = [...plans].filter(([, p]) => p.origin === plan.origin)
  if (sameOrigin.length >= 64) plans.delete(sameOrigin[0]![0])
  const { temporaryCatalog, ...diff } = plan.diff
  plans.set(id, structuredClone({ ...plan, diff }))
}
function ownership(data: RouteState) {
  return digest([data.epoch, data.identity, data.owned, data.deleted, data.sourceScope])
}
export function toolPlan(ctx: HostContext, route: string, planId?: string) {
  const plan = planId && store(ctx).get(planId)
  if (!plan || plan.origin !== 'tool' || plan.diff.route !== route) return
  return { revision: plan.diff.revision, diff: structuredClone(plan.diff) }
}

function vendor(model: CatalogModel, group?: Group) {
  // An older Go response may have a display owner but no manufacturer.
  if (group && group.access !== 'binding') return model.canonicalId?.split('/')[0]
  return model.vendor
}
function matches(model: CatalogModel, group?: Group) {
  const policy = group?.policy
  if (!policy || !['subscribe', 'follow'].includes(policy.mode) || model.eligibility !== 'eligible') return false
  return (!policy.vendor || vendor(model, group) === policy.vendor) &&
    (!policy.family || policy.family === model.family) &&
    (!policy.capability || (policy.capability === 'image' ? model.input?.includes('image') === true : model.reasoning === true))
}
function ignored(group: Group | undefined, route: string, id: string, change: string, model?: CatalogModel) {
  return group?.ignores.some(rule => {
    if (rule.routeId !== route) return false
    if (rule.kind === 'model') return rule.value === id
    if (rule.kind === 'change') return rule.value === change
    if (rule.kind === 'family') return rule.value === model?.family
    return model && rule.value === vendor(model, group)
  })
}
function pendingAddition(group: Group | undefined, model: CatalogModel, pending: Set<string>) {
  return pending.has(model.modelId) && !model.configured && !model.deleted && matches(model, group) &&
    !ignored(group, model.routeId, model.modelId, digest([model.modelId, 'add']), model)
}
function markRules(group: Group | undefined, model: CatalogModel) {
  model.subscriptionVendor = vendor(model, group)
  model.ignored = !!group?.ignores.length && !!ignored(group, model.routeId, model.modelId,
    model.configured ? '' : digest([model.modelId, 'add']), model)
}
function updatePresence(data: RouteState, current: RawModel[]) {
  const configured = new Set(current.map(m => m.id))
  data.deleted = [...new Set([...data.deleted, ...data.configured.filter(id => !configured.has(id))])]
  data.configured = [...configured]
  data.pending = data.pending.filter(id => !configured.has(id) && !data.deleted.includes(id))
}

function projectCatalog(binding: Binding, group: Group | undefined, data: RouteState, info: CatalogInfo,
  byId: Map<string, SourceModel>, desired: PlannedModel[]): CatalogView {
  const configured = new Set(data.configured)
  const deleted = new Set(data.deleted)
  return {
    ...info, models: desired.map(m => {
      const src = byId.get(m.id)!
      const vendor = src.vendor ?? (group && group.access !== 'binding' ? src.owner
        : m.id.includes('/') ? m.id.split('/')[0]
        : ['opencode-go', 'openrouter'].includes(binding.template) ? undefined : binding.template)
      return {
        routeId: binding.route, modelId: m.id, name: m.fields.name, vendor, canonicalId: src.canonicalId,
        family: src.family, version: src.version, releaseDate: src.releaseDate, api: src.api, input: src.input,
        eligibility: src.protocolUnverified ? 'protocol-unverified' : src.nonChat ? 'non-chat' : src.tools === false ? 'tools-unsupported'
          : src.tools !== true ? 'tools-unknown' : src.explicitEndpoint === false ? 'endpoint-unknown' : 'eligible',
        tools: src.tools, reasoning: src.reasoning?.supported, reasoningEfforts: src.reasoning?.efforts,
        provenance: m.provenance, unit: 'USD/1M', quote: src.cost,
        quoteStatus: !src.cost ? (src.unconfirmedPrice ? 'unknown' : 'missing')
          : [src.cost, ...src.cost.tiers ?? []].every(p => !p.input && !p.output && !p.cacheRead && !p.cacheWrite) ? 'free' : 'quoted',
        configured: configured.has(m.id), deleted: deleted.has(m.id), pending: false,
      }
    }),
  }
}

function compute(bindings: Record<string, Binding>, group: Group | undefined, data: RouteState, diff: BindingDiff,
  source: SourceModel[], desired: PlannedModel[], current: RawModel[], args: DiffArgs) {
  const binding = bindings[diff.route]!
  const byId = new Map(source.map(m => [m.id, m]))
  const pending = new Set(data.pending)
  const catalog = projectCatalog(binding, group, data, diff.catalog!, byId, desired)
  for (const model of catalog.models) {
    const id = model.modelId
    if (!args.modelId && !Object.hasOwn(data.seen, id)) {
      if (data.size && !model.configured && !model.deleted && matches(model, group)) pending.add(id)
      data.seen[id] = diff.fetchedAt
    }
    model.firstSeen = data.seen[id]
    model.pending = pendingAddition(group, model, pending)
    markRules(group, model)
  }
  if (!args.modelId) {
    data.size = source.length
    data.pending = [...pending]
  }
  populateDiff(bindings, group, data, diff, catalog, desired, current, args, byId)
  return catalog
}

// Share all field, lock and ignore rules between live plans and the local
// inbox. Reading the inbox must not consume a sighting or authorize a write.
function populateDiff(bindings: Record<string, Binding>, group: Group | undefined, data: RouteState, diff: BindingDiff,
  catalog: CatalogView, desired: PlannedModel[], current: RawModel[], args: DiffArgs, source?: Map<string, SourceModel>) {
  const binding = bindings[diff.route]!
  const fields = group?.policy.fields
  const models = new Map(catalog.models.map(m => [m.modelId, m]))
  const otherApis = new Set(group?.members.filter(m => m.routeId !== diff.route).map(m => bindings[m.routeId]?.api))
  const selected = (id: string) => !args.modelId || args.modelId === id
  const rows = computeDiff({ current: current.filter(m => selected(m.id)),
    presentIds: new Set(models.keys()),
    desired: desired.filter(m => selected(m.id) && models.get(m.id)?.eligibility === 'eligible'),
    snapshot: { at: '', models: args.discover ? {} : data.owned },
    locks: binding.locks, autoIncludeNew: false })
  for (const row of rows.candidates) {
    const model = models.get(row.id)!
    if ((!args.discover && !model.pending) || binding.locks.some(lock => lock.startsWith(row.id + '/'))) continue
    const src = source?.get(row.id)
    row.changeId = digest([row.id, 'add'])
    row.tools = model.tools
    row.explicitEndpoint = src?.explicitEndpoint
    // Explicit transport evidence still counts if a sibling's source lags.
    if (src?.goEndpoints?.some(e => otherApis.has(e.api)) ||
        (src?.endpoints?.includes('/api/v1/chat/completions') && otherApis.has('openai-completions')) ||
        (src?.endpoints?.includes('/api/v1/messages') && otherApis.has('anthropic-messages'))) {
      row.requiresRouteChoice = true
    }
    if (args.discover && model.ignored) row.ignored = true
    if (args.discover && group && !model.deleted && !model.ignored &&
        Object.values(model.provenance).every(p => p === 'source' || p === 'template')) {
      row.quickAdd = true
    }
    diff.candidates.push(row)
  }
  if (args.discover) return
  const include = (row: ModelDiff) => {
    row.tools = models.get(row.id)?.tools
    row.fields = row.fields.filter(f => (fields?.[fieldRule(f)] ?? fields?.[f.field]) !== 'ignore')
    row.changeId = digest([row.id, row.kind, row.fields])
    // Keep M4 per-change ignore fingerprints stable across this UI addition.
    for (const field of row.fields) field.baseline = data.owned[row.id]?.[field.field]
    return (row.fields.length > 0 || row.kind === 'removed') && !ignored(group, binding.route, row.id, row.changeId, models.get(row.id))
  }
  diff.updates = rows.updates.filter(include)
  diff.conflicts = rows.conflicts.filter(include)
  if (fields?.missing !== 'ignore') diff.removed = rows.removed.filter(row =>
    !binding.locks.some(lock => lock.startsWith(row.id + '/')) && include(row))
}

// A single-route check may use the very same observation to rule out a
// sibling. Never fetch another document or advance that route's baseline.
function indexSiblings(ctx: HostContext, targets: Map<string, Set<string>>, bindings: Record<string, Binding>,
  group: Group, route: string, doc: string, observation: Observation, catalog: TemplateCatalog) {
  for (const { routeId } of group.members) {
    const peer = bindings[routeId]
    if (routeId === route || !peer || scopeOf(peer, group).doc !== doc) continue
    const ids = new Set(userModels(ctx, routeId).map(m => m.id))
    try {
      const match = matchCatalog(observation, peer, catalog, group.access !== 'binding', ids)
      if (match.issues.some(issue => issue.reason !== 'protocol-unverified')) continue
      for (const model of match.source) ids.add(model.id)
      targets.set(routeId, ids)
    } catch { /* A missing template or empty match cannot establish uniqueness. */ }
  }
}

// Compare route matches before ignores, pending status and automatic field
// rules. A hidden alternative is still a target, and an unchecked source is
// not evidence of absence. Only members of this confirmed account participate.
function resolveAdditions(diff: BindingDiff, binding: Binding, group: Group | undefined,
  targets: ReadonlyMap<string, ReadonlySet<string>>) {
  const peers = group?.members.filter(m => m.routeId !== diff.route).map(m => targets.get(m.routeId)) ?? []
  const candidates = diff.candidates
  diff.candidates = []
  for (const row of candidates) {
    if (peers.some(ids => !ids || ids.has(row.id))) row.requiresRouteChoice = true
    if (row.requiresRouteChoice) delete row.quickAdd
    if (binding.autoIncludeNew && !diff.scope?.discover && !row.requiresRouteChoice) {
      diff.added.push({ ...row, kind: 'added', defaultChecked: true })
    } else diff.candidates.push(row)
  }
}

export function fieldRule(f: ModelDiff['fields'][number]) {
  return (f.field === 'contextWindow' || f.field === 'maxTokens') && typeof f.old === 'number' &&
    typeof f.new === 'number' && f.new < f.old ? 'shrink' : f.field
}

function updatePrices(ctx: HostContext, binding: Binding, policy: Policy | undefined, prices: PriceFile,
  source: SourceModel[], diff: BindingDiff, args: DiffArgs) {
  if (policy?.fields?.price === 'ignore' || diff.catalog?.access === 'go-account') return
  const overrides = readPriceOverrides(ctx)[binding.route] ?? {}
  // Keep the complete quotation snapshot independent of the review queue.
  // Browsing discovery is not consent to confirm every old candidate.
  const relevant = new Set(userModels(ctx, binding.route).map(m => m.id))
  if (!args.discover) for (const row of [...diff.added, ...diff.candidates]) relevant.add(row.id)
  const snapshot = prices.routes[binding.route]
  const old = snapshot?.models ?? {}
  const models: Record<string, Price> = args.modelId ? { ...old } : {}
  const legacyAt = args.modelId ? snapshot?.legacyAt : undefined
  for (const model of source) {
    if (args.modelId && args.modelId !== model.id) continue
    if (model.protocolUnverified) {
      const previous = old[model.id]
      if (previous) models[model.id] = previous
      continue
    }
    const price = model.cost
    if (!price) continue
    models[model.id] = price
    if (legacyAt && policy?.fields?.price !== 'confirm') delete legacyAt[model.id]
    if (!args.modelId && !relevant.has(model.id)) continue
    const previous = old[model.id]
    if ((previous || policy?.fields?.price === 'confirm') && !deepEqual(previous, price)) {
      diff.priceChanges.push({ id: model.id, old: previous, new: price, overridden: !!(overrides[model.id] ?? binding.priceOverrides[model.id]) })
    }
  }
  if (policy?.fields?.price === 'confirm') {
    diff.priceConfirmation = true
  } else {
    prices.routes[binding.route] = { fetchedAt: diff.fetchedAt, online: true, models, legacyAt }
  }
}

export async function catalogList(ctx: HostContext, args: UpdateMethods['catalog.list']['args']): Promise<CatalogView | null> {
  const { route } = args
  const view = checkReviewedVersion(ctx, args) ?? settingsView(ctx)
  const state = await readState(ctx)
  const group = groupFor(view.config, route)
  const data = state.routes[route]
  const binding = readBindings(ctx)[route]
  if (!binding || !data?.catalog || data.identity !== routeIdentity(ctx, route) ||
      data.catalog.sourceScope !== scopeOf(binding, group).sourceScope) return null
  if (group) await authorized(ctx, state, group)
  checkVersion(ctx, view)
  return localCatalog(ctx, route, data, data.catalog, group)
}

function localCatalog(ctx: HostContext, route: string, data: RouteState, catalog: CatalogView, group?: Group, display = true): CatalogView {
  const ids = new Set(userModels(ctx, route).map(m => m.id))
  const pending = new Set(data.pending)
  const deleted = new Set(data.deleted)
  return { ...catalog, writtenAt: data.writtenAt, models: catalog.models.map(m => {
    const model = { ...m, configured: ids.has(m.modelId), deleted: deleted.has(m.modelId) }
    // Ignore rules mask outstanding work without consuming the first sighting.
    model.pending = pendingAddition(group, model, pending)
    markRules(group, model)
    const mapping = display && group?.mappings.find(r => r.routeId === route && r.modelId === m.modelId)
    if (mapping) model.canonicalId = mapping.canonicalId
    return model
  }) }
}

/** An explicit public lookup beside a private Go list. No settings, price
 * snapshot, seen IDs or working account catalog are modified here. */
export async function publicCatalog(ctx: HostContext, args: UpdateMethods['catalog.public']['args'],
  signal: AbortSignal = new AbortController().signal): Promise<(CatalogView & { routeId: string })[]> {
  const { groupId } = args
  const version = checkReviewedVersion(ctx, args) ?? settingsView(ctx)
  const group = version.config.groups.find(g => g.groupId === groupId)
  if (!group || group.access !== 'go-account') invalid()
  const bindings = readBindings(ctx)
  const first = bindings[group.members[0]?.routeId ?? '']
  if (!first) invalid()
  const scope: Group = { ...group, access: 'go-public' }
  const check = async () => {
    signal.throwIfAborted()
    await authorized(ctx, await readState(ctx), group)
    checkVersion(ctx, version)
    return undefined
  }
  await check()
  const catalog = await loadTemplateCatalog(ctx).catch(() => undefined)
  if (!catalog) throw new RpcError('models-helper/template-unavailable', '模板不可用')
  const attemptedAt = iso(Date.now())
  let observation: Observation
  try {
    observation = await fetchCatalog(ctx, first, scope, check, signal)
  } catch (error) {
    signal.throwIfAborted()
    if (error instanceof RpcError) throw error
    // A shared download may have been cancelled by unbind while our own
    // request signal is still active. Never substitute a cache after revocation.
    if ((error as Error)?.name === 'AbortError') stale()
    const prior = await cachedPublic(ctx, first, scope)
    if (!prior) throw new RpcError('models-helper/source-failed', '无法读取公开目录')
    observation = { models: prior.models, fetchedAt: prior.fetchedAt, online: false,
      staleReason: String(error).match(/HTTP \d+|incomplete|source-conflict/)?.[0] ?? 'offline' }
  }
  await check()
  return scope.members.map(({ routeId }) => {
    const binding = bindings[routeId]!
    const data = emptyRoute(routeIdentity(ctx, routeId))
    data.configured = userModels(ctx, routeId).map(m => m.id)
    const info: CatalogInfo = {
      access: scope.access, sourceScope: scopeOf(binding, scope).sourceScope,
      endpoint: GO_MODELS_URL, source: binding.source, provider: binding.template, attemptedAt,
      fetchedAt: iso(observation.fetchedAt), online: observation.online, complete: false, reason: observation.staleReason,
    }
    try {
      const { source, templates, issues } = matchCatalog(observation, binding, catalog, true, new Set(data.configured))
      if (issues.length) info.issues = issues
      info.reason ??= issues.find(i => i.reason !== 'protocol-unverified')?.reason
      if (!info.reason) { info.complete = true; info.validatedAt = iso(Date.now()) }
      const desired = planGroup({ api: binding.api, sourceModels: source, templateModels: templates,
        existingCompat: effectiveProfile(ctx, routeId)?.compat ?? {} }).models.filter(m => !m.templateOnly)
      const view = projectCatalog(binding, scope, data, info, new Map(source.map(m => [m.id, m])), desired)
      for (const model of view.models) markRules(scope, model)
      return { ...view, routeId }
    } catch (error) {
      return { ...info, routeId, models: [], complete: false,
        reason: String(error).match(/empty|source-conflict|template-missing/)?.[0] ?? 'incomplete' }
    }
  })
}

// Keep only source fields needed to reproduce outstanding work against
// the current user values. Null marks an observed absence, not an unknown ID.
function reviewFields(data: RouteState, catalog: CatalogView, desired: PlannedModel[], args: DiffArgs) {
  const known = new Set([...data.configured, ...data.pending])
  const fields = new Map(desired.map(m => [m.id, m.fields]))
  const previous = data.review?.sourceScope === catalog.sourceScope ? data.review.models : {}
  data.review = {
    observation: randomUUID(), sourceScope: catalog.sourceScope, validatedAt: catalog.validatedAt!,
    models: Object.fromEntries([...known]
      .filter(id => !args.modelId || args.modelId === id || Object.hasOwn(previous, id))
      .map(id => [id, fields.get(id) ?? null])),
  }
}

/** Local, read-only inbox. Do not borrow tool/background plans, renew a
 * preview, or restore the defaults of an existing UI selection. */
export async function pendingUpdates(ctx: HostContext): Promise<DiffResult> {
  const view = settingsView(ctx)
  const state = await readState(ctx)
  const bindings = readBindings(ctx)
  const results: BindingDiff[] = []
  const allowed = new Map<Group, boolean>()
  let prices: PriceFile | undefined
  for (const [route, binding] of Object.entries(bindings)) {
    const data = state.routes[route]
    const group = groupFor(view.config, route)
    if (!data?.catalog || data.identity !== routeIdentity(ctx, route) ||
        data.catalog.sourceScope !== scopeOf(binding, group).sourceScope || readOnly(ctx, route, binding)) continue
    if (group && !allowed.has(group)) allowed.set(group, await authorized(ctx, state, group).then(() => true, () => false))
    if (group && !allowed.get(group)) continue
    const catalog = localCatalog(ctx, route, data, data.catalog, group, false)
    const { models, ...info } = catalog
    const diff: BindingDiff = {
      route, api: binding.api, baseURL: binding.baseURL, source: binding.source, template: binding.template,
      revision: view.llmRevision, policyRevision: view.revision, fetchedAt: info.fetchedAt ?? '', online: info.online,
      added: [], candidates: [], conflicts: [], removed: [], updates: [], priceChanges: [], locked: binding.locks, catalog: info,
    }
    results.push(diff)
    if (!info.complete) {
      diff.error = diff.staleReason = info.reason ?? 'incomplete'
      diff.errorCode = info.reason === 'template-missing' ? 'models-helper/template-unavailable' : 'models-helper/source-failed'
      continue
    }
    // An older bundle can refresh the catalog while leaving an unknown
    // optional review object untouched. Never combine different observations.
    const review = data.review?.sourceScope === info.sourceScope && data.review.validatedAt === info.validatedAt
      ? data.review.models : {}
    const current = userModels(ctx, route).filter(m => Object.hasOwn(review, m.id))
    const desired = models.filter(m => m.pending || (m.configured && review[m.modelId])).map(m => ({
      id: m.modelId, fields: review[m.modelId] ?? {}, provenance: m.provenance, inTemplate: false, templateOnly: false,
    }))
    populateDiff(bindings, group, data, diff, catalog, desired, current, {})
    // A local list is not fresh enough to resolve multi-route ambiguity.
    resolveAdditions(diff, binding, group, new Map())
    if (group?.policy.fields?.price === 'confirm' && info.access !== 'go-account') {
      prices ??= await readPriceFile(ctx)
      updatePrices(ctx, binding, group.policy, prices,
        models.map(m => ({ id: m.modelId, cost: m.quote, protocolUnverified: m.eligibility === 'protocol-unverified' })), diff, {})
    }
  }
  checkVersion(ctx, view)
  return { results }
}

export async function bindingDiff(ctx: HostContext, args: DiffArgs, origin: Origin = 'ui',
  signal: AbortSignal = new AbortController().signal, preflight?: Observation): Promise<DiffResult> {
  // A stale public screen must not trigger a newly authorized account query.
  const view = checkReviewedVersion(ctx, args) ?? settingsView(ctx)
  const { config } = view
  const bindings = readBindings(ctx)
  if ((args.modelId !== undefined && (!safeId(args.modelId) || !args.route)) ||
      (args.route !== undefined && (!safeId(args.route) || args.groupId !== undefined)) ||
      (args.discover !== undefined && typeof args.discover !== 'boolean')) invalid()
  if (args.route && !bindings[args.route]) throw new RpcError('models-helper/not-bound', '尚未绑定参数来源')
  const requested = config.groups.find(g => g.groupId === args.groupId)
  if (args.groupId !== undefined && !requested) invalid()
  const routes = args.route ? [args.route] : requested?.members.map(m => m.routeId) ?? Object.keys(bindings)
  const catalog = await loadTemplateCatalog(ctx).catch(() => undefined)
  const results: BindingDiff[] = []
  const drafts: Plan[] = []
  const targets = new Map<string, Set<string>>()
  const memo = new Map<string, Promise<Observation>>()
  const state = await exclusive(ctx, async () => {
    const data = await readState(ctx)
    checkVersion(ctx, view)
    await recover(ctx, data)
    await observeDetached(ctx, data, config)
    return data
  })
  for (const route of routes) {
    signal.throwIfAborted()
    const binding = bindings[route]
    if (!binding) continue
    if (!safeId(route)) invalid()
    const group = groupFor(config, route)
    const { access, sourceScope, doc } = scopeOf(binding, group)
    const info: CatalogInfo = {
      access, sourceScope, source: binding.source, provider: binding.template,
      endpoint: access !== 'binding' ? GO_MODELS_URL : binding.source.kind === 'openrouter' ? OPENROUTER_MODELS_URL : MODELS_DEV_URL,
      attemptedAt: iso(Date.now()), online: false, complete: false,
    }
    const diff: BindingDiff = {
      route, api: binding.api, baseURL: binding.baseURL, source: binding.source, template: binding.template,
      scope: { route: args.route, modelId: args.modelId, groupId: args.groupId, discover: args.discover }, revision: view.llmRevision, policyRevision: view.revision, fetchedAt: '', online: false,
      added: [], candidates: [], conflicts: [], removed: [], updates: [], priceChanges: [], locked: binding.locks, catalog: info,
    }
    results.push(diff)
    const authorize = async () => {
      signal.throwIfAborted()
      checkVersion(ctx, view)
      if (readOnly(ctx, route, binding)) stale()
      if (group) validatePolicy(group.policy)
      if (origin === 'background' && (state.authority !== digest(config) || !config.enabled || !group || group.policy.mode === 'manual')) stale()
      // Queued downloads must check the durable grant again, including
      // revocations that preceded an interrupted settings write.
      const key = group && await authorized(ctx, await readState(ctx), group)
      checkVersion(ctx, view)
      return key
    }
    let observation: Observation
    let reason: string | undefined
    try {
      await authorize()
      if (preflight && route === args.route) {
        if (group) stale()
        memo.set(doc, Promise.resolve(preflight))
      }
      if (!memo.has(doc)) memo.set(doc, fetchCatalog(ctx, binding, group, authorize, signal))
      observation = await memo.get(doc)!
      info.online = diff.online = observation.online
      info.fetchedAt = diff.fetchedAt = iso(observation.fetchedAt)
      if (!observation.online) reason = observation.staleReason?.match(/HTTP \d+/)?.[0] ?? 'offline'
    } catch (error) {
      signal.throwIfAborted()
      if (error instanceof RpcError) {
        diff.error = info.reason = 'unavailable'
        diff.errorCode = effectiveProfile(ctx, route) ? 'models-helper/unavailable' : 'models-helper/route-missing'
        continue
      }
      reason = String(error).match(/HTTP \d+|incomplete|source-conflict/)?.[0] ?? 'offline'
      observation = { models: [], online: false, fetchedAt: 0 }
    }
    await exclusive(ctx, async () => {
      const latest = await readState(ctx)
      await recover(ctx, latest)
      checkVersion(ctx, view)
      if (group) await authorized(ctx, latest, group)
      signal.throwIfAborted()
      const identity = routeIdentity(ctx, route)
      let data = latest.routes[route]
      if (!data || data.identity !== identity) {
        data = latest.routes[route] = emptyRoute(identity)
        const clone = (await readSnapshotFile(ctx)).routes[route]
        if (clone && clone.identity === identity) {
          data.owned = clone.models
          data.configured = Object.keys(clone.models)
        }
      }
      const current = userModels(ctx, route)
      if (data.sourceScope !== sourceScope) {
        Object.assign(data, { sourceScope, catalog: undefined, review: undefined, seen: {}, pending: [], size: undefined, validatedAt: undefined })
      }
      updatePresence(data, current)
      info.validatedAt = data.validatedAt
      info.writtenAt = data.writtenAt
      const previous = data.catalog
      let matched: ReturnType<typeof matchCatalog> | undefined
      try {
        if (!catalog) throw new Error('template-missing')
        matched = matchCatalog(observation, binding, catalog, access !== 'binding', new Set(data.configured))
        if (matched.issues.length) {
          info.issues = matched.issues
          reason ??= matched.issues.find(issue => issue.reason !== 'protocol-unverified')?.reason
        }
        if (data.size && matched.source.length < data.size * 0.75) reason ??= 'shrink'
      } catch (error) {
        reason ??= String(error).match(/empty|source-conflict|template-missing/)?.[0] ?? 'incomplete'
      }
      const desiredModels = (match: NonNullable<typeof matched>) => planGroup({
        api: binding.api, sourceModels: match.source, templateModels: match.templates,
        existingCompat: effectiveProfile(ctx, route)?.compat ?? {},
      }).models.filter(m => !m.templateOnly)
      if (reason || !matched) {
        diff.staleReason = info.reason = reason ?? 'incomplete'
        const fetchedAt = info.fetchedAt
        info.fetchedAt = data.validatedAt ? previous?.fetchedAt : undefined
        diff.fetchedAt = info.fetchedAt ?? ''
        diff.error = info.reason
        diff.errorCode = reason === 'template-missing' ? 'models-helper/template-unavailable' : 'models-helper/source-failed'
        // Without a last good public catalog the unambiguous rows can be
        // inspected locally. No pending IDs, prices, or plans are advanced.
        if (!data.validatedAt && access === 'binding' && info.online && matched?.issues.length) {
          data.catalog = projectCatalog(binding, group, data, { ...info, fetchedAt },
            new Map(matched.source.map(m => [m.id, m])), desiredModels(matched))
        } else data.catalog = { ...info, models: previous?.models ?? [] }
      } else {
        const { source } = matched
        const desired = desiredModels(matched)
        info.validatedAt = data.validatedAt = iso(Date.now())
        info.complete = true
        const result = compute(bindings, group, data, diff, source, desired, current, args)
        if (group && group.members.length > 1) {
          targets.set(route, new Set([...data.configured, ...source.map(m => m.id)]))
          if (args.route && diff.candidates.length && catalog) {
            indexSiblings(ctx, targets, bindings, group, route, doc, observation, catalog)
          }
        }
        if (!observation.noStore) {
          const prices = await readPriceFile(ctx)
          updatePrices(ctx, binding, group?.policy, prices, source, diff, args)
          data.catalog = result
          reviewFields(data, result, desired, args)
          signal.throwIfAborted()
          checkVersion(ctx, view)
          if (!diff.priceConfirmation && access !== 'go-account' && group?.policy.fields?.price !== 'ignore') await writePriceFile(ctx, prices)
        } else {
          data.catalog = undefined
          data.review = undefined
          if (origin === 'ui' && args.discover) diff.temporaryCatalog = localCatalog(ctx, route, data, result, group)
        }
        drafts.push(draftPlan(origin, diff, desired, current, data, binding))
      }
      checkVersion(ctx, view)
      signal.throwIfAborted()
      await saveState(ctx, latest)
    })
  }
  // Later members may use a different source. Resolve first, then publish
  // the same selection to callers and the immutable Host plan.
  for (const plan of drafts) {
    const { route } = plan.diff
    const group = groupFor(config, route)
    resolveAdditions(plan.diff, bindings[route]!, group, targets)
    if (args.discover && (origin !== 'ui' || !group || !isDeclared(ctx, route) ||
        group.members.some(m => !drafts.some(p => p.diff.route === m.routeId && !p.diff.temporaryCatalog)))) {
      for (const row of plan.diff.candidates) delete row.quickAdd
    }
    remember(ctx, plan)
  }
  return { results }
}

function checkAdditionTargets(state: LocalState, group: Group | undefined, diff: BindingDiff, selection: ApplyArgs['selection'], quick = false) {
  const ids = new Set(selection.filter(row => row.mode === 'add').map(row => row.id))
  if (!quick && !ids.size) return
  const valid = quick
    ? diff.scope?.discover && selection.length === 1 && diff.candidates.some(row => row.quickAdd && ids.has(row.id))
    : diff.scope?.groupId === group?.groupId && !diff.scope?.discover
  if (!group || !valid ||
      diff.candidates.some(row => row.requiresRouteChoice && ids.has(row.id))) {
    throw new RpcError('models-helper/selection-invalid', '新增模型需要确认目标路由')
  }
  // An unselected member can acquire the same ID in a concurrent check
  // without changing either settings revision. Recheck under the write lock.
  for (const { routeId, identity } of group.members) {
    if (routeId === diff.route) continue
    const peer = state.routes[routeId]
    if (!peer || peer.identity !== identity || !peer.catalog?.complete ||
        peer.configured.some(id => ids.has(id)) || peer.catalog.models.some(m => ids.has(m.modelId))) stale()
  }
}

export function applyPlans(ctx: HostContext, args: { plans: ApplyArgs[] }, origin: Origin = 'ui',
  signal?: AbortSignal): Promise<BatchResult> {
  return exclusive(ctx, async () => {
    const state = await readState(ctx)
    await recover(ctx, state)
    const view = settingsView(ctx)
    const bindings = readBindings(ctx)
    const updates = new Map<string, RawModel[]>()
    const plans = store(ctx)
    if (!Array.isArray(args.plans) || !args.plans.length) invalid()
    const guard = async () => {
      signal?.throwIfAborted()
      for (const { route, planId } of args.plans) {
        const plan = planId && plans.get(planId)
        if (!plan || plan.origin !== origin || plan.diff.route !== route || plan.expires <= Date.now())
          throw new RpcError('models-helper/refresh-required', '请重新检查更新')
        const data = state.routes[route]
        const group = groupFor(view.config, route)
        if (!data || plan.ownership !== ownership(data) || plan.diff.revision !== view.llmRevision ||
            plan.diff.policyRevision !== view.revision || !bindings[route] || plan.bindingDigest !== digest(bindings[route]) ||
            digest(userModels(ctx, route)) !== plan.rawDigest || readOnly(ctx, route, bindings[route]) ||
            routeIdentity(ctx, route) !== data.identity) stale()
        if (group) await authorized(ctx, state, group)
        const planned = updates.get(route)
        if (planned) {
          const kept = new Set(planned.map(m => m.id))
          if (userModels(ctx, route).some(m => !kept.has(m.id) && !removalSafe(ctx, route, m.id))) stale()
        }
        if (origin === 'background' && (state.authority !== digest(view.config) || !group || !view.config.enabled || group.policy.mode === 'manual' ||
          !data.catalog?.complete || data.validatedAt !== plan.diff.catalog?.validatedAt)) stale()
        if (group?.access === 'go-account' && data.catalog && !data.catalog.complete) stale()
      }
      signal?.throwIfAborted()
      checkVersion(ctx, view)
    }
    await guard()
    for (const { route, planId, revision, selection, quickAdd } of args.plans) {
      const plan = plans.get(planId!)!
      if (revision !== plan.diff.revision) stale()
      if (updates.has(route) || !Array.isArray(selection) || !selection.length ||
          new Set(selection.map(r => r?.id)).size !== selection.length || selection.some(r => !r) ||
          selectionProblem(plan.diff, selection) || selection.some(r => r.mode === 'remove' &&
            (origin === 'background' || !removalSafe(ctx, route, r.id)))) {
        throw new RpcError('models-helper/selection-invalid', '选择不在计划内')
      }
      if (quickAdd !== undefined) {
        if (quickAdd !== true || args.plans.length !== 1 || origin !== 'ui') invalid()
        const data = state.routes[route]!
        if (!isDeclared(ctx, route) || !data.catalog?.complete || data.validatedAt !== plan.diff.catalog?.validatedAt ||
            !plan.observation || data.review?.observation !== plan.observation) stale()
        checkAdditionTargets(state, groupFor(view.config, route), plan.diff, selection, true)
      } else if (origin === 'background') checkAdditionTargets(state, groupFor(view.config, route), plan.diff, selection)
      const models = applySelection(userModels(ctx, route), plan.desired, selection)
      if (!models.length) throw new RpcError('models-helper/empty-route', '不能移除最后一个模型')
      updates.set(route, models)
    }
    const result = await commit(ctx, state, origin, updates, view, guard)
    for (const { planId } of args.plans) plans.delete(planId!)
    return result
  })
}

export async function bindingApply(ctx: HostContext, args: ApplyArgs, origin: Origin = 'ui'): Promise<ApplyResult> {
  const result = await applyPlans(ctx, { plans: [args] }, origin)
  const row = result.results[0]!
  if (row.errorCode) throw new RpcError(row.errorCode, '写入不完整，请查看历史', { batchId: result.batchId, ...row })
  return { route: args.route, changed: row.changed, revision: result.revision,
    ...result.batchId ? { batchId: result.batchId } : {} }
}

/** Confirmation is limited to the reviewed public price changes. A later
 * source refresh or override invalidates the confirmation. */
export function confirmPrices(ctx: HostContext, { planId }: { planId: string }) {
  return exclusive(ctx, async () => {
    const plan = store(ctx).get(planId)
    if (!plan || plan.origin !== 'ui' || !plan.diff.priceConfirmation) invalid()
    const { route, revision, policyRevision, catalog, priceChanges } = plan.diff
    const version = { revision: policyRevision!, llmRevision: revision }
    const { config } = checkVersion(ctx, version)
    const data = await readState(ctx)
    const current = data.routes[route]
    const group = groupFor(config, route)
    if (!group || !current || !catalog || !current.catalog?.complete || digest(catalog) !== digest({ ...current.catalog, models: undefined })) stale()
    await authorized(ctx, data, group)
    const prices = await readPriceFile(ctx)
    const models = prices.routes[route]?.models ?? {}
    const legacyAt = prices.routes[route]?.legacyAt
    for (const change of priceChanges) {
      if (!deepEqual(change.old, models[change.id]) || !change.new ||
          !deepEqual(current.catalog.models.find(m => m.modelId === change.id)?.quote, change.new)) stale()
      models[change.id] = change.new
      if (legacyAt) delete legacyAt[change.id]
    }
    prices.routes[route] = { fetchedAt: plan.diff.fetchedAt, online: true, models, legacyAt }
    checkVersion(ctx, version)
    await writePriceFile(ctx, prices)
    return { changed: priceChanges.length }
  })
}
