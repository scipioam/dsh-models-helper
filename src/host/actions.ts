/**
 * Action layer: every user operation (status, clone, bind, check, apply, lock,
 * cache, default model) is implemented once here on the Host. The Client only
 * renders state and calls these; M3's agent tools will reuse the same methods.
 *
 * Network policy (DESIGN §5.1/§9): checks and clone/bind plans always revalidate
 * the source online; a cached copy only answers when the network fails, and the
 * result carries the data's real fetch time plus the failure reason.
 */
import { join } from 'node:path'
import type { CredentialsService, HostContext, SettingsPathOp } from './dsh.ts'
import type {
  BindOptions,
  BindSources,
  BindingDiff,
  BindingView,
  CacheRefreshResult,
  CloneApplyArgs,
  CloneApplyResult,
  ClonedRouteKey,
  CloneGroup,
  CloneGroupChoice,
  ClonePlan,
  DefaultModelUseArgs,
  DefaultModelUseResult,
  HelperStatus,
  LockArgs,
  LockResult,
  ModelFieldName,
  Price,
  Protocol,
  RouteInfo,
  SeparateKeyResult,
  SetAutoIncludeArgs,
  SourceRef,
  UnbindArgs,
} from '../shared/rpc.ts'
import { MODEL_FIELDS, deriveKeyRef } from '../shared/rpc.ts'
import type { ReviewedVersion } from '../shared/updates.ts'
import { loadTemplateCatalog, type PiAiModel, type TemplateCatalog } from './pi-ai.ts'
import { normalizeBaseURL, readModelsDev, readOpenRouter, type SourceModel } from './sources.ts'
import { planGroup } from './merge.ts'
import { bindingDiff, clearPlans } from './updates.ts'
import { cancelCatalog, fetchCatalog } from './catalog.ts'
import { randomUUID } from 'node:crypto'
import { authorized, readOnly, revokeMembership, routeIdentity } from './groups.ts'
import { checkReviewedVersion, checkVersion, digest, exclusive, groupFor, invalid, safeId, settingsView, readState, saveState, stale } from './state.ts'
import type { Binding, ModelFields, RawModel } from './domain.ts'
import { definedFields, LLM_PI_AI_NS, lockKey } from './domain.ts'
import {
  dataDir,
  llmDescriptor,
  readBindings,
  readCacheStatus,
  readPriceFile,
  readSnapshotFile,
  selfNamespace,
  writeBinding,
  writePriceFile,
  writeSnapshotFile,
} from './store.ts'
import { RpcError } from './rpc.ts'
import { apiKeyEnvOf, effectiveConfig, effectiveProfile, isDeclared, routeDirectory, routeIds } from './routes.ts'
import { deepEqual, errorText, iso } from './util.ts'

const PROTOCOLS: readonly Protocol[] = ['anthropic-messages', 'openai-completions', 'openai-responses', 'google-generative-ai']
const PROTOCOL_SUFFIX: Record<Protocol, string> = {
  'anthropic-messages': 'anthropic',
  'openai-completions': 'chat',
  'openai-responses': 'responses',
  'google-generative-ai': 'gemini',
}
const PROTOCOL_LABEL: Record<Protocol, string> = {
  'anthropic-messages': 'Anthropic',
  'openai-completions': 'Chat',
  'openai-responses': 'Responses',
  'google-generative-ai': 'Gemini',
}
const AUTO_INCLUDE_LIMIT = 80
const CLONE_CACHE_MS = 15 * 60_000

function isProtocol(value: unknown): value is Protocol {
  return typeof value === 'string' && (PROTOCOLS as readonly string[]).includes(value)
}

function routeIdOk(value: string): boolean {
  return safeId(value) && /^[a-z0-9][a-z0-9._-]*$/.test(value)
}

// ---------------------------------------------------------------------------
// Settings / route views
// ---------------------------------------------------------------------------

/** Resolve a credential reference to its current value, or undefined when absent/unreadable. */
async function resolveCredential(credentials: CredentialsService, ref: string): Promise<string | undefined> {
  try {
    const hit = await credentials.resolve(ref)
    return typeof hit?.value === 'string' && hit.value.length > 0 ? hit.value : undefined
  } catch {
    // A reference the seam cannot resolve (bad grammar, provider failure) is
    // treated like a missing key: the clone is created keyless and the UI asks
    // for one instead of failing the whole clone.
    return undefined
  }
}

function cacheDirOf(ctx: HostContext): string {
  return join(dataDir(ctx), 'cache')
}

/** The new routes share one binding write. Never overwrite a competing bind. */
async function writeBindings(ctx: HostContext, bindings: readonly Binding[]): Promise<void> {
  const settings = ctx.get('settings')
  const ns = selfNamespace(ctx)
  if (settings === undefined || ns === undefined) throw new RpcError('models-helper/unavailable', 'the plugin settings namespace is unavailable')
  const ops: SettingsPathOp[] = bindings.map(binding => ({ op: 'set', path: ['bindings', binding.route], value: binding }))
  const view = settingsView(ctx)
  if (bindings.some(b => readBindings(ctx)[b.route])) invalid()
  await settings.mutate(ns, ops, view.revision)
}

// ---------------------------------------------------------------------------
// Source loading
// ---------------------------------------------------------------------------

