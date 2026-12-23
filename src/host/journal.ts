import { randomUUID } from 'node:crypto'
import type { BatchResult, HistoryEntry, UndoPreview } from '../shared/updates.ts'
import type { HostContext, SettingsPathOp } from './dsh.ts'
import type { ModelFields, RawModel } from './domain.ts'
import { LLM_PI_AI_NS, MODEL_FIELDS, modelFieldsOf } from './domain.ts'
import { effectiveProfile, userModels } from './routes.ts'
import { llmDescriptor, readBindings } from './store.ts'
import { deepEqual, iso } from './util.ts'
import { readOnly, routeIdentity } from './groups.ts'
import { checkVersion, digest, exclusive, invalid, readState, saveState, settingsView, stale,
  type Journal, type JournalItem, type LocalState, type RouteState } from './state.ts'

export function changes(routeId: string, state: RouteState, before: RawModel[], after: RawModel[]): JournalItem[] {
  const items: JournalItem[] = []
  const a = new Map(before.map(m => [m.id, m]))
  const b = new Map(after.map(m => [m.id, m]))
  for (const modelId of new Set([...a.keys(), ...b.keys()])) {
    const old = a.get(modelId)
    const next = b.get(modelId)
    const base = { routeId, modelId, status: 'pending' as const, identity: state.identity, epoch: state.epoch }
    const owned = state.owned[modelId]
    if (!old || !next) {
      // Never archive an arbitrary user object for undo.
      if (old && !deepEqual(old, { id: modelId, ...modelFieldsOf(old) })) invalid()
      items.push({ ...base, field: old ? 'remove' : 'add', before: old, after: next, previousOwner: owned })
    } else {
      for (const field of MODEL_FIELDS) {
        if (!deepEqual(old[field], next[field])) {
          items.push({ ...base, field, before: old[field], after: next[field], previousOwner: owned?.[field] })
        }
      }
    }
  }
  return items
}

function valueOf(models: RawModel[], item: JournalItem) {
  const model = models.find(m => m.id === item.modelId)
  return item.field === 'add' || item.field === 'remove' ? model : model?.[item.field]
}
function advance(route: RouteState, item: JournalItem, owned: unknown) {
  const id = item.modelId
  if (item.field === 'remove') {
    delete route.owned[id]
    route.deleted = [...new Set([...route.deleted, id])]
    route.configured = route.configured.filter(m => m !== id)
  } else if (item.field === 'add') {
    route.owned[id] = (owned ?? {}) as ModelFields
    route.deleted = route.deleted.filter(m => m !== id)
    route.pending = route.pending.filter(m => m !== id)
    route.configured = [...new Set([...route.configured, id])]
  } else {
    const fields = route.owned[id] ??= {}
    if (owned === undefined) delete fields[item.field]
    else fields[item.field] = owned as never
  }
}
function isInverse(item: JournalItem, original: JournalItem) {
  return original.routeId === item.routeId && original.modelId === item.modelId &&
    (item.field === 'add' ? original.field === 'remove' : item.field === 'remove' ? original.field === 'add' : original.field === item.field)
}

