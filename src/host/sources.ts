/**
 * Metadata sources: models.dev and OpenRouter's public model list, read
 * through the disk cache and normalized to {@link SourceModel}.
 */
import { cachedFetch } from './cache.ts'

export const MODELS_DEV_URL = 'https://models.dev/api.json'
export const OPENROUTER_BASE = 'https://openrouter.ai/api/v1'
export const OPENROUTER_MODELS_URL = OPENROUTER_BASE + '/models'
export const DEFAULT_MAX_AGE_MS = 6 * 60 * 60 * 1000

/** Wire protocols a pi-ai custom route may declare. */
export type Protocol = 'openai-completions' | 'openai-responses' | 'anthropic-messages' | 'google-generative-ai'

export interface Price {
  input: number
  output: number
  cacheRead?: number
  cacheWrite?: number
  tiers?: { inputTokensAbove: number; input: number; output: number; cacheRead?: number; cacheWrite?: number }[]
}

export interface SourceModel {
  id: string
  name?: string
  family?: string
  vendor?: string
  canonicalId?: string
  /** Legacy display label only. A gateway's owner is not vendor evidence. */
  owner?: string
  tools?: boolean
  nonChat?: boolean
  /** True for Go list rows with a source-declared protocol and endpoint. */
  explicitEndpoint?: boolean
  /** One Go list row can serve multiple transports. Resolve it only for a bound route. */
  goEndpoints?: GoEndpoint[]
  endpointError?: 'unknown-api' | 'sdk-mismatch' | 'url-mismatch'
  protocolUnverified?: boolean
  version?: string
  unconfirmedPrice?: boolean
  api?: Protocol
  baseURL?: string
  /** npm adapter the source names, kept when it maps to no supported protocol. */
  npm?: string
  contextWindow?: number
  maxTokens?: number
  input?: ('text' | 'image')[]
  reasoning?: { supported: boolean; kind?: 'effort' | 'toggle' | 'budget'; efforts?: string[] }
  cost?: Price
  releaseDate?: string
  status?: string
  /** Only use gateway evidence where the exact template speaks another protocol. */
  gatewayOnly?: boolean
  /** OpenRouter: endpoints the model accepts (e.g. `/api/v1/messages`). */
  endpoints?: string[]
}

interface GoEndpoint {
  api: Protocol
  baseURL?: string
  tools?: boolean
  reasoning?: SourceModel['reasoning']
}

export interface SourceSnapshot {
  models: SourceModel[]
  fetchedAt: number
  /** True when this call revalidated the document online. */
  online: boolean
  staleReason?: string
}

const NPM_PROTOCOL: Record<string, Protocol> = {
  '@ai-sdk/openai-compatible': 'openai-completions',
  '@ai-sdk/openai': 'openai-responses',
  '@ai-sdk/anthropic': 'anthropic-messages',
  '@ai-sdk/google': 'google-generative-ai',
  '@openrouter/ai-sdk-provider': 'openai-completions',
}

/** Map a models.dev npm adapter name to a pi-ai protocol. */
export function protocolOfNpm(npm: string | undefined): Protocol | undefined {
  return npm === undefined ? undefined : NPM_PROTOCOL[npm]
}

/**
 * Normalize a base URL for a protocol: Anthropic Messages SDKs append
 * `/v1/messages`, so a trailing `/v1` is dropped; trailing slashes always are.
 */
export function normalizeBaseURL(api: Protocol | undefined, url: string | undefined): string | undefined {
  if (url === undefined) return undefined
  let out = url.replace(/\/+$/, '')
  if (api === 'anthropic-messages') out = out.replace(/\/v1$/, '')
  return out
}

function positiveInt(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : undefined
}

function finite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined
}

function modalities(list: unknown): ('text' | 'image')[] | undefined {
  if (!Array.isArray(list)) return undefined
  const out = (['text', 'image'] as const).filter(kind => list.includes(kind))
  return out.length > 0 ? [...out] : undefined
}

// ---------------------------------------------------------------------------
// models.dev
// ---------------------------------------------------------------------------