interface LoadedSource {
  source: SourceRef
  label: string
  models: SourceModel[]
  fetchedAt: number
  online: boolean
  staleReason?: string
}

async function loadSource(
  ctx: HostContext,
  source: SourceRef,
  options: { force?: boolean; signal?: AbortSignal } = {},
): Promise<LoadedSource> {
  const force = options.force === true
  const dir = cacheDirOf(ctx)
  let loaded: LoadedSource
  try {
    if (source.kind === 'openrouter') {
      const snapshot = await readOpenRouter(dir, { force, signal: options.signal })
      loaded = {
        source,
        label: 'OpenRouter API',
        models: snapshot.models.filter(model => model.api !== undefined && isProtocol(model.api)),
        fetchedAt: snapshot.fetchedAt,
        online: snapshot.online,
        ...snapshot.staleReason === undefined ? {} : { staleReason: snapshot.staleReason },
      }
    } else {
      const doc = await readModelsDev(dir, { force, signal: options.signal })
      const entry = doc.provider(source.provider)
      if (entry === undefined) {
        throw new RpcError('models-helper/source-missing', `models.dev 中没有供应商 "${source.provider}"`, { provider: source.provider })
      }
      loaded = {
        source,
        label: entry.name ?? source.provider,
        models: entry.models.filter(model => model.api !== undefined && isProtocol(model.api)),
        fetchedAt: doc.fetchedAt,
        online: doc.online,
        ...doc.staleReason === undefined ? {} : { staleReason: doc.staleReason },
      }
    }
  } catch (error) {
    if (error instanceof RpcError) throw error
    throw new RpcError('models-helper/source-failed', `获取来源数据失败：${errorText(error)}`)
  }
  return loaded
}

function groupSourceModels(models: readonly SourceModel[], api: Protocol, baseURL: string): SourceModel[] {
  const target = normalizeBaseURL(api, baseURL)
  return models.filter(model => model.api === api && normalizeBaseURL(api, model.baseURL) === target)
}

function groupTemplateModels(catalog: TemplateCatalog, template: string, api: Protocol, baseURL: string): PiAiModel[] {
  const target = normalizeBaseURL(api, baseURL)
  return catalog.models(template).filter(model => model.api === api && (model.baseUrl === undefined || normalizeBaseURL(api, model.baseUrl) === target))
}

async function tryCatalog(ctx: HostContext): Promise<TemplateCatalog | undefined> {
  try {
    return await loadTemplateCatalog(ctx)
  } catch {
    return undefined
  }
}

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

function bindingView(binding: Binding): BindingView {
  return {
    route: binding.route,
    source: binding.source,
    template: binding.template,
    api: binding.api,
    baseURL: binding.baseURL,
    autoIncludeNew: binding.autoIncludeNew,
    ...binding.lastSync === undefined ? {} : { lastSync: binding.lastSync },
    locked: [...binding.locks],
  }
}

export async function helperStatus(ctx: HostContext): Promise<HelperStatus> {
  const effective = effectiveConfig(ctx)
  const directory = routeDirectory(ctx)
  const bindings = readBindings(ctx)
  const ids = routeIds(ctx)
  const catalog = await tryCatalog(ctx)
  const state = await readState(ctx)
  for (const b of Object.values(bindings)) b.lastSync = state.routes[b.route]?.validatedAt ?? b.lastSync
  const live = new Set(ctx.get('llm')?.listProviders?.().map(p => p.id))
  const routes: RouteInfo[] = []
  const routeKeyEnv = new Map<string, string | undefined>()
  for (const id of ids) routeKeyEnv.set(id, effective.providers?.[id]?.apiKeyEnv || deriveKeyRef(id))
  for (const id of ids) {
    const profile = effective.providers?.[id]
    const entry = directory.get(id)
    const binding = bindings[id]
    const keyEnv = routeKeyEnv.get(id)
    const declared = entry?.declared === true
    // Symmetric: a built-in route reports the clones sharing its key, and a
    // clone reports the built-in route (and any sibling clone) sharing it.
    const sharedKeyWith = keyEnv === undefined
      ? []
      : [...ids].filter(other => other !== id && routeKeyEnv.get(other) === keyEnv)
    routes.push({
      id,
      displayName: profile?.displayName ?? entry?.displayName ?? id,
      declared,
      ...keyEnv === undefined ? {} : { apiKeyEnv: keyEnv },
      ...typeof profile?.api === 'string' ? { api: profile.api } : {},
      ...typeof profile?.baseURL === 'string' ? { baseURL: profile.baseURL } : {},
      canBind: !!profile && !binding && readOnly(ctx, id) === 'unbound',
      modelIds: binding ? profile?.models?.map(m => m.id) : undefined,
      configured: !!profile || live.has(id),
      modelCount: profile?.models?.length || catalog?.models(id).length || 0,
      bound: binding !== undefined,
      ...binding === undefined ? {} : { binding: bindingView(binding) },
      ...sharedKeyWith.length > 0 ? { sharedKeyWith } : {},
    })
  }
  const template: HelperStatus['template'] = catalog === undefined
    ? { error: '已安装的 pi-ai 目录不可用' }
    : { ...catalog.version === undefined ? {} : { version: catalog.version }, providers: catalog.providers() }
  let defaultSelection: HelperStatus['defaultSelection']
  try {
    const current = ctx.get('agentDefaultModel')?.currentSelection()
    if (current !== undefined) {
      defaultSelection = {
        provider: current.provider,
        model: current.model,
        ...current.reasoningEffort === undefined ? {} : { reasoningEffort: String(current.reasoningEffort) },
      }
    }
  } catch {
    // Default-model discovery is optional; its absence hides the switch prompt.
  }
  const llm = llmDescriptor(ctx)
  return {
    routes,
    bindings: Object.values(bindings).map(bindingView),
    template,
    ...defaultSelection === undefined ? {} : { defaultSelection },
    cache: await readCacheStatus(ctx),
    ...llm?.revision === undefined ? {} : { llmRevision: llm.revision },
  }
}

