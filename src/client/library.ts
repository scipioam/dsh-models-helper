import { modelKey, type Preferences } from '../shared/preferences.ts'
import type { ApplyArgs, BindingDiff, ModelDiff } from '../shared/rpc.ts'
import type { CatalogModel, CatalogView, GroupView, ModelRef } from '../shared/updates.ts'

type Member = GroupView['members'][number]
export interface Row extends ModelRef {
  name: string
  group: GroupView
  member: Member
  configured: boolean
  mapped: boolean
  detail?: CatalogModel
  catalog?: CatalogView
}

export const configured = (g: GroupView) => g.members.some(m => m.configured)
export const count = (g: GroupView) => g.members.reduce((n, m) => n + (m.configured ? m.models.length : 0), 0)
export function initialGroup(groups: GroupView[], last?: string) {
  return groups.find(g => g.groupId === last) ?? groups.find(configured) ?? groups[0]
}
// Explicit navigation (e.g. from a native card) can reveal a template.
// A remembered group must never select a hidden row.
export function providerList(groups: GroupView[], all: boolean, last?: string, target?: string) {
  const available = groups.filter(g => configured(g) || g.members.some(m => m.source))
  const reveal = !!target && !available.some(g => g.groupId === target) && groups.some(g => g.groupId === target)
  const expanded = all || reveal || !available.length
  const candidates = expanded ? groups : available
  return { candidates, expanded, available, group: initialGroup(candidates, target ?? last) }
}

export function search(query: string, ...terms: (string | undefined)[]) {
  const target = terms.join(' ').toLowerCase()
  return query.trim().toLowerCase().split(/\s+/).every(word => target.includes(word))
}

export function rowsFor(group: GroupView, catalogs: ReadonlyMap<string, CatalogView>, discover: boolean): Row[] {
  const rows: Row[] = []
  for (const member of group.members) {
    const routeId = member.routeId
    const catalog = member.readOnly === 'detached' ? undefined : catalogs.get(routeId)
    const models = new Map(catalog?.models.filter(m => m.routeId === routeId).map(m => [m.modelId, m]))
    const mine = new Map(member.configured ? member.models.map(m => [m.modelId, m]) : [])
    const ids = discover ? models.keys() : mine.keys()
    for (const modelId of ids) {
      const detail = models.get(modelId)
      const owned = mine.get(modelId)
      rows.push({
        routeId, modelId, group, member, detail, catalog,
        name: owned?.name || detail?.name || modelId,
        configured: !!owned || detail?.configured === true,
        mapped: !!owned?.canonicalId,
        canonicalId: owned?.canonicalId ?? detail?.canonicalId,
      })
    }
  }
  return rows
}

export function blocked(row: Row) {
  if (row.configured) return 'configured'
  if (row.member.readOnly) return row.member.readOnly
  if (row.detail?.ignored || row.group.ignores.some(rule => rule.kind === 'model' &&
      rule.routeId === row.routeId && rule.value === row.modelId)) return 'ignored'
  if (!row.catalog?.complete || !row.catalog.online) return 'stale'
  if (row.catalog.access !== row.group.access) return 'public'
  if (row.detail?.eligibility !== 'eligible') return row.detail?.eligibility ?? 'unknown'
}

export function quote(row: Row) {
  const model = row.detail
  if (row.catalog?.access !== row.group.access || model?.routeId !== row.routeId ||
      model.modelId !== row.modelId || model.unit !== 'USD/1M' ||
      !['quoted', 'free'].includes(model.quoteStatus)) return
  return model.quote
}

export type Filter = 'all' | 'favorites' | 'recent' | 'hidden' | 'available' | 'image' | 'reasoning'
export function filterRows(rows: Row[], query: string, filter: Filter, prefs: Preferences) {
  const hidden = new Set(prefs.hidden.map(modelKey))
  const recent = new Map(prefs.recent.map((m, i) => [modelKey(m), i]))
  const favorites = new Set(prefs.favorites.map(modelKey))
  const result = rows.filter(row => {
    if (!search(query, row.modelId, row.name, row.detail?.vendor, row.detail?.family, row.group.name,
      row.canonicalId, row.routeId)) return false
    const key = modelKey(row)
    if (filter === 'hidden') return hidden.has(key)
    if (hidden.has(key)) return false
    if (filter === 'favorites') return favorites.has(key)
    if (filter === 'recent') return recent.has(key)
    if (filter === 'image') return row.detail?.input?.includes('image')
    if (filter === 'reasoning') return row.detail?.reasoning
    return filter !== 'available' || !blocked(row)
  })
  if (filter === 'recent') result.sort((a, b) => recent.get(modelKey(a))! - recent.get(modelKey(b))!)
  return result
}

// Only an explicit canonical mapping or a source-attested exact version can
// join channels. Keep conflicting versions separate, even with the same ID.
export function aggregate(rows: Row[], enabled: boolean) {
  const buckets = new Map<string, Row[]>()
  for (const row of rows) {
    const version = row.detail?.version?.trim()
    const exact = row.mapped || (version && !/^(latest|current|default|stable|preview|auto)$/i.test(version))
    const key = enabled && row.canonicalId && exact
      ? JSON.stringify(['canonical', row.canonicalId, version || null])
      : modelKey(row)
    if (!buckets.has(key)) buckets.set(key, [])
    buckets.get(key)!.push(row)
  }
  return [...buckets.values()]
}

export function batchPage(rows: Row[], selected: Map<string, ModelRef>, pick?: boolean) {
  const next = new Map(selected)
  const visible = new Set<string>()
  for (const row of rows) {
    if (blocked(row)) continue
    const key = modelKey(row)
    visible.add(key)
    if (pick) next.set(key, { routeId: row.routeId, modelId: row.modelId })
    if (pick === false) next.delete(key)
  }
  return { next, hidden: [...next.keys()].filter(k => !visible.has(k)).length, visible: visible.size }
}

export interface Preview {
  plans: ApplyArgs[]
  skipped: ModelRef[]
  entries: (ModelRef & { row: ModelDiff })[]
}
export function previewAdd(group: GroupView, selection: Iterable<ModelRef>, diffs: BindingDiff[]): Preview {
  const preview: Preview = { plans: [], skipped: [], entries: [] }
  const ids = new Set<string>()
  for (const { routeId, modelId } of selection) {
    const ref = { routeId, modelId }
    if (ids.has(modelKey(ref))) continue
    ids.add(modelKey(ref))
    const member = group.members.find(m => m.routeId === routeId)
    const diff = diffs.find(d => d.route === routeId && d.scope?.discover && d.catalog?.access === group.access &&
      (group.confirmed ? d.scope.groupId === group.groupId : d.scope.route === routeId))
    const row = diff?.candidates.find(m => m.id === modelId)
    if (!member || member.readOnly || !diff?.planId || !diff.online || !diff.catalog?.complete ||
        diff.error || !row || row.ignored || group.ignores.some(rule =>
          rule.kind === 'model' && rule.routeId === routeId && rule.value === modelId) || member.models.some(m => m.modelId === modelId)) {
      preview.skipped.push(ref)
      continue
    }
    let plan = preview.plans.find(p => p.route === routeId)
    if (!plan) {
      plan = { route: routeId, revision: diff.revision, planId: diff.planId, selection: [] }
      preview.plans.push(plan)
    }
    plan.selection.push({ id: modelId, mode: 'add' })
    preview.entries.push({ ...ref, row })
  }
  return preview
}