interface ModelsDevCost {
  input?: number
  output?: number
  cache_read?: number
  cache_write?: number
  tiers?: { input?: number; output?: number; cache_read?: number; cache_write?: number; tier?: { type?: string; size?: number } }[]
}

interface ModelsDevModel {
  id: string
  version?: string
  name?: string
  family?: string
  reasoning?: boolean
  reasoning_options?: { type: string; values?: string[] }[]
  modalities?: { input?: string[]; output?: string[] }
  limit?: { context?: number; output?: number }
  cost?: ModelsDevCost
  provider?: { npm?: string; api?: string }
  release_date?: string
  status?: string
  tool_call?: boolean
  type?: string
}

interface ModelsDevProvider {
  id: string
  name?: string
  npm?: string
  api?: string
  env?: string[]
  models: Record<string, ModelsDevModel>
}

function modelsDevPrice(cost: ModelsDevCost | undefined): Price | undefined {
  const input = finite(cost?.input)
  const output = finite(cost?.output)
  if (input === undefined || output === undefined) return undefined
  const tiers = (cost?.tiers ?? []).flatMap((tier) => {
    const above = positiveInt(tier.tier?.size)
    const tin = finite(tier.input)
    const tout = finite(tier.output)
    if (tier.tier?.type !== 'context' || above === undefined || tin === undefined || tout === undefined) return []
    return [{
      inputTokensAbove: above,
      input: tin,
      output: tout,
      ...finite(tier.cache_read) === undefined ? {} : { cacheRead: finite(tier.cache_read) },
      ...finite(tier.cache_write) === undefined ? {} : { cacheWrite: finite(tier.cache_write) },
    }]
  })
  return {
    input,
    output,
    ...finite(cost?.cache_read) === undefined ? {} : { cacheRead: finite(cost?.cache_read) },
    ...finite(cost?.cache_write) === undefined ? {} : { cacheWrite: finite(cost?.cache_write) },
    ...tiers.length > 0 ? { tiers } : {},
  }
}

function modelsDevReasoning(model: ModelsDevModel): SourceModel['reasoning'] {
  if (model.reasoning !== true) return { supported: false }
  const options = model.reasoning_options ?? []
  const effort = options.find(option => option.type === 'effort')
  if (effort !== undefined) return { supported: true, kind: 'effort', efforts: [...effort.values ?? []] }
  if (options.some(option => option.type === 'budget_tokens')) return { supported: true, kind: 'budget' }
  if (options.some(option => option.type === 'toggle')) return { supported: true, kind: 'toggle' }
  return { supported: true }
}

/** Normalize one models.dev provider. */
export function normalizeModelsDevProvider(provider: ModelsDevProvider, catalog = false): SourceModel[] {
  return Object.values(provider.models).flatMap((model) => {
    // Clone and bind suggestions retain their legacy filter. A catalog must
    // retain presence independently of whether pi-ai can use this model.
    const nonChat = model.type !== undefined && model.type !== 'chat'
    const tools = typeof model.tool_call === 'boolean' ? model.tool_call : undefined
    if (!catalog && (nonChat || tools === false)) return []
    const npm = model.provider?.npm ?? provider.npm
    const api = protocolOfNpm(npm)
    const baseURL = normalizeBaseURL(api, model.provider?.api ?? provider.api)
    const cost = modelsDevPrice(model.cost)
    const out: SourceModel = {
      id: model.id,
      ...catalog ? { tools, nonChat } : {},
      ...typeof model.version === 'string' ? { version: model.version } : {},
      ...cost === undefined && model.cost ? { unconfirmedPrice: true } : {},
      ...model.name === undefined ? {} : { name: model.name },
      ...model.family === undefined ? {} : { family: model.family },
      ...api === undefined ? {} : { api },
      ...baseURL === undefined ? {} : { baseURL },
      ...api === undefined && npm !== undefined ? { npm } : {},
      ...positiveInt(model.limit?.context) === undefined ? {} : { contextWindow: positiveInt(model.limit?.context) },
      ...positiveInt(model.limit?.output) === undefined ? {} : { maxTokens: positiveInt(model.limit?.output) },
      ...modalities(model.modalities?.input) === undefined ? {} : { input: modalities(model.modalities?.input) },
      ...model.reasoning === undefined ? {} : { reasoning: modelsDevReasoning(model) },
      ...cost === undefined ? {} : { cost },
      ...model.release_date === undefined ? {} : { releaseDate: model.release_date },
      ...model.status === undefined ? {} : { status: model.status },
    }
    return [out]
  })
}

