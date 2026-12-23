/** A review belongs to a real route and its source scope. The local inbox
 * supplies display rows only. A manual check owns the plan used to write. */
import type { ApplyArgs, ApplySelection, BindingDiff, DiffArgs, FieldDiff, ModelDiff, RpcResult } from '../shared/rpc.ts'
import type { BatchResult, GroupsView, GroupView, HistoryEntry, Policy } from '../shared/updates.ts'

export type Decisions = ReadonlyMap<string, { route: string; checked: boolean; signature: string }>

export function decisionKey(diff: BindingDiff, row: ModelDiff, field?: FieldDiff): string {
  return JSON.stringify([diff.catalog?.sourceScope, diff.route, row.id, field?.field ?? (row.kind === 'removed' ? 'remove' : 'add')])
}

function signature(row: ModelDiff, field?: FieldDiff): string {
  return JSON.stringify([row.kind, row.requiresRouteChoice, field ?? row.fields])
}

function recommended(row: ModelDiff, policy: Policy, field?: FieldDiff): boolean {
  if (!field) return row.defaultChecked && row.kind === 'added' && !row.requiresRouteChoice &&
    row.tools === true && !row.fields.some(f => f.provenance === 'inferred' || (policy.fields?.[f.field] ?? 'auto') !== 'auto')
  if (!row.defaultChecked || row.kind !== 'update' || field.protected || field.new === undefined ||
      field.provenance === 'inferred' || field.provenance === 'same') return false
  const capacity = field.field === 'contextWindow' || field.field === 'maxTokens'
  const shrink = capacity && typeof field.old === 'number' && typeof field.new === 'number' && field.new < field.old
  const rule = policy.fields?.[shrink ? 'shrink' : field.field]
  return rule ? rule === 'auto' : !shrink && (field.field === 'name' || capacity)
}

export function decide(previous: Decisions, diff: BindingDiff, row: ModelDiff, field: FieldDiff | undefined, checked: boolean): Decisions {
  return new Map(previous).set(decisionKey(diff, row, field), {
    route: diff.route, checked, signature: checked ? signature(row, field) : '',
  })
}

/** A bulk action affects only the displayed scope. Sensitive fields, route
 * choices and removals are never included in a recommendation. */
export function recommendAll(previous: Decisions, entries: Review[], enabled: boolean): Decisions {
  const next = new Map(previous)
  for (const { diff, group, changes, additions } of entries) {
    if (!diff.planId || diff.error) continue
    for (const row of [...changes, ...additions]) {
      const fields = row.kind === 'update' || row.kind === 'conflict' ? row.fields : [undefined]
      for (const field of fields) {
        const checked = enabled && recommended(row, group.policy, field)
        next.set(decisionKey(diff, row, field), { route: diff.route, checked, signature: checked ? signature(row, field) : '' })
      }
    }
  }
  return next
}

/** Keep explicit opt-outs, including after a failed check. A previous opt-in
 * does not authorize a changed value or a newly ambiguous destination. */
export function chosen(decisions: Decisions, { diff, group }: Review, row: ModelDiff, field?: FieldDiff): boolean {
  if (!diff.planId || diff.error || (field && diff.locked.includes(row.id + '/' + field.field))) return false
  const old = decisions.get(decisionKey(diff, row, field))
  if (old) return old.checked && old.signature === signature(row, field)
  return recommended(row, group.policy, field)
}

export interface Review {
  group: GroupView
  diff: BindingDiff
  changes: ModelDiff[]
  additions: ModelDiff[]
}

/** Never promote a discovery result (possibly hundreds of old candidates)
 * into a review. A single-model check replaces only that model's inbox row. */
