import { link, mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import type { CatalogAccess, CatalogView, HistoryEntry, Ignore, ModelRef, Policy, ReviewedVersion } from '../shared/updates.ts'
import type { HostContext } from './dsh.ts'
import type { ModelFields } from './domain.ts'
import { dataDir, descriptor, llmDescriptor, selfNamespace, writeJson } from './store.ts'
import { RpcError } from './rpc.ts'

export interface Group {
  groupId: string
  name: string
  members: { routeId: string; identity: string }[]
  policy: Policy
  access: CatalogAccess
  generation: string
  ignores: Ignore[]
  mappings: ModelRef[]
}
export interface SyncConfig {
  version: 1
  migrated: boolean
  groups: Group[]
  enabled: boolean
  intervalHours: number
}
export interface RouteState {
  epoch: string
  identity: string
  legacyBlocked?: boolean
  owned: Record<string, ModelFields>
  configured: string[]
  deleted: string[]
  seen: Record<string, string>
  pending: string[]
  size?: number
  sourceScope?: string
  catalog?: CatalogView
  /** Projected source fields, only for configured/subscribed IDs. Never a write plan. */
  review?: {
    observation: string
    sourceScope: string
    validatedAt: string
    models: Record<string, ModelFields | null>
  }
  writtenAt?: string
  validatedAt?: string
}
export type JournalItem = HistoryEntry['items'][number] & {
  epoch: string
  identity: string
  before?: unknown
  after?: unknown
  previousOwner?: unknown
  /** An empty object explicitly restores an unowned value after JSON round-trip. */
  restore?: { owner?: unknown }
}
export type Journal = Omit<HistoryEntry, 'items'> & { items: JournalItem[] }
export interface LocalState {
  authority?: string
  /** Only the old config digest survives a crash, never a revoked verifier. */
  pendingUnbind?: { before: string; generation: string }
  version: 1
  routes: Record<string, RouteState>
  detached: string[]
  history: Journal[]
  timers: Record<string, { success?: number; failures: number; next: number }>
  // Random generations identify scopes. Verifiers only detect credential rotation.
  verifiers: Record<string, string>
}

export function digest(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value, (_, part) =>
    part && typeof part === 'object' && !Array.isArray(part)
      ? Object.fromEntries(Object.keys(part).sort().map(k => [k, part[k]])) : part)).digest('hex')
}
export function invalid(): never {
  throw new RpcError('models-helper/bad-request', '参数无效')
}
export function stale(): never {
  throw new RpcError('models-helper/revision', '配置或授权已变化，请重新检查')
}
export function safeId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 500 &&
    !Object.hasOwn(Object.prototype, value) && !/[\x00-\x1f]/.test(value)
}
export function settingsView(ctx: HostContext) {
  const ns = selfNamespace(ctx)
  const row = ns && descriptor(ctx, ns)
  if (!row || !ns) throw new RpcError('models-helper/unavailable', '插件设置不可用')
  const raw = (row.value as { sync?: Partial<SyncConfig> }).sync ?? {}
  if (raw.version !== undefined && raw.version !== 1) invalid()
  const config: SyncConfig = {
    version: 1, groups: [], enabled: false, intervalHours: 24, migrated: false, ...structuredClone(raw),
  }
  if (!Array.isArray(config.groups) || !Number.isInteger(config.intervalHours) ||
      config.intervalHours < 1 || config.intervalHours > 720 || typeof config.enabled !== 'boolean') invalid()
  const routes = new Set<string>()
  for (const group of config.groups) {
    if (!safeId(group.groupId) || !safeId(group.generation) || !Array.isArray(group.members)) invalid()
    for (const member of group.members) {
      if (!safeId(member.routeId) || routes.has(member.routeId)) invalid()
      routes.add(member.routeId)
    }
  }
  return { ns, config, revision: row.revision, llmRevision: llmDescriptor(ctx)?.revision ?? -1 }
}
export function checkVersion(ctx: HostContext, expected: { revision: number; llmRevision: number }) {
  const view = settingsView(ctx)
  if (view.revision !== expected.revision || view.llmRevision !== expected.llmRevision) stale()
  return view
}
export function checkReviewedVersion(ctx: HostContext, { revision, llmRevision }: ReviewedVersion) {
  if (revision === undefined && llmRevision === undefined) return
  if (revision === undefined || llmRevision === undefined) invalid()
  return checkVersion(ctx, { revision, llmRevision })
}
export function groupFor(config: SyncConfig, route: string): Group | undefined {
  return config.groups.find(group => group.members.some(member => member.routeId === route))
}
export function emptyRoute(identity: string): RouteState {
  return { epoch: randomUUID(), identity, owned: {}, configured: [], deleted: [], seen: {}, pending: [] }
}
export async function readState(ctx: HostContext): Promise<LocalState> {
  try {
    const state = JSON.parse(await readFile(join(dataDir(ctx), 'state.json'), 'utf8')) as LocalState
    if (state.version !== 1 || !state.routes || !Array.isArray(state.history) || !state.timers ||
        !state.verifiers || !Array.isArray(state.detached)) invalid()
    for (const route of Object.values(state.routes)) {
      if (!route.epoch || !route.identity || !route.owned || !route.seen || !Array.isArray(route.configured) ||
          !Array.isArray(route.deleted) || !Array.isArray(route.pending)) invalid()
      const review = route.review
      if (review !== undefined && (!review || !safeId(review.observation) || !safeId(review.sourceScope) ||
          !safeId(review.validatedAt) || !review.models || typeof review.models !== 'object' || Array.isArray(review.models) ||
          !Object.entries(review.models).every(([id, fields]) => safeId(id) &&
            (fields === null || (typeof fields === 'object' && !Array.isArray(fields)))))) invalid()
    }
    if (!state.history.every(batch => safeId(batch.batchId) && Array.isArray(batch.items))) invalid()
    if (state.pendingUnbind) {
      // A crash may leave the old settings document in place. Only its
      // unaffected groups still have verifiers. Never replay the settings edit.
      const { before, generation } = state.pendingUnbind
      if (!state.verifiers[generation] && digest(settingsView(ctx).config) === before) state.authority = before
      delete state.pendingUnbind
    }
    return state
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw new RpcError('models-helper/unavailable', '本地数据不可用，请检查数据版本')
    return { version: 1, routes: {}, detached: [], history: [], timers: {}, verifiers: {} }
  }
}
export function saveState(ctx: HostContext, state: LocalState): Promise<void> {
  return writeJson(join(dataDir(ctx), 'state.json'), state)
}