export interface ModelsDevDocument {
  providerIds: string[]
  provider(id: string): { name?: string; env?: string[]; api?: string; models: SourceModel[] } | undefined
  fetchedAt: number
  online: boolean
  /** When the online read failed and a cached copy answered instead. */
  staleReason?: string
  /** When the server was last asked successfully, including 304. */
  checkedAt: number
}

/**
 * Read models.dev. The returned document holds only the parsed object for the
 * duration of the caller's use; callers extract providers and drop it.
 */
export async function readModelsDev(cacheDir: string, options: { force?: boolean; maxAgeMs?: number; signal?: AbortSignal; catalog?: boolean } = {}): Promise<ModelsDevDocument> {
  const doc = await cachedFetch(cacheDir, 'models-dev.json', MODELS_DEV_URL, options.maxAgeMs ?? DEFAULT_MAX_AGE_MS, options.force, options.signal)
  const parsed = completeDocument(doc.text) as Record<string, ModelsDevProvider>
  return {
    providerIds: Object.keys(parsed),
    provider: (id) => {
      const provider = parsed[id]
      if (provider === undefined) return undefined
      return {
        ...provider.name === undefined ? {} : { name: provider.name },
        ...provider.env === undefined ? {} : { env: provider.env },
        ...provider.api === undefined ? {} : { api: provider.api },
        models: normalizeModelsDevProvider(provider, options.catalog),
      }
    },
    fetchedAt: doc.fetchedAt,
    online: doc.online,
    checkedAt: Date.now(),
    ...doc.staleReason === undefined ? {} : { staleReason: doc.staleReason },
  }
}

// ---------------------------------------------------------------------------
// OpenRouter
// ---------------------------------------------------------------------------

interface OpenRouterModel {
  id: string
  name?: string
  context_length?: number
  architecture?: { input_modalities?: string[]; output_modalities?: string[] }
  pricing?: Record<string, string | undefined>
  top_provider?: { context_length?: number | null; max_completion_tokens?: number | null }
  supported_parameters?: string[]
  endpoints?: string[]
  created?: number
}

function perMillion(value: string | undefined): number | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined
  const n = Number(value)
  // OpenRouter uses -1 for "variable" pricing (routers); treat as unknown.
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 1e6 * 1e6) / 1e6 : undefined
}

/** Normalize OpenRouter `/api/v1/models` entries. */
export function normalizeOpenRouter(data: OpenRouterModel[], catalog = false): SourceModel[] {
  return data.flatMap((model) => {
    const params = Array.isArray(model.supported_parameters) ? model.supported_parameters : undefined
    const tools = params?.includes('tools')
    const outputTypes = model.architecture?.output_modalities
    const nonChat = outputTypes !== undefined && !outputTypes.includes('text')
    if (!catalog && (!tools || nonChat)) return []
    // OpenRouter documents a common chat gateway and optional per-model
    // endpoints. An explicit list wins over the legacy chat default.
    const endpoints = model.endpoints === undefined ? undefined :
      Array.isArray(model.endpoints) && model.endpoints.every(e => typeof e === 'string') ? model.endpoints : []
    const api = !endpoints || endpoints.includes('/api/v1/chat/completions') ? 'openai-completions'
      : endpoints.includes('/api/v1/messages') ? 'anthropic-messages' : undefined
    const input = perMillion(model.pricing?.prompt)
    const output = perMillion(model.pricing?.completion)
    const cacheRead = perMillion(model.pricing?.input_cache_read)
    const cacheWrite = perMillion(model.pricing?.input_cache_write)
    const contextWindow = positiveInt(model.top_provider?.context_length ?? undefined) ?? positiveInt(model.context_length)
    const maxTokens = positiveInt(model.top_provider?.max_completion_tokens ?? undefined)
    const out: SourceModel = {
      id: model.id,
      ...model.name === undefined ? {} : { name: model.name },
      api,
      ...catalog ? { tools, nonChat } : {},
      ...model.pricing && (input === undefined || output === undefined) ? { unconfirmedPrice: true } : {},
      baseURL: normalizeBaseURL(api, OPENROUTER_BASE),
      ...contextWindow === undefined ? {} : { contextWindow },
      ...maxTokens === undefined ? {} : { maxTokens },
      ...modalities(model.architecture?.input_modalities) === undefined ? {} : { input: modalities(model.architecture?.input_modalities) },
      reasoning: !params ? undefined : params.includes('reasoning') || params.includes('reasoning_effort')
        ? { supported: true, kind: 'effort' }
        : { supported: false },
      ...input === undefined || output === undefined ? {} : {
        cost: {
          input,
          output,
          ...cacheRead === undefined ? {} : { cacheRead },
          ...cacheWrite === undefined ? {} : { cacheWrite },
        },
      },
      ...model.created === undefined ? {} : { releaseDate: new Date(model.created * 1000).toISOString().slice(0, 10) },
      ...endpoints === undefined ? {} : { endpoints: [...endpoints] },
    }
    return [out]
  })
}