export function reviews(view: GroupsView | undefined, local: BindingDiff[], manual: ReadonlyMap<string, BindingDiff>,
  scope: DiffArgs = {}): Review[] {
  if (!view) return []
  const saved = new Map(local.map(diff => [diff.route, diff]))
  const result: Review[] = []
  const current = (diff?: BindingDiff) => diff && !diff.scope?.discover && diff.revision === view.llmRevision &&
    diff.policyRevision === view.revision ? diff : undefined
  for (const group of view.groups) {
    if (scope.groupId && group.groupId !== scope.groupId) continue
    for (const { routeId, source, readOnly } of group.members) {
      if (!source || (scope.route && scope.route !== routeId)) continue
      const pending = current(saved.get(routeId))
      const live = current(manual.get(routeId))
      const newerFailure = pending?.error && (pending.catalog?.attemptedAt ?? '') >= (live?.catalog?.attemptedAt ?? '')
      const plan = live && !newerFailure && (!pending || pending.catalog?.sourceScope === live.catalog?.sourceScope) ? live : undefined
      function append(diff: BindingDiff, supplement?: BindingDiff) {
        // A detached route can expose the authorization failure only.
        if (readOnly && (!diff.error || diff.catalog?.issues?.length)) return
        if (!diff.error && diff.catalog && diff.catalog.access !== group.access) return
        // New background matches should not vanish behind an older manual
        // plan. The manual rows retain their original payload and plan ID.
        const seen = new Set(supplement ? [...supplement.added, ...supplement.candidates, ...supplement.updates,
          ...supplement.conflicts, ...supplement.removed].map(row => row.id) : [])
        const prices = new Set(supplement?.priceChanges.map(row => row.id))
        const inScope = (id: string) => id !== supplement?.scope?.modelId && (!scope.modelId || id === scope.modelId)
        const match = ({ id }: { id: string }) => !seen.has(id) && inScope(id)
        const changes = [...diff.conflicts, ...diff.updates, ...diff.removed].filter(match)
        const additions = [...diff.added, ...diff.candidates].filter(match)
        const priceChanges = diff.priceChanges.filter(row => !prices.has(row.id) && inScope(row.id))
        if (supplement && !diff.error && !changes.length && !additions.length && !priceChanges.length) return
        const planId = !readOnly && diff === plan && !diff.error && diff.online && diff.catalog?.complete ? diff.planId : undefined
        result.push({ group, diff: { ...diff, planId, priceChanges }, changes, additions })
      }
      if (plan && (!scope.modelId || !plan.scope?.modelId || plan.scope.modelId === scope.modelId)) append(plan)
      if (pending && (!plan || (!plan.error && !pending.error))) append(pending, plan)
    }
  }
  return result
}

export function issueCount(entries: Review[]): number {
  return entries.reduce((sum, { diff, changes, additions }) => sum + (diff.error ? 1 : changes.length + additions.length +
    (diff.priceConfirmation ? diff.priceChanges.length : 0)), 0)
}

/** A Go response can prohibit storage. If a commit invalidates its plan
 * and there is no local inbox to rebuild from, retain a count only. */
export interface Unsubmitted {
  groupId: string
  scopeId: string
  access: GroupView['access']
  route: string
  revision: number
  llmRevision: number
  count: number
}

function receipt(batch: BatchResult, route: string, history?: HistoryEntry) {
  return history?.origin === 'ui' && history.batchId === batch.batchId
    ? history.items.filter(item => item.routeId === route) : []
}

export function unsubmittedAfterApply(previous: Unsubmitted[], entries: Review[], plans: ApplyArgs[], batch: BatchResult,
  history?: HistoryEntry): Unsubmitted[] {
  const remaining = new Map(previous.map(item => [item.route, { ...item, llmRevision: batch.revision }]))
  for (const { group, diff, changes, additions } of entries) {
    if (!group.scopeId || group.access === 'binding' || !diff.planId || diff.policyRevision === undefined) continue
    const plan = plans.find(item => item.route === diff.route && item.planId === diff.planId)
    // A write to a sibling invalidates even a wholly unchecked route.
    if (!plan && batch.revision === diff.revision) continue
    const selected = new Map(plan?.selection.map(item => [item.id, item]))
    const pending = new Set<string>()
    let unchecked = 0
    for (const row of [...changes, ...additions]) {
      const item = selected.get(row.id)
      if (!item) unchecked++
      if (!item || (item.mode === 'update' && row.fields.some(f => !item.fields?.includes(f.field)))) pending.add(row.id)
    }
    const summary = batch.results.find(item => item.route === diff.route)
    let count = pending.size
    if (plan && (!summary || summary.errorCode || summary.skipped)) {
      // changed counts models, skipped counts operations. One model may
      // have applied, failed and deliberately unchecked fields together.
      const missed = receipt(batch, diff.route, history).filter(item => item.status !== 'applied' && item.status !== 'undone')
      for (const item of missed) if (selected.has(item.modelId)) pending.add(item.modelId)
      // If the journal is unavailable, keep a lower bound. Even a model
      // included in changed can have a skipped field.
      const missing = Math.max(1, selected.size - (summary?.changed ?? 0))
      count = Math.max(pending.size, unchecked + Math.min(selected.size, missing))
    }
    remaining.delete(diff.route)
    if (count) remaining.set(diff.route, {
      groupId: group.groupId, scopeId: group.scopeId, access: group.access, route: diff.route,
      revision: diff.policyRevision, llmRevision: batch.revision, count,
    })
  }
  return [...remaining.values()]
}

