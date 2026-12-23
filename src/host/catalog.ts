import { join } from 'node:path'
import type { HostContext } from './dsh.ts'
import type { Binding } from './domain.ts'
import type { CatalogAccess, CatalogInfo } from '../shared/updates.ts'
import { GO_BASES, GO_MODELS_URL, OPENROUTER_BASE, normalizeBaseURL, normalizeGo, readModelsDev, readOpenRouter, type SourceModel } from './sources.ts'
import { readFile, rm } from 'node:fs/promises'
import { dataDir, writeJson } from './store.ts'
import { digest, safeId, type Group } from './state.ts'
import type { PiAiModel, TemplateCatalog } from './pi-ai.ts'

export interface Observation {
  models: SourceModel[]
  fetchedAt: number
  online: boolean
  staleReason?: string
  noStore?: boolean
}
export function scopeOf(binding: Binding, group?: Group) {
  const access = group?.access ?? 'binding'
  const doc = digest([1, group?.generation ?? binding.instanceId ?? binding.route, access, binding.source,
    access === 'binding' ? null : GO_MODELS_URL])
  const policy = group?.policy
  const filter = policy && ['subscribe', 'follow'].includes(policy.mode)
    ? [policy.mode, policy.vendor, policy.family, policy.capability, policy.additions ?? 'notify'] : null
  const sourceScope = digest([doc, binding.route, binding.template, binding.api, binding.baseURL, filter])
  return { access, doc, sourceScope }
}

const cacheVersion = 4 // v3 cannot attest to the complete set of transports.
interface GoCache { etag?: string; modified?: string; models: SourceModel[]; fetchedAt: number }
async function readGoCache(path: string): Promise<GoCache | undefined> {
  try {
    const cached = JSON.parse(await readFile(path, 'utf8'))
    if (cached.version === cacheVersion && Array.isArray(cached.models) && cached.models.length &&
        Number.isFinite(cached.fetchedAt)) return cached
  } catch { /* no usable conditional cache */ }
}

// A side-by-side public lookup never falls back to the working account list.
export async function cachedPublic(ctx: HostContext, binding: Binding, group: Group) {
  const { access, doc } = scopeOf(binding, group)
  if (access !== 'go-public') return
  return readGoCache(join(dataDir(ctx), 'cache', doc, 'go.json'))
}

async function download(ctx: HostContext, binding: Binding, access: CatalogAccess, doc: string,
  key: string | undefined, signal: AbortSignal): Promise<Observation> {
  const dir = join(dataDir(ctx), 'cache', doc)
  if (access === 'binding') {
    if (binding.source.kind === 'openrouter') return readOpenRouter(dir, { force: true, signal, catalog: true })
    const source = await readModelsDev(dir, { force: true, signal, catalog: true })
    return { models: source.provider(binding.source.provider)?.models ?? [], online: source.online,
      fetchedAt: source.fetchedAt, staleReason: source.staleReason }
  }
  if (access !== 'go-public' && (access !== 'go-account' || !key)) throw new Error('unauthorized')
  const headers: Record<string, string> = { accept: 'application/json', 'user-agent': 'dsh-models-helper' }
  if (access === 'go-account') headers.authorization = 'Bearer ' + key
  const path = join(dir, 'go.json')
  const previous = await readGoCache(path)
  if (previous?.etag) headers['if-none-match'] = previous.etag
  if (previous?.modified) headers['if-modified-since'] = previous.modified
  signal.throwIfAborted()
  const response = await fetch(GO_MODELS_URL, {
    headers, redirect: 'error', credentials: 'omit', signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]),
  })
  const noStore = /no-store/i.test(response.headers.get('cache-control') ?? '')
  if (response.status === 304 && previous) {
    if (noStore) await rm(path, { force: true })
    return { models: previous.models, fetchedAt: previous.fetchedAt, online: true, noStore }
  }
  if (response.status !== 200) throw new Error('HTTP ' + response.status)
  if (/rel="?next/i.test(response.headers.get('link') ?? '')) throw new Error('incomplete')
  const models = normalizeGo(await response.text())
  signal.throwIfAborted()
  const fetchedAt = Date.now()
  if (noStore) await rm(path, { force: true })
  else if (models.length && models.every(m => safeId(m.id))) {
    await writeJson(path, { version: cacheVersion, models, fetchedAt, etag: response.headers.get('etag'), modified: response.headers.get('last-modified') })
  }
  return { models, fetchedAt, online: true, noStore }
}