export async function readOpenRouter(cacheDir: string, options: { force?: boolean; maxAgeMs?: number; signal?: AbortSignal; catalog?: boolean } = {}): Promise<SourceSnapshot> {
  const doc = await cachedFetch(cacheDir, 'openrouter-models.json', OPENROUTER_MODELS_URL, options.maxAgeMs ?? DEFAULT_MAX_AGE_MS, options.force, options.signal)
  const parsed = completeDocument(doc.text) as { data?: OpenRouterModel[] }
  if (!Array.isArray(parsed.data)) throw new Error('OpenRouter model list has no data array')
  return {
    models: normalizeOpenRouter(parsed.data, options.catalog),
    fetchedAt: doc.fetchedAt,
    online: doc.online,
    ...doc.staleReason === undefined ? {} : { staleReason: doc.staleReason },
  }
}

export function completeDocument(text: string): Record<string, unknown> {
  const doc = JSON.parse(text)
  if (!doc || typeof doc !== 'object' || Array.isArray(doc) || doc.has_more || doc.hasMore ||
      doc.next || doc.next_cursor || doc.nextPageToken || doc.next_page_token || doc.next_page ||
      doc.pagination?.next || doc.pagination?.has_more || doc.links?.next ||
      (Array.isArray(doc.data) && [doc.total, doc.total_count, doc.pagination?.total].some(n => n > doc.data.length))) {
    throw new Error('incomplete')
  }
  return doc
}

// https://opencode.ai/docs/console/api/models/ — the same fixed endpoint
// lists public or workspace-visible models depending on authentication.
export const GO_MODELS_URL = 'https://opencode.ai/inference/go/v1/models'

const goProtocols = new Map<string, Protocol>([
  ['chat-completions', 'openai-completions'], ['responses', 'openai-responses'],
  ['messages', 'anthropic-messages'], ['generate-content', 'google-generative-ai'],
])

/** Only these protocol/URL pairs have been verified against the Go templates. */
export const GO_BASES: Record<Protocol, string> = {
  'openai-completions': 'https://opencode.ai/inference/go/openai/v1',
  'openai-responses': 'https://opencode.ai/inference/go/openai/v1',
  'anthropic-messages': 'https://opencode.ai/inference/go/anthropic',
  'google-generative-ai': 'https://opencode.ai/inference/go/google/v1beta',
}

function goTools(...flags: unknown[]) {
  return flags.includes(false) ? false : flags.includes(true) ? true : undefined
}

interface GoApiEntry {
  base_url?: string
  sdk?: { aisdk?: string }
  capabilities?: {
    tools?: { supported?: boolean }
    reasoning?: { supported?: boolean; effort?: string[] }
  }
}