// ---------------------------------------------------------------------------
// Clone plan
// ---------------------------------------------------------------------------

interface DraftGroup {
  api: Protocol
  baseURL: string
  sourceModels: SourceModel[]
  templateModels: PiAiModel[]
}

interface CachedPlan {
  plan: ClonePlan
  revision: number
  llmRevision: number
  trusted: string[]
  createdAt: number
}

const clones = new WeakMap<HostContext, Map<string, CachedPlan>>()
function clonePlans(ctx: HostContext) {
  const map = clones.get(ctx) ?? new Map<string, CachedPlan>()
  clones.set(ctx, map)
  return map
}

function draftGroups(sourceModels: readonly SourceModel[], templateModels: readonly PiAiModel[]): { groups: DraftGroup[]; skipped: number } {
  const groups = new Map<string, DraftGroup>()
  let skipped = 0
  const add = (api: Protocol, baseURL: string | undefined): DraftGroup => {
    const normalized = normalizeBaseURL(api, baseURL ?? '') ?? ''
    const key = `${api}\u0000${normalized}`
    let group = groups.get(key)
    if (group === undefined) {
      group = { api, baseURL: normalized, sourceModels: [], templateModels: [] }
      groups.set(key, group)
    }
    return group
  }
  for (const model of sourceModels) {
    if (!isProtocol(model.api)) { skipped += 1; continue }
    add(model.api, model.baseURL).sourceModels.push(model)
  }
  for (const model of templateModels) {
    if (!isProtocol(model.api)) { skipped += 1; continue }
    add(model.api, model.baseUrl).templateModels.push(model)
  }
  return { groups: [...groups.values()], skipped }
}

function uniqueId(base: string, used: Set<string>): string {
  if (!used.has(base)) return base
  for (let index = 2; index < 100; index += 1) {
    const candidate = `${base}-${index}`
    if (!used.has(candidate)) return candidate
  }
  throw new RpcError('models-helper/route-id', `无法为 "${base}" 生成唯一的路由 id`)
}

export async function clonePlan(ctx: HostContext, args: { provider?: unknown; source?: unknown }): Promise<ClonePlan> {
  const provider = typeof args.provider === 'string' ? args.provider : ''
  if (!routeIdOk(provider)) throw new RpcError('models-helper/bad-request', 'provider 参数无效')
  const { revision, llmRevision } = settingsView(ctx)
  const effective = effectiveConfig(ctx)
  if (effective.providers?.[provider] === undefined) throw new RpcError('models-helper/route-missing', `llm-pi-ai 中没有供应商 "${provider}"`)
  if (isDeclared(ctx, provider)) throw new RpcError('models-helper/not-builtin', `"${provider}" 是自定义供应商，不能克隆；请使用「绑定参数来源」`)
  const requested: SourceRef = args.source === undefined || args.source === null
    ? { kind: 'models-dev', provider }
    : args.source as SourceRef
  const source: SourceRef = requested.kind === 'openrouter' ? { kind: 'openrouter' } :
    { kind: requested.kind, provider: requested.provider }
  if (source.kind !== 'models-dev' && source.kind !== 'openrouter') throw new RpcError('models-helper/bad-request', 'source 参数无效')
  if (source.kind === 'models-dev' && !routeIdOk(source.provider)) throw new RpcError('models-helper/bad-request', 'source.provider 参数无效')

  const catalog = await tryCatalog(ctx)
  if (catalog === undefined) throw new RpcError('models-helper/template-unavailable', '已安装的 pi-ai 目录不可用，无法读取模板')
  const templateModels = catalog.models(provider)
  if (templateModels.length === 0) throw new RpcError('models-helper/template-missing', `已安装目录中没有供应商 "${provider}"`)

  const loaded = await loadSource(ctx, source, { force: true })
  const drafted = draftGroups(loaded.models, templateModels)
  // A group the source cannot describe has no data to stay in sync with; the
  // template-only models in it are reported as skipped rather than cloned.
  const drafts = drafted.groups.filter(group => group.sourceModels.length > 0)
  const skipped = drafted.skipped + drafted.groups.length - drafts.length
  if (drafts.length === 0) throw new RpcError('models-helper/no-groups', '来源数据中没有可用的协议分组')

  const usedIds = new Set(routeIds(ctx))
  const groups: CloneGroup[] = drafts.map((draft) => {
    const plan = planGroup({ api: draft.api, sourceModels: draft.sourceModels, templateModels: draft.templateModels })
    const suffix = PROTOCOL_SUFFIX[draft.api]
    const suggestedId = uniqueId(`${provider}-${suffix}`, usedIds)
    usedIds.add(suggestedId)
    const displayName = effective.providers?.[provider]?.displayName ?? provider
    return {
      api: draft.api,
      baseURL: draft.baseURL,
      suggestedId,
      suggestedName: `${displayName} · ${PROTOCOL_LABEL[draft.api]}`,
      autoIncludeNew: draft.sourceModels.length <= AUTO_INCLUDE_LIMIT,
      routeCompat: plan.routeCompat,
      models: plan.models,
      withheldCompat: plan.withheldCompat,
      templateOnly: plan.templateOnly,
      noTemplate: plan.noTemplate,
    }
  })
  groups.sort((a, b) => (a.api === b.api ? a.baseURL.localeCompare(b.baseURL) : a.api.localeCompare(b.api)))
  const plan: ClonePlan = {
    planId: randomUUID(),
    provider,
    source,
    sourceName: loaded.label,
    fetchedAt: iso(loaded.fetchedAt),
    online: loaded.online,
    ...loaded.staleReason === undefined ? {} : { staleReason: loaded.staleReason },
    ...catalog.version === undefined ? {} : { templateVersion: catalog.version },
    groups,
    ...skipped > 0 ? { warnings: [`skipped-groups:${skipped}`] } : { warnings: [] },
  }
  const plans = clonePlans(ctx)
  checkVersion(ctx, { revision, llmRevision })
  if (plans.size >= 8) plans.delete(plans.keys().next().value!)
  plans.set(plan.planId, {
    plan: structuredClone(plan), revision, llmRevision, createdAt: Date.now(),
    trusted: templateModels.flatMap(m => isProtocol(m.api) && m.baseUrl ? [normalizeBaseURL(m.api, m.baseUrl)!] : []),
  })
  return plan
}