export function outstanding(items: Unsubmitted[], view: GroupsView | undefined, entries: Review[], scope: DiffArgs = {}): Unsubmitted[] {
  const covered = new Set(entries.map(entry => entry.diff.route))
  return items.filter(item => {
    if (!view || view.revision !== item.revision || view.llmRevision !== item.llmRevision || covered.has(item.route) ||
        (scope.route && scope.route !== item.route) || (scope.groupId && scope.groupId !== item.groupId)) return false
    const group = view.groups.find(g => g.groupId === item.groupId)
    return group?.scopeId === item.scopeId && group.access === item.access &&
      group.members.some(m => m.routeId === item.route && m.source && !m.readOnly)
  })
}

export function selectedPlans(entries: Review[], decisions: Decisions): ApplyArgs[] {
  const plans: ApplyArgs[] = []
  for (const entry of entries) {
    const { diff, changes, additions } = entry
    if (!diff.planId || diff.error) continue
    const selection: ApplySelection[] = []
    for (const row of changes) {
      if (row.kind === 'removed') {
        if (chosen(decisions, entry, row)) selection.push({ id: row.id, mode: 'remove' })
      } else {
        const fields = row.fields.filter(field => chosen(decisions, entry, row, field)).map(f => f.field)
        if (fields.length) selection.push({ id: row.id, mode: 'update', fields })
      }
    }
    for (const row of additions) {
      if (chosen(decisions, entry, row)) selection.push({ id: row.id, mode: 'add' })
    }
    if (selection.length) plans.push({ planId: diff.planId, route: diff.route, revision: diff.revision, selection })
  }
  return plans
}

/** The Host consumes every submitted plan after commit, even on partial
 * success. A preflight rejection leaves all plans intact. On an uncertain
 * transport/write failure require a new check before retrying. */
export function manualAfterApply(previous: ReadonlyMap<string, BindingDiff>, plans: ApplyArgs[], result: RpcResult<BatchResult>) {
  const next = new Map(previous)
  if (!result.ok && ['models-helper/refresh-required', 'models-helper/revision', 'models-helper/selection-invalid',
    'models-helper/empty-route', 'models-helper/bad-request'].includes(result.error.code)) return next
  for (const { route, planId } of plans) {
    const diff = next.get(route)
    if (!diff || diff.planId !== planId) continue
    if (result.ok) next.delete(route)
    else next.set(route, { ...diff, planId: undefined })
  }
  if (result.ok) for (const [route, diff] of next) if (diff.revision !== result.value.revision) next.delete(route)
  return next
}

/** A completed approval cannot become the default again after Undo.
 * Only a verified failure with unchanged evidence is safe to retry. */
export function afterApply(previous: Decisions, entries: Review[], batch: BatchResult, history?: HistoryEntry): Decisions {
  const next = new Map(previous)
  for (const entry of entries) {
    const { diff, changes, additions } = entry
    if (!diff.planId || !batch.results.some(item => item.route === diff.route)) continue
    const failed = new Set(receipt(batch, diff.route, history).filter(item => item.status === 'failed')
      .map(item => JSON.stringify([item.modelId, item.field])))
    for (const row of [...changes, ...additions]) {
      const fields = row.kind === 'update' || row.kind === 'conflict' ? row.fields : [undefined]
      for (const field of fields) {
        if (!chosen(previous, entry, row, field)) continue
        const checked = failed.has(JSON.stringify([row.id, field?.field ?? (row.kind === 'removed' ? 'remove' : 'add')]))
        next.set(decisionKey(diff, row, field), { route: diff.route, checked, signature: checked ? signature(row, field) : '' })
      }
    }
  }
  return next
}