// One parser at a time, one download per scope. Each waiter owns only its
// own cancellation; stopping a timer must not abort a concurrent manual check.
interface Inflight { result: Promise<Observation>; controller: AbortController; users: number }
const running = new Map<string, Inflight>()
let queue = Promise.resolve()

/** Unbinding revokes the entire shared request, including queued downloads. */
export function cancelCatalog(ctx: HostContext, binding: Binding, group?: Group) {
  const { doc } = scopeOf(binding, group)
  running.get(join(dataDir(ctx), doc))?.controller.abort()
  if (group?.access === 'go-account') {
    const scope = scopeOf(binding, { ...group, access: 'go-public' })
    running.get(join(dataDir(ctx), scope.doc))?.controller.abort()
  }
}
export async function fetchCatalog(ctx: HostContext, binding: Binding, group: Group | undefined,
  authorize: () => Promise<string | undefined>, signal: AbortSignal): Promise<Observation> {
  const { access, doc } = scopeOf(binding, group)
  const id = join(dataDir(ctx), doc)
  signal.throwIfAborted()
  let task = running.get(id)
  if (!task || task.controller.signal.aborted) {
    const controller = new AbortController()
    const result = queue.then(async () => {
      controller.signal.throwIfAborted()
      const key = await authorize()
      controller.signal.throwIfAborted()
      return download(ctx, binding, access, doc, key, controller.signal)
    }).finally(() => { if (running.get(id)?.controller === controller) running.delete(id) })
    queue = result.then(() => {}, () => {})
    task = { result, users: 0, controller }
    running.set(id, task)
  }
  task.users++
  const stopped = AbortSignal.any([signal, task.controller.signal])
  let cancel!: () => void
  const abort = new Promise<never>((_, reject) => {
    cancel = () => reject(stopped.reason)
    stopped.addEventListener('abort', cancel, { once: true })
  })
  try { return await Promise.race([task.result, abort]) }
  finally {
    stopped.removeEventListener('abort', cancel)
    if (--task.users === 0 && signal.aborted) task.controller.abort()
  }
}

function chatOrMessages(api: string) {
  return api === 'openai-completions' || api === 'anthropic-messages'
}

// models.dev reports a single Go adapter. Without a separately authorized
// Go list, neither that choice nor the installed template proves exclusivity.
function unverifiedGoPair(binding: Binding, model: SourceModel, exact?: PiAiModel) {
  if (binding.template !== 'opencode-go' || binding.source.kind !== 'models-dev' ||
      binding.source.provider !== 'opencode-go' || !exact || !model.api || model.api === exact.api) return false
  return chatOrMessages(model.api) && chatOrMessages(exact.api) &&
    (binding.api === model.api || binding.api === exact.api) &&
    normalizeBaseURL(binding.api, binding.baseURL) === GO_BASES[binding.api] &&
    model.baseURL === GO_BASES[model.api] && normalizeBaseURL(exact.api, exact.baseUrl) === GO_BASES[exact.api]
}