export async function cloneApply(ctx: HostContext, args: CloneApplyArgs): Promise<CloneApplyResult> {
  return exclusive(ctx, () => cloneApplyLocked(ctx, args))
}

async function cloneApplyLocked(ctx: HostContext, args: CloneApplyArgs): Promise<CloneApplyResult> {
  if (typeof args.provider !== 'string' || !Array.isArray(args.groups)) throw new RpcError('models-helper/bad-request', '参数无效')
  const cached = args.planId && clonePlans(ctx).get(args.planId)
  if (!cached || cached.plan.provider !== args.provider || !deepEqual(cached.plan.source, args.source) || Date.now() - cached.createdAt > CLONE_CACHE_MS) {
    throw new RpcError('models-helper/plan-expired', '克隆计划已过期，请重新打开克隆向导')
  }
  if (args.groups.length === 0) throw new RpcError('models-helper/bad-request', '至少选择一个协议组')
  const settings = ctx.get('settings')
  const llm = llmDescriptor(ctx)
  if (settings === undefined || llm === undefined) throw new RpcError('models-helper/unavailable', 'settings 服务不可用')
  checkVersion(ctx, cached)
  const existing = new Set([...routeIds(ctx), ...Object.keys(readBindings(ctx))])
  const usedIds = new Set<string>()
  const writes: { choice: CloneGroupChoice; group: CloneGroup; models: RawModel[] }[] = []
  for (const choice of args.groups) {
    const group = cached.plan.groups.find(candidate => candidate.api === choice.api && candidate.baseURL === choice.baseURL)
    if (group === undefined) throw new RpcError('models-helper/bad-request', '协议组与克隆计划不匹配，请重新打开向导')
    if (typeof choice.routeId !== 'string' || !routeIdOk(choice.routeId)) throw new RpcError('models-helper/bad-request', `路由 id 无效：${String(choice.routeId)}`)
    if (existing.has(choice.routeId) || usedIds.has(choice.routeId)) throw new RpcError('models-helper/route-exists', `路由 id 已存在：${choice.routeId}`)
    usedIds.add(choice.routeId)
    const wanted = new Set(Array.isArray(choice.modelIds) ? choice.modelIds.filter((id): id is string => typeof id === 'string') : [])
    const models = group.models.filter(model => wanted.has(model.id)).map(model => ({ id: model.id, ...definedFields(model.fields) }) as RawModel)
    if (models.length !== wanted.size || models.some(m => !safeId(m.id))) invalid()
    if (models.length === 0) throw new RpcError('models-helper/bad-request', '每个协议组至少选择一个模型')
    writes.push({ choice, group, models })
  }

  // Commit independent references first. Copying a secret is separately
  // authorized and never requires deleting somebody else's value on failure.
  const credentials = ctx.get('credentials')
  const profiles = effectiveConfig(ctx).providers ?? {}
  const refs = writes.map(w => deriveKeyRef(w.choice.routeId))
  const reserved = new Set([...existing].map(id => profiles[id]?.apiKeyEnv || deriveKeyRef(id)))
  if (new Set(refs).size !== refs.length || refs.some(ref => reserved.has(ref))) invalid()
  if (credentials) for (const ref of refs) if (await credentials.resolve(ref)) invalid()
  checkVersion(ctx, cached)
  const ops: SettingsPathOp[] = writes.map(({ choice, group, models }) => {
    const route: Record<string, unknown> = {
      displayName: typeof choice.displayName === 'string' && choice.displayName.trim().length > 0 ? choice.displayName.trim() : group.suggestedName,
      api: group.api,
      baseURL: group.baseURL,
      models,
    }
    route.apiKeyEnv = deriveKeyRef(choice.routeId)
    if (Object.keys(group.routeCompat).length > 0) route.compat = group.routeCompat
    return { op: 'set', path: ['providers', choice.routeId], value: route }
  })
  try {
    await settings.mutate(LLM_PI_AI_NS, ops, llm.revision)
  } catch (error) {
    if (/changed since it was read/.test(errorText(error))) {
      throw new RpcError('models-helper/revision', '模型配置已被其他窗口修改，请重新打开克隆向导', { reason: errorText(error) })
    }
    throw new RpcError('models-helper/write-failed', '写入 llm-pi-ai 失败')
  }

  clonePlans(ctx).delete(cached.plan.planId)
  const sourceKey = credentials && args.copyKey === true
    ? await resolveCredential(credentials, apiKeyEnvOf(ctx, args.provider) ?? '') : undefined
  const keys: ClonedRouteKey[] = []
  for (const { choice } of writes) {
    const route = choice.routeId
    const ref = deriveKeyRef(route)
    let status: ClonedRouteKey['status'] = credentials ? 'source-missing' : 'unavailable'
    if (credentials && sourceKey && cached.trusted.includes(choice.baseURL)) {
      try {
        const profile = effectiveProfile(ctx, route)
        if (profile?.apiKeyEnv !== ref || profile.baseURL !== choice.baseURL || await credentials.resolve(ref)) invalid()
        await credentials.set(ref, sourceKey)
        status = 'copied'
      } catch { status = 'copy-failed' }
    }
    keys.push({ route, ref, status })
  }
  const now = new Date().toISOString()
  const bindings: Binding[] = writes.map(({ choice, group }) => ({
    route: choice.routeId,
    instanceId: randomUUID(),
    source: cached.plan.source,
    template: args.provider,
    api: group.api,
    baseURL: group.baseURL,
    autoIncludeNew: choice.autoIncludeNew === true,
    ...cached.plan.online ? { lastSync: now } : {},
    locks: [],
    priceOverrides: {},
  }))
  try { await writeBindings(ctx, bindings) }
  catch { return { routes: writes.map(w => w.choice.routeId), keys, warnings: ['binding-failed'] } }

  const snapshots = await readSnapshotFile(ctx)
  const prices = await readPriceFile(ctx)
  for (const { choice, group, models } of writes) {
    // Baseline only what was actually written: unselected plan models were
    // never on the route, and a snapshot entry for them would later read as a
    // model the user removed.
    const plannedById = new Map(group.models.map(model => [model.id, model]))
    const snapshotModels: Record<string, Partial<ModelFields>> = {}
    const priceModels: Record<string, Price> = {}
    for (const written of models) {
      const planned = plannedById.get(written.id)
      if (planned === undefined) continue
      snapshotModels[written.id] = definedFields(planned.fields) as Partial<ModelFields>
      if (planned.price !== undefined) priceModels[written.id] = planned.price
    }
    snapshots.routes[choice.routeId] = { at: now, models: snapshotModels, identity: routeIdentity(ctx, choice.routeId) }
    prices.routes[choice.routeId] = {
      fetchedAt: cached.plan.fetchedAt,
      online: cached.plan.online,
      ...cached.plan.staleReason === undefined ? {} : { staleReason: cached.plan.staleReason },
      models: priceModels,
    }
  }
  await writeSnapshotFile(ctx, snapshots)
  await writePriceFile(ctx, prices)

  const warnings: string[] = []
  const result: CloneApplyResult = { routes: writes.map(entry => entry.choice.routeId), keys, warnings }
  const selection = ctx.get('agentDefaultModel')?.currentSelection()
  if (selection !== undefined && selection.provider === args.provider) {
    const target = writes.find(entry => entry.models.some(model => model.id === selection.model))
    if (target !== undefined) {
      result.defaultSuggestion = {
        provider: target.choice.routeId,
        model: selection.model,
        ...selection.reasoningEffort === undefined ? {} : { reasoningEffort: String(selection.reasoningEffort) },
      }
    }
  }
  return result
}