function goTransports(entries: Record<string, GoApiEntry> | undefined, model: SourceModel): Partial<SourceModel> {
  if (!entries || !Object.keys(entries).length) return { explicitEndpoint: false }
  const goEndpoints: GoEndpoint[] = []
  for (const [name, endpoint] of Object.entries(entries)) {
    // Interactions and Generate Content share a URL but use different protocols.
    if (['interactions', 'embeddings', 'systemone'].includes(name)) continue
    const api = goProtocols.get(name)
    if (!api) return { endpointError: 'unknown-api' }
    const sdk = endpoint?.sdk?.aisdk
    if (sdk !== undefined && protocolOfNpm(sdk) !== api) return { endpointError: 'sdk-mismatch' }
    const baseURL = typeof endpoint?.base_url === 'string' ? normalizeBaseURL(api, endpoint.base_url) : undefined
    if (baseURL !== undefined && baseURL !== GO_BASES[api]) return { endpointError: 'url-mismatch' }
    const caps = endpoint?.capabilities
    const tools = goTools(model.tools, caps?.tools?.supported)
    const effort = caps?.reasoning?.effort
    const supported = caps?.reasoning?.supported
    let reasoning = model.reasoning
    if (supported === false) reasoning = { supported: false }
    else if (supported === true && !reasoning) reasoning = { supported: true }
    if (reasoning?.supported && Array.isArray(effort)) {
      reasoning = { supported: true, kind: 'effort', efforts: effort.filter(v => typeof v === 'string') }
    }
    goEndpoints.push({ api, baseURL, tools, reasoning })
  }
  // Preserve the legacy single-transport shape without choosing a default
  // from enumeration order or recommended_api for a multi-transport row.
  const only = goEndpoints.length === 1 ? goEndpoints[0] : undefined
  return { goEndpoints, ...only, explicitEndpoint: !!only?.baseURL }
}

export function normalizeGo(text: string): SourceModel[] {
  const { data } = completeDocument(text)
  if (!Array.isArray(data)) throw new Error('incomplete')
  // Inference list items use the models.dev v2 protocol map. Never use an
  // advertised URL as a destination for the catalog request or its headers.
  return data.flatMap<SourceModel>(item => {
    // Non-chat IDs are still evidence against removal of a configured ID.
    if (item.type && item.type !== 'chat') return [{ id: item.id, nonChat: true }]
    const cost = item.cost?.text
    const input = item.modalities?.input
    const capabilities = item.capabilities
    const tools = goTools(capabilities?.tools?.supported, capabilities?.tool_call, item.tool_call)
    const reasoning = capabilities?.reasoning
    const supported = typeof reasoning === 'boolean' ? reasoning : reasoning?.supported ?? item.reasoning
    const effort = reasoning?.effort
    const canonicalId = typeof item.canonical_id === 'string' && !/^opencode(-go)?\//i.test(item.canonical_id) &&
      /^[a-zA-Z0-9][a-zA-Z0-9._-]*\/[^\s/]+$/.test(item.canonical_id) ? item.canonical_id : undefined
    const vendor = canonicalId?.split('/')[0]
    const owner = typeof item.owned_by === 'string' && !/^opencode(-go)?$/i.test(item.owned_by)
      ? item.owned_by : undefined
    const model = {
      ...item, reasoning: typeof supported === 'boolean' ? supported : undefined,
      reasoning_options: Array.isArray(effort) ? [{ type: 'effort', values: effort.filter(v => typeof v === 'string') }]
        : item.reasoning_options,
      // Keep known non-tool models visible for diagnostics, including those
      // already configured. Eligibility is evaluated separately from presence.
      tool_call: undefined,
      modalities: { input: Array.isArray(input) ? input.map(v => typeof v === 'string' && v.startsWith('image/') ? 'image' : v) : [] },
      cost: !cost ? item.cost : item.cost.multipliers?.length ? undefined : {
        input: cost.input?.price, output: cost.output?.price, cache_read: cost.input?.cache?.read, cache_write: cost.input?.cache?.write,
      },
      provider: undefined,
    }
    return normalizeModelsDevProvider({ id: 'opencode-go', models: { model } }).map(m => ({
      ...m, unconfirmedPrice: !!item.cost && !m.cost, tools, owner, canonicalId, vendor,
      ...goTransports(item.api, { ...m, tools }),
    }))
  })
}
