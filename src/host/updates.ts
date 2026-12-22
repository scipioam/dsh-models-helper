import { randomUUID } from 'node:crypto'
import type { ApplyArgs, ApplyResult, BindingDiff, DiffArgs, DiffResult, ModelDiff, PlannedModel, Price } from '../shared/rpc.ts'
import type { BatchResult, CatalogInfo, CatalogModel, CatalogView, HistoryEntry, Policy } from '../shared/updates.ts'
import type { Binding, PriceFile, RawModel } from './domain.ts'
import type { HostContext } from './dsh.ts'
import { GO_MODELS_URL, MODELS_DEV_URL, OPENROUTER_MODELS_URL, type SourceModel } from './sources.ts'
import { fetchCatalog, matchCatalog, scopeOf, type Observation } from './catalog.ts'
import { authorized, observeDetached, readOnly, routeIdentity, validatePolicy } from './groups.ts'
import { checkVersion, digest, emptyRoute, exclusive, groupFor, invalid, readState, safeId, saveState,
  settingsView, stale, type Group, type LocalState, type RouteState } from './state.ts'
import { readBindings, readPriceFile, readPriceOverrides, readSnapshotFile, writePriceFile } from './store.ts'
import { effectiveProfile, userModels } from './routes.ts'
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
    origin, expires: Date.now() + 15 * 60_000, diff, desired: desired.filter(m => ids.has(m.id)), rawDigest: digest(raw),
    ownership: ownership(data), bindingDigest: digest(binding),
  }
}
function remember(ctx: HostContext, plan: Plan) {
  const plans = store(ctx)
  const id = plan.diff.planId = randomUUID()
  const sameOrigin = [...plans].filter(([, p]) => p.origin === plan.origin)
  if (sameOrigin.length >= 64) plans.delete(sameOrigin[0]![0])
  plans.set(id, structuredClone(plan))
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
  const otherApis = new Set(group?.members.filter(m => m.routeId !== diff.route).map(m => bindings[m.routeId]?.api))
  const policy = group?.policy ?? { mode: 'manual' }
  const byId = new Map(source.map(m => [m.id, m]))
  const pending = new Set(data.pending)
  const fields = policy.fields
  const catalog = projectCatalog(binding, group, data, diff.catalog!, byId, desired)
  const models = new Map(catalog.models.map(m => [m.modelId, m]))
  for (const model of catalog.models) {
    const id = model.modelId
    if (!args.modelId && !Object.hasOwn(data.seen, id)) {
      if (data.size && !model.configured && !model.deleted && matches(model, group)) pending.add(id)
      data.seen[id] = diff.fetchedAt
    }
    model.firstSeen = data.seen[id]
    model.pending = pendingAddition(group, model, pending)
  }
  if (!args.modelId) {
    data.size = source.length
    data.pending = [...pending]
  }
  const selected = (id: string) => !args.modelId || args.modelId === id
  const rows = computeDiff({ current: current.filter(m => selected(m.id)),
    presentIds: new Set(byId.keys()),
    desired: desired.filter(m => selected(m.id) && models.get(m.id)?.eligibility === 'eligible'),
    snapshot: { at: '', models: args.discover ? {} : data.owned },
    locks: binding.locks, autoIncludeNew: false })
  if (args.discover) {
    diff.candidates = rows.candidates.filter(m => !binding.locks.some(lock => lock.startsWith(m.id + '/')))
    return catalog
  }
  for (const row of rows.candidates) {
    if (!models.get(row.id)?.pending || binding.locks.some(lock => lock.startsWith(row.id + '/'))) continue
    const src = byId.get(row.id)!
    row.changeId = digest([row.id, 'add'])
    row.tools = src.tools
    row.explicitEndpoint = src.explicitEndpoint
    // Explicit transport evidence still counts if a sibling's source lags.
    if (src.goEndpoints?.some(e => otherApis.has(e.api)) ||
        (src.endpoints?.includes('/api/v1/chat/completions') && otherApis.has('openai-completions')) ||
        (src.endpoints?.includes('/api/v1/messages') && otherApis.has('anthropic-messages'))) {
      row.requiresRouteChoice = true
    }
    diff.candidates.push(row)
  }
  const include = (row: ModelDiff) => {
    row.tools = byId.get(row.id)?.tools
    row.fields = row.fields.filter(f => (fields?.[fieldRule(f)] ?? fields?.[f.field]) !== 'ignore')
    row.changeId = digest([row.id, row.kind, row.fields])
    return (row.fields.length > 0 || row.kind === 'removed') && !ignored(group, binding.route, row.id, row.changeId, models.get(row.id))
  }
  diff.updates = rows.updates.filter(include)
  diff.conflicts = rows.conflicts.filter(include)
  if (fields?.missing !== 'ignore') diff.removed = rows.removed.filter(row =>
    !binding.locks.some(lock => lock.startsWith(row.id + '/')) && include(row))
  return catalog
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

export async function catalogList(ctx: HostContext, { route }: { route: string }): Promise<CatalogView | null> {
  const view = settingsView(ctx)
  const state = await readState(ctx)
  const group = groupFor(view.config, route)
  const data = state.routes[route]
  const binding = readBindings(ctx)[route]
  if (!binding || !data?.catalog || data.identity !== routeIdentity(ctx, route) ||
      data.catalog.sourceScope !== scopeOf(binding, group).sourceScope) return null
  if (group) await authorized(ctx, state, group)
  checkVersion(ctx, view)
  const ids = new Set(userModels(ctx, route).map(m => m.id))
  const pending = new Set(data.pending)
  const deleted = new Set(data.deleted)
  return { ...data.catalog, writtenAt: data.writtenAt, models: data.catalog.models.map(m => {
    const model = { ...m, configured: ids.has(m.modelId), deleted: deleted.has(m.modelId) }
    // Ignore rules mask outstanding work without consuming the first sighting.
    model.pending = pendingAddition(group, model, pending)
    const mapping = group?.mappings.find(r => r.routeId === route && r.modelId === m.modelId)
    if (mapping) model.canonicalId = mapping.canonicalId
    return model
  }) }
}

export async function bindingDiff(ctx: HostContext, args: DiffArgs, origin: Origin = 'ui',
  signal: AbortSignal = new AbortController().signal, preflight?: Observation): Promise<DiffResult> {
  const view = settingsView(ctx)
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
        Object.assign(data, { sourceScope, catalog: undefined, seen: {}, pending: [], size: undefined, validatedAt: undefined })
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
          signal.throwIfAborted()
          checkVersion(ctx, view)
          if (!diff.priceConfirmation && access !== 'go-account' && group?.policy.fields?.price !== 'ignore') await writePriceFile(ctx, prices)
        } else data.catalog = undefined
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
    resolveAdditions(plan.diff, bindings[route]!, groupFor(config, route), targets)
    remember(ctx, plan)
  }
  return { results }
}

function checkAutomaticTargets(state: LocalState, group: Group | undefined, diff: BindingDiff, selection: ApplyArgs['selection']) {
  const ids = new Set(selection.filter(row => row.mode === 'add').map(row => row.id))
  if (!ids.size) return
  if (!group || diff.scope?.groupId !== group.groupId || diff.scope.discover ||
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
    for (const { route, planId, revision, selection } of args.plans) {
      const plan = plans.get(planId!)!
      if (revision !== plan.diff.revision) stale()
      if (updates.has(route) || !Array.isArray(selection) || !selection.length ||
          new Set(selection.map(r => r?.id)).size !== selection.length || selection.some(r => !r) ||
          selectionProblem(plan.diff, selection) || selection.some(r => r.mode === 'remove' &&
            (origin === 'background' || !removalSafe(ctx, route, r.id)))) {
        throw new RpcError('models-helper/selection-invalid', '选择不在计划内')
      }
      if (origin === 'background') checkAutomaticTargets(state, groupFor(view.config, route), plan.diff, selection)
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