// ---------------------------------------------------------------------------
// Binding an existing custom route
// ---------------------------------------------------------------------------

export async function bindOptions(ctx: HostContext, args: { route?: unknown }): Promise<BindOptions> {
  const route = typeof args.route === 'string' ? args.route : ''
  if (!routeIdOk(route)) throw new RpcError('models-helper/bad-request', 'route 参数无效')
  const profile = effectiveProfile(ctx, route)
  if (profile === undefined) throw new RpcError('models-helper/route-missing', `llm-pi-ai 中没有供应商 "${route}"`)
  if (readOnly(ctx, route) !== 'unbound') throw new RpcError('models-helper/not-declared', '该目录不能安全绑定')
  if (readBindings(ctx)[route] !== undefined) throw new RpcError('models-helper/already-bound', `"${route}" 已绑定参数来源`)
  const api = isProtocol(profile.api) ? profile.api : undefined
  const baseURL = typeof profile.baseURL === 'string' ? profile.baseURL : undefined
  if (api === undefined || baseURL === undefined) throw new RpcError('models-helper/not-declared', '该路由缺少 api 或 baseURL，无法匹配来源')

  const doc = await readModelsDev(cacheDirOf(ctx), { force: true })
  const sources: BindSources[] = []
  for (const providerId of doc.providerIds) {
    const entry = doc.provider(providerId)
    if (entry === undefined) continue
    const count = groupSourceModels(entry.models, api, baseURL).length
    if (count > 0) sources.push({ source: { kind: 'models-dev', provider: providerId }, label: entry.name ?? providerId, modelCount: count })
  }
  sources.sort((a, b) => b.modelCount - a.modelCount)
  if (api === 'openai-completions' && (baseURL.includes('openrouter.ai') || route === 'openrouter')) {
    const openrouter = await loadSource(ctx, { kind: 'openrouter' }, { force: false })
    const count = groupSourceModels(openrouter.models, api, baseURL).length
    if (count > 0) sources.unshift({ source: { kind: 'openrouter' }, label: 'OpenRouter API', modelCount: count })
  }
  if (sources.length === 0) throw new RpcError('models-helper/no-source', '没有找到与该路由协议组匹配的来源；请检查 api 与 baseURL')

  const catalog = await tryCatalog(ctx)
  const templates: string[] = []
  if (catalog !== undefined) {
    for (const providerId of catalog.providers()) {
      if (groupTemplateModels(catalog, providerId, api, baseURL).length > 0) templates.push(providerId)
    }
    if (templates.length === 0) {
      for (const providerId of catalog.providers()) {
        if (catalog.models(providerId).some(model => model.api === api)) templates.push(providerId)
      }
    }
  }
  return { route, api, baseURL, sources, templates }
}