// One pass for live commits, rejected/partial commits and recovery. Never
// replay a pending write. An uncertain result conveys no ownership.
export async function recover(ctx: HostContext, state: LocalState) {
  if (!llmDescriptor(ctx)) return
  let dirty = false
  for (const entry of state.history) {
    const original = state.history.find(h => h.batchId === entry.undoOf)
    const current = new Map<string, RawModel[] | null>()
    for (const item of entry.items) {
      if (item.status !== 'pending') continue
      dirty = true
      const { routeId } = item
      const data = state.routes[routeId]
      if (!current.has(routeId)) {
        current.set(routeId, effectiveProfile(ctx, routeId) && routeIdentity(ctx, routeId) === item.identity
          ? userModels(ctx, routeId) : null)
      }
      const models = current.get(routeId)
      if (!data || data.identity !== item.identity || data.epoch !== item.epoch || !models) { item.status = 'conflict'; continue }
      const value = valueOf(models, item)
      if (!deepEqual(value, item.after) || (item.field !== 'remove' && !models.some(m => m.id === item.modelId))) {
        item.status = deepEqual(value, item.before) ? 'failed' : 'conflict'
        continue
      }
      item.status = 'applied'
      entry.writtenAt ??= iso(Date.now())
      data.writtenAt = entry.writtenAt
      const source = original?.items.find(i => isInverse(item, i))
      if (source) source.status = 'undone'
      const owned = item.field === 'add' ? modelFieldsOf(item.after as RawModel) : item.after
      // Older pending inverses may only have a surviving source batch. An
      // evicted source with no saved evidence must leave the field unowned.
      const restored = item.restore ? item.restore.owner : source?.previousOwner
      advance(data, item, entry.origin === 'undo' ? restored : owned)
    }
  }
  if (dirty) await saveState(ctx, state)
}

export async function commit(ctx: HostContext, state: LocalState, origin: Journal['origin'],
  updates: Map<string, RawModel[]>, version: { revision: number; llmRevision: number },
  guard: () => Promise<void>, skipped: Map<string, number> = new Map(), original?: Journal): Promise<BatchResult> {
  const ops: SettingsPathOp[] = []
  const journal: Journal = { batchId: randomUUID(), createdAt: iso(Date.now()), origin, items: [], undoOf: original?.batchId }
  checkVersion(ctx, version)
  for (const [route, models] of updates) {
    const data = state.routes[route]
    if (!data || !models.length) invalid()
    const items = changes(route, data, userModels(ctx, route), models)
    if (!items.length) continue
    if (original) {
      // Capture the inverse before enforcing the 50-batch retention limit.
      for (const item of items) {
        const source = original.items.find(i => isInverse(item, i))
        if (!source || source.status !== 'applied') stale()
        item.restore = { owner: source.previousOwner }
        delete item.previousOwner
      }
    }
    journal.items.push(...items)
    ops.push({ op: 'set', path: ['providers', route, 'models'], value: models })
  }
  if (ops.length) {
    const settings = ctx.get('settings')
    if (!settings) stale()
    state.history = [journal, ...state.history.slice(0, 49)]
    await saveState(ctx, state)
    try {
      await guard()
      checkVersion(ctx, version)
    } catch (error) {
      for (const item of journal.items) item.status = 'failed'
      await saveState(ctx, state)
      throw error
    }
    try {
      await settings.mutate(LLM_PI_AI_NS, ops, version.llmRevision)
    } catch (error) {
      if (/changed since it was read/.test(String(error))) {
        for (const item of journal.items) item.status = 'failed'
        await saveState(ctx, state)
        stale()
      }
      // A failed mutation may already have written some paths.
    }
    await recover(ctx, state)
  }
  const results = [...new Set([...updates.keys(), ...skipped.keys()])].map(route => {
    const rows = journal.items.filter(i => i.routeId === route)
    const applied = rows.filter(i => i.status === 'applied')
    return { route, changed: new Set(applied.map(i => i.modelId)).size,
      skipped: (skipped.get(route) ?? 0) + rows.length - applied.length,
      errorCode: rows.length !== applied.length ? 'models-helper/write-failed' : undefined }
  })
  return { batchId: ops.length ? journal.batchId : undefined, revision: llmDescriptor(ctx)?.revision ?? -1, results }
}

export function history(ctx: HostContext): Promise<HistoryEntry[]> {
  return exclusive(ctx, async () => {
    const state = await readState(ctx)
    await recover(ctx, state)
    return state.history.map(({ items, ...summary }) => ({
      ...summary, items: items.map(({ routeId, modelId, field, status }) => ({ routeId, modelId, field, status })),
    }))
  })
}

export function removalSafe(ctx: HostContext, route: string, id: string) {
  const selection = ctx.get('agentDefaultModel')?.currentSelection()
  return selection?.provider !== route || selection.model !== id
}