// Publish an already populated file atomically. A live process, an unknown
// owner or an unsupported filesystem always wins over a second writer.
export async function lease(ctx: HostContext, name: string): Promise<(() => Promise<void>) | undefined> {
  const dir = dataDir(ctx)
  await mkdir(dir, { recursive: true })
  const file = join(dir, name + '.lock')
  const token = process.pid + '-' + randomUUID()
  const tmp = file + '.' + token
  await writeFile(tmp, token, { flag: 'wx', mode: 0o600 })
  try {
    try { await link(tmp, file) }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
      const owner = await readFile(file, 'utf8').catch(() => '')
      const pid = Number(owner.split('-')[0])
      if (!Number.isSafeInteger(pid) || pid <= 0) return
      try { process.kill(pid, 0); return }
      catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ESRCH') return }
      // Serialize contenders reclaiming the same dead owner.
      const guard = file + '.reap'
      try { await link(tmp, guard) } catch { return }
      try {
        if (await readFile(file, 'utf8').catch(() => '') !== owner) return
        await unlink(file)
        try { await link(tmp, file) } catch { return }
      } finally { await unlink(guard) }
    }
    return async () => { if (await readFile(file, 'utf8') === token) await unlink(file) }
  } finally { await unlink(tmp) }
}

const queues = new Map<string, Promise<void>>()
export async function exclusive<T>(ctx: HostContext, action: () => Promise<T>): Promise<T> {
  const dir = dataDir(ctx)
  const prior = queues.get(dir) ?? Promise.resolve()
  const task = prior.then(async () => {
    const release = await lease(ctx, 'write')
    if (!release) stale()
    try { return await action() } finally { await release() }
  })
  const done = task.then(() => {}, () => {})
  queues.set(dir, done)
  try { return await task } finally { if (queues.get(dir) === done) queues.delete(dir) }
}