export async function bindingBind(ctx: HostContext, args: { route?: unknown; option?: unknown }): Promise<{ binding: BindingView; diff: BindingDiff }> {
  const route = typeof args.route === 'string' ? args.route : ''
  const option = args.option as { source?: SourceRef; template?: string; api?: Protocol; baseURL?: string } | undefined
  if (!routeIdOk(route) || option === undefined) throw new RpcError('models-helper/bad-request', '参数无效')
  const profile = effectiveProfile(ctx, route)
  if (profile === undefined) throw new RpcError('models-helper/route-missing', `llm-pi-ai 中没有供应商 "${route}"`)
  if (readOnly(ctx, route) !== 'unbound') throw new RpcError('models-helper/not-declared', '该目录不能安全绑定')
  if (readBindings(ctx)[route] !== undefined) throw new RpcError('models-helper/already-bound', '该路由已绑定参数来源')
  const api = isProtocol(option.api) ? option.api : undefined
  if (api === undefined || typeof option.baseURL !== 'string' || typeof option.template !== 'string') throw new RpcError('models-helper/bad-request', '绑定参数无效')
  if (profile.api !== undefined && profile.api !== api) throw new RpcError('models-helper/bad-request', '绑定的协议与路由的 api 不一致')

  const binding: Binding = {
    route,
    instanceId: randomUUID(),
    source: option.source?.kind === 'openrouter' ? { kind: 'openrouter' } :
      { kind: 'models-dev', provider: option.source?.provider ?? '' },
    template: option.template,
    api,
    baseURL: option.baseURL,
    autoIncludeNew: false,
    locks: [],
    priceOverrides: {},
  }
  if (!option.source || (option.source.kind !== 'openrouter' && (option.source.kind !== 'models-dev' || !safeId(option.source.provider))) ||
      readOnly(ctx, route, binding)) invalid()
  const version = settingsView(ctx)
  const loaded = await fetchCatalog(ctx, binding, undefined, async () => undefined, new AbortController().signal)
  const matches = groupSourceModels(loaded.models, api, binding.baseURL)
  const catalog = await tryCatalog(ctx)
  if (!matches.length || !catalog || !groupTemplateModels(catalog, binding.template, api, binding.baseURL).length)
    throw new RpcError('models-helper/no-source', '没有可用来源或模板')
  binding.autoIncludeNew = matches.length <= AUTO_INCLUDE_LIMIT
  await exclusive(ctx, async () => {
    checkVersion(ctx, version)
    // Previous releases could leave a confirmed group behind after unset.
    // Retire it while the route is still unbound, before restoring its identity.
    await changeBinding(ctx, route, binding)
  })
  const diff = (await bindingDiff(ctx, { route }, 'ui', undefined, loaded)).results[0]!
  return { binding: bindingView(binding), diff }
}

export { bindingDiff, bindingApply } from './updates.ts'

const APPLY_FIELDS = new Set<ModelFieldName>(MODEL_FIELDS)

async function checkedBinding(ctx: HostContext, args: SetAutoIncludeArgs | LockArgs): Promise<Binding> {
  const route = typeof args.route === 'string' ? args.route : ''
  const view = checkReviewedVersion(ctx, args)
  if (view) {
    if (!safeId(route)) invalid()
    const group = groupFor(view.config, route)
    if (group) await authorized(ctx, await readState(ctx), group)
    checkVersion(ctx, view)
  }
  const binding = readBindings(ctx)[route]
  if (!binding) throw new RpcError('models-helper/not-bound', `"${route}" 尚未绑定参数来源`)
  if (view && readOnly(ctx, route, binding)) stale()
  return binding
}