// Preview and commit use the same inverse. Never send saved user-layer
// objects to the browser, only eligible field names and reasons for skips.
async function prepareUndo(ctx: HostContext, batchId: string) {
  const state = await readState(ctx)
  await recover(ctx, state)
  const version = settingsView(ctx)
  const entry = state.history.find(h => h.batchId === batchId)
  if (!entry || entry.undoOf) invalid()
  const bindings = readBindings(ctx)
  const updates = new Map<string, RawModel[]>()
  const skipped = new Map<string, number>()
  // Undo is an explicit local inverse. A rotated secret revokes network
  // access, but does not by itself change the route or its lifetime.
  const writable = new Map<string, string | undefined>()
  const items: UndoPreview['items'] = []
  const newer = state.history.slice(0, state.history.indexOf(entry))
  for (const item of entry.items) {
    const { routeId: route, modelId: id, field } = item
    const row: UndoPreview['items'][number] = { routeId: route, modelId: id, field }
    items.push(row)
    if (item.status !== 'applied') { row.reason = 'inactive'; continue }
    const models = updates.get(route) ?? structuredClone(userModels(ctx, route))
    const locks = bindings[route]?.locks ?? []
    const model = models.find(m => m.id === id)
    const locked = field === 'add' || field === 'remove'
      ? MODEL_FIELDS.some(f => locks.includes(id + '/' + f)) : locks.includes(id + '/' + field)
    const later = newer.some(h =>
      h.items.some(i => i.status === 'applied' && i.routeId === route && i.modelId === id &&
        (field === 'add' || field === 'remove' || i.field === field || i.field === 'add' || i.field === 'remove')))
    if (!writable.has(route)) {
      writable.set(route, readOnly(ctx, route, bindings[route]) ? undefined : routeIdentity(ctx, route))
    }
    const data = state.routes[route]
    if (writable.get(route) !== item.identity || data?.identity !== item.identity ||
        data.epoch !== item.epoch || state.detached.includes(item.identity)) row.reason = 'readOnly'
    else if (locked) row.reason = 'locked'
    else if (later) row.reason = 'later'
    else if (!deepEqual(valueOf(models, item), item.after) || (field !== 'remove' && !model)) row.reason = 'changed'
    else if (field === 'add' && models.length < 2) row.reason = 'last'
    else if (field === 'add' && !removalSafe(ctx, route, id)) row.reason = 'default'
    if (row.reason) {
      skipped.set(route, (skipped.get(route) ?? 0) + 1)
      continue
    }
    if (field === 'add') models.splice(models.indexOf(model!), 1)
    else if (field === 'remove') models.push(structuredClone(item.before) as RawModel)
    else if (item.before === undefined) delete model![field]
    else model![field] = item.before as never
    updates.set(route, models)
  }
  checkVersion(ctx, version)
  const token = digest([batchId, version.revision, version.llmRevision, items])
  return { state, version, entry, updates, skipped, preview: { token, items } }
}

export function previewUndo(ctx: HostContext, { batchId }: { batchId: string }): Promise<UndoPreview> {
  return exclusive(ctx, async () => (await prepareUndo(ctx, batchId)).preview)
}

export function undo(ctx: HostContext, { batchId, token }: { batchId: string; token?: string }): Promise<BatchResult> {
  return exclusive(ctx, async () => {
    const { state, version, entry, updates, skipped, preview } = await prepareUndo(ctx, batchId)
    // M4 callers omitted token. M5 never expands the scope beyond its preview.
    if (token !== undefined && token !== preview.token) stale()
    return commit(ctx, state, 'undo', updates, version, async () => {
      for (const route of updates.keys()) {
        if (readOnly(ctx, route, readBindings(ctx)[route]) ||
            routeIdentity(ctx, route) !== state.routes[route]?.identity) stale()
        const kept = new Set(updates.get(route)!.map(m => m.id))
        if (userModels(ctx, route).some(m => !kept.has(m.id) && !removalSafe(ctx, route, m.id))) stale()
      }
    }, skipped, entry)
  })
}