export function matchCatalog(obs: Observation, binding: Binding, catalog: TemplateCatalog, go: boolean,
  configured: ReadonlySet<string> = new Set()) {
  const { template, api, baseURL } = binding
  const target = normalizeBaseURL(api, baseURL)
  const templates = catalog.models(template).filter(m =>
    m.api === api && (!m.baseUrl || normalizeBaseURL(api, m.baseUrl) === target))
  if (!templates.length) throw new Error('template-missing')
  const templateIds = new Set(templates.map(m => m.id))
  const gateway = !go && template === 'openrouter' &&
    (binding.source.kind === 'openrouter' || binding.source.provider === 'openrouter') &&
    target === normalizeBaseURL(api, OPENROUTER_BASE)
  const ids = new Set<string>()
  const issues: NonNullable<CatalogInfo['issues']> = []
  const source: SourceModel[] = []
  for (let model of obs.models) {
    const { id } = model
    if (!safeId(id)) throw new Error('source-conflict')
    if (ids.has(id) || [model.name, model.family, model.vendor, model.owner, model.canonicalId, model.version, model.releaseDate]
      .some(v => v !== undefined && !safeId(v))) {
      issues.push({ modelId: id, reason: 'source-conflict', detail: ids.has(id) ? 'duplicate-id' : 'invalid-metadata' })
      continue
    }
    ids.add(id)
    const exact = catalog.findModel(template, id)
    if (model.nonChat && !configured.has(id) && !model.api && (go || (!gateway && !templateIds.has(id)))) continue
    if (go && model.endpointError) {
      issues.push({ modelId: id, reason: 'source-conflict', detail: model.endpointError })
      continue
    }
    if (go && model.goEndpoints) {
      const endpoint = model.goEndpoints.find(e => e.api === api)
      if (!endpoint) {
        if (configured.has(id) || (model.goEndpoints.length && templateIds.has(id))) {
          issues.push({ modelId: id, reason: 'source-conflict', detail: 'protocol-switch' })
        }
        continue
      }
      // This observation is shared by the other routes. Never mutate it.
      model = { ...model, ...endpoint, explicitEndpoint: !!endpoint.baseURL }
    } else if (!go && unverifiedGoPair(binding, model, exact)) {
      issues.push({ modelId: id, reason: 'protocol-unverified', detail: 'template-mismatch' })
      source.push({ id, name: model.name, protocolUnverified: true })
      continue
    }
    // Batch models can report text and tools. Only the explicit endpoint
    // list can distinguish them from an incomplete Chat entry.
    if (gateway && binding.source.kind === 'openrouter' && !model.api && model.endpoints?.length &&
        model.endpoints.every(e => e === '/api/v1/responses' || e === '/api/v1/completions' || e === '/api/v1/batches')) {
      if (configured.has(id) || (templateIds.has(id) && !model.endpoints.every(e => e === '/api/v1/batches'))) {
        issues.push({ modelId: id, reason: 'source-conflict', detail: 'protocol-switch' })
      }
      continue
    }
    const messages = gateway && api === 'anthropic-messages' && binding.source.kind === 'openrouter' &&
      model.endpoints?.includes('/api/v1/messages')
    const protocol = messages ? api : model.api ?? (go ? exact?.api : undefined)
    const url = model.baseURL ?? (go && exact?.api === protocol ? exact?.baseUrl : undefined)
    if ((go || gateway) && (!protocol || !url)) {
      issues.push({ modelId: id, reason: 'incomplete', detail: model.endpoints?.length ? 'unknown-api' : 'missing-endpoint' })
      continue
    }
    if (protocol !== api || normalizeBaseURL(api, url) !== target) {
      // A different group can be skipped, but switching a configured ID to
      // another endpoint is not evidence that the model was removed.
      if (configured.has(id) || templateIds.has(id) || ((go || gateway) && protocol === api)) {
        issues.push({ modelId: id, reason: 'source-conflict', detail: protocol === api ? 'url-mismatch' : 'protocol-switch' })
      }
      continue
    }
    // The installed template chooses one transport for a model.
    // A different documented gateway transport can still serve that ID, but
    // contributes no evidence about the other transport's compat or efforts.
    if (exact && exact.api === protocol && !templateIds.has(id)) {
      issues.push({ modelId: id, reason: 'source-conflict', detail: 'url-mismatch' })
      continue
    }
    if (exact && exact.api !== protocol) {
      const verifiedGo = go && template === 'opencode-go' && model.explicitEndpoint && model.goEndpoints?.some(e =>
        e.api === exact.api && e.baseURL && e.baseURL === normalizeBaseURL(e.api, exact.baseUrl))
      const verifiedRouter = gateway && chatOrMessages(api) && chatOrMessages(exact.api) &&
        (!exact.baseUrl || normalizeBaseURL(exact.api, exact.baseUrl) === normalizeBaseURL(exact.api, OPENROUTER_BASE))
      if (!verifiedGo && !verifiedRouter) {
        issues.push({ modelId: id, reason: 'source-conflict', detail: 'template-mismatch' })
        continue
      }
      source.push({ ...model, api, gatewayOnly: true })
    } else source.push({ ...model, api })
  }
  if (!source.length && !issues.length) throw new Error('empty')
  const rejected = new Set(issues.filter(i => i.reason !== 'protocol-unverified').map(i => i.modelId))
  return { source: source.filter(m => !rejected.has(m.id)), templates, issues }
}