async function saveBindingEdit(ctx: HostContext, binding: Binding, args: ReviewedVersion) {
  checkReviewedVersion(ctx, args)
  try { await writeBinding(ctx, binding, args.revision) }
  catch (error) {
    if (args.revision !== undefined && /changed since it was read/.test(String(error))) stale()
    throw error
  }
}

export async function bindingSetAutoInclude(ctx: HostContext, args: SetAutoIncludeArgs): Promise<BindingView> {
  return exclusive(ctx, () => bindingSetAutoIncludeLocked(ctx, args))
}

async function bindingSetAutoIncludeLocked(ctx: HostContext, args: SetAutoIncludeArgs): Promise<BindingView> {
  const binding = await checkedBinding(ctx, args)
  if (typeof args.autoIncludeNew !== 'boolean') throw new RpcError('models-helper/bad-request', 'autoIncludeNew 参数无效')
  binding.autoIncludeNew = args.autoIncludeNew
  await saveBindingEdit(ctx, binding, args)
  return bindingView(binding)
}

export async function bindingLock(ctx: HostContext, args: LockArgs): Promise<LockResult> {
  return exclusive(ctx, () => bindingLockLocked(ctx, args))
}

async function bindingLockLocked(ctx: HostContext, args: LockArgs): Promise<LockResult> {
  const binding = await checkedBinding(ctx, args)
  if (args.revision !== undefined && (!safeId(args.model) || typeof args.locked !== 'boolean')) invalid()
  if (typeof args.model !== 'string' || !APPLY_FIELDS.has(args.field)) throw new RpcError('models-helper/bad-request', '锁参数无效')
  const key = lockKey(args.model, args.field)
  const locks = new Set(binding.locks)
  if (args.locked) locks.add(key)
  else locks.delete(key)
  binding.locks = [...locks].sort()
  await saveBindingEdit(ctx, binding, args)
  return { locked: binding.locks }
}

export async function bindingUnbind(ctx: HostContext, args: UnbindArgs): Promise<Record<string, never>> {
  return exclusive(ctx, () => bindingUnbindLocked(ctx, args))
}

async function bindingUnbindLocked(ctx: HostContext, args: UnbindArgs): Promise<Record<string, never>> {
  // Detachment must not strand a broken binding. Its reviewed versions
  // still need to match before cancelling requests and revoking grants.
  checkReviewedVersion(ctx, args)
  const route = typeof args.route === 'string' ? args.route : ''
  if (readBindings(ctx)[route] === undefined) throw new RpcError('models-helper/not-bound', `"${route}" 尚未绑定参数来源`)
  await changeBinding(ctx, route)
  return {}
}

/** Called under the profile write lease. Revoke durably before the single
 * settings edit. A failure must never roll a verifier back into service. */
async function changeBinding(ctx: HostContext, route: string, next?: Binding) {
  const view = settingsView(ctx)
  const { config, revision, ns } = view
  const group = groupFor(config, route)
  const affected = new Set(group?.members.map(m => m.routeId) ?? [route])
  const bindings = readBindings(ctx)
  for (const id of affected) {
    const binding = bindings[id]
    if (binding) cancelCatalog(ctx, binding, group)
  }
  clearPlans(ctx, affected)
  const state = await readState(ctx)
  const before = digest(config)
  if (group) {
    const generation = group.generation
    await revokeMembership(ctx, config, state, group, route)
    if (state.authority === before) {
      state.pendingUnbind = { before, generation }
      state.authority = digest(config)
    }
  }
  // Rebinding starts a new ownership epoch even after a failed cleanup.
  delete state.routes[route]
  await saveState(ctx, state)
  const path = ['bindings', route]
  try {
    checkVersion(ctx, view)
    await ctx.get('settings')!.mutate(ns, [
      ...group ? [{ op: 'set' as const, path: ['sync'], value: config }] : [],
      next ? { op: 'set', path, value: next } : { op: 'unset', path },
    ], revision)
  } catch (error) {
    if (/changed since it was read/.test(String(error))) stale()
    throw error
  }
  const actual = readBindings(ctx)[route]
  if (groupFor(settingsView(ctx).config, route) || (next ? actual?.instanceId !== next.instanceId : !!actual)) stale()
  if (state.pendingUnbind) {
    delete state.pendingUnbind
    await saveState(ctx, state)
  }
  const snapshots = await readSnapshotFile(ctx)
  if (snapshots.routes[route]) {
    delete snapshots.routes[route]
    await writeSnapshotFile(ctx, snapshots)
  }
  const prices = await readPriceFile(ctx)
  if (prices.routes[route]) {
    delete prices.routes[route]
    await writePriceFile(ctx, prices)
  }
}

function keyInUse(ctx: HostContext, ref: string): boolean {
  const profiles = effectiveConfig(ctx).providers ?? {}
  return routeIds(ctx).some(id => (profiles[id]?.apiKeyEnv || deriveKeyRef(id)) === ref)
}

// A settings write can fail after taking effect. Only remove our own unchanged
// copy if a fresh directory (including implicit references) shows no users.
async function discardKeyCopy(ctx: HostContext, credentials: CredentialsService,
  ref: string, value: string, created: boolean): Promise<boolean> {
  try {
    const current = await credentials.resolve(ref)
    if (current === undefined) return true
    if (!created || current.value !== value || !llmDescriptor(ctx) || !ctx.get('llm') || keyInUse(ctx, ref)) return false
    await credentials.unset(ref)
    return await credentials.resolve(ref) === undefined
  } catch {
    return false
  }
}

/**
 * Give one custom route its own credential reference. This repairs clones made
 * before cloning generated an independent key: their `apiKeyEnv` still names
 * the source provider's reference, so deleting or re-keying the source breaks
 * them. The current value is copied to the derived reference and the route's
 * `apiKeyEnv` is repointed in one settings write.
 */
export async function separateKey(ctx: HostContext, args: ReviewedVersion & { route?: unknown }): Promise<SeparateKeyResult> {
  return exclusive(ctx, () => separateKeyLocked(ctx, args))
}

async function separateKeyLocked(ctx: HostContext, args: ReviewedVersion & { route?: unknown }): Promise<SeparateKeyResult> {
  const route = typeof args.route === 'string' ? args.route : ''
  const view = checkReviewedVersion(ctx, args)
  if (!routeIdOk(route)) throw new RpcError('models-helper/bad-request', 'route 参数无效')
  if (!isDeclared(ctx, route)) throw new RpcError('models-helper/not-declared', '只有自定义供应商才能拆分密钥引用')
  const settings = ctx.get('settings')
  const llm = llmDescriptor(ctx)
  const credentials = ctx.get('credentials')
  if (settings === undefined || llm === undefined) throw new RpcError('models-helper/unavailable', 'settings 服务不可用')
  if (credentials === undefined) throw new RpcError('models-helper/unavailable', 'credentials 服务不可用')
  const currentRef = apiKeyEnvOf(ctx, route)
  const targetRef = deriveKeyRef(route)
  if (currentRef === targetRef) return { ref: targetRef, copied: false }
  if (keyInUse(ctx, targetRef) || await credentials.resolve(targetRef)) invalid()
  const value = currentRef === undefined ? undefined : await resolveCredential(credentials, currentRef)
  if (currentRef === undefined || value === undefined) {
    throw new RpcError('models-helper/key-missing', `无法读取 ${currentRef ?? '当前'} 的密钥；请先在模型页为这个路由填写 API key`)
  }
  if (view) {
    const group = groupFor(view.config, route)
    if (group) await authorized(ctx, await readState(ctx), group)
  }
  const checkRoute = () => {
    if (view) checkVersion(ctx, view)
    if (llmDescriptor(ctx)?.revision !== llm.revision || !isDeclared(ctx, route) ||
        apiKeyEnvOf(ctx, route) !== currentRef || keyInUse(ctx, targetRef)) stale()
  }
  // Credential rotation is independent of either settings revision.
  if (await resolveCredential(credentials, currentRef) !== value || await credentials.resolve(targetRef)) stale()
  checkRoute()
  let created = false
  try {
    await credentials.set(targetRef, value)
    created = true
    if (await resolveCredential(credentials, targetRef) !== value || await resolveCredential(credentials, currentRef) !== value) stale()
    checkRoute()
    await settings.mutate(LLM_PI_AI_NS, [{ op: 'set', path: ['providers', route, 'apiKeyEnv'], value: targetRef }], llm.revision)
  } catch (error) {
    if (!await discardKeyCopy(ctx, credentials, targetRef, value, created)) {
      throw new RpcError('models-helper/key-copy-partial', '独立密钥可能已写入，请核对路由的密钥引用和凭据')
    }
    if (!created) throw new RpcError('models-helper/key-copy-failed', '复制密钥失败')
    if ((error instanceof RpcError && error.code === 'models-helper/revision') || /changed since it was read/.test(errorText(error))) stale()
    throw new RpcError('models-helper/write-failed', '写入 llm-pi-ai 失败')
  }
  return { ref: targetRef, copied: true }
}

export async function cacheRefresh(ctx: HostContext): Promise<CacheRefreshResult> {
  const dir = cacheDirOf(ctx)
  const reasons: string[] = []
  let online = true
  try {
    const doc = await readModelsDev(dir, { force: true })
    if (!doc.online) { online = false; reasons.push(doc.staleReason ?? 'models.dev 未在线获取') }
  } catch (error) {
    online = false
    reasons.push(errorText(error))
  }
  try {
    const snapshot = await readOpenRouter(dir, { force: true })
    if (!snapshot.online) { online = false; reasons.push(snapshot.staleReason ?? 'OpenRouter 未在线获取') }
  } catch (error) {
    online = false
    reasons.push(errorText(error))
  }
  return {
    cache: await readCacheStatus(ctx),
    online,
    ...reasons.length === 0 ? {} : { staleReason: reasons.join('；') },
  }
}

export async function useDefaultModel(ctx: HostContext, args: DefaultModelUseArgs): Promise<DefaultModelUseResult> {
  const service = ctx.get('agentDefaultModel')
  if (service === undefined) throw new RpcError('models-helper/default-model-unavailable', 'agentDefaultModel 服务不可用')
  if (typeof args.provider !== 'string' || typeof args.model !== 'string') throw new RpcError('models-helper/bad-request', '参数无效')
  await service.saveSelection({
    provider: args.provider,
    model: args.model,
    ...args.reasoningEffort === undefined ? {} : { reasoningEffort: args.reasoningEffort },
  })
  return { applied: true }
}

