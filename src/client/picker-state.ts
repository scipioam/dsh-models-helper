import type { GroupView, ModelRef } from '../shared/updates.ts'
import { modelKey, type Preferences } from '../shared/preferences.ts'
import { search } from './library.ts'

/** DSH 0.3.0-rc.4 ui-model-selection/src/client/directory.ts. The catalog
 * defines available choices. Group membership is only a display hint. */
interface Selection { provider: string; model: string; reasoningEffort?: string }
interface Model {
  id: string
  name: string
  reasoning?: {
    defaultEffort?: string
    efforts: readonly { id: string; name: string }[]
  }
}
export interface DirectorySnapshot {
  groups: readonly { id: string; name: string; models: readonly Model[] }[]
  current: Selection | null
  pending: Selection | null
  status: 'idle' | 'loading' | 'ready' | 'error' | 'selecting'
  failures: readonly { id: string; name: string }[]
}
export interface Directory {
  store: { getSnapshot(): DirectorySnapshot; subscribe(fn: () => void): () => void }
  select(value: Selection): Promise<{ ok: true } | { ok: false; error: { code: string } }>
  load(): Promise<unknown>
}

interface PickerRow {
  key: string
  ref: ModelRef
  name: string
  group: string
  current: boolean
  favorite: boolean
}
interface Section {
  key: string
  label?: string
  open: boolean
  rows: PickerRow[]
}

const selected = (value: Selection | null, ref: ModelRef) =>
  value?.provider === ref.routeId && value.model === ref.modelId

export function pickerSections(
  state: DirectorySnapshot,
  groups: readonly GroupView[],
  prefs: Preferences,
  query: string,
) {
  const byRoute = new Map<string, GroupView>()
  for (const group of groups) {
    if (!group.confirmed) continue
    for (const member of group.members) {
      if (member.configured && member.readOnly !== 'detached') byRoute.set(member.routeId, group)
    }
  }
  const favorites = new Set(prefs.favorites.map(modelKey))
  const hidden = new Set(prefs.hidden.map(modelKey))
  const byKey = new Map<string, PickerRow>()
  const sections = new Map<string, Section>()
  const searching = query.trim().length > 0
  for (const provider of state.groups) {
    const group = byRoute.get(provider.id)
    const sectionKey = group ? 'group:' + group.groupId : 'route:' + provider.id
    const label = group?.name ?? provider.name
    for (const model of provider.models) {
      const ref = { routeId: provider.id, modelId: model.id }
      const key = modelKey(ref)
      const current = selected(state.current, ref)
      if (byKey.has(key) || (!current && hidden.has(key))) continue
      if (searching && !search(query, label, provider.name, provider.id, model.id, model.name)) continue
      const row = { ref, key, name: model.name, group: label, current, favorite: favorites.has(key) }
      byKey.set(key, row)
      const section: Section = sections.get(sectionKey) ?? { key: sectionKey, label, open: searching, rows: [] }
      if (current) section.open = true
      // A large provider can have hundreds of rows. The active choice must
      // stay on page one even when its original catalog index is much later.
      if (current && !searching) section.rows.unshift(row)
      else section.rows.push(row)
      sections.set(sectionKey, section)
    }
  }
  const results: Section[] = []
  // Keep quick access in preference order. Search traverses each route/model once.
  const shown = new Set<string>()
  function shortcut(key: string, refs: readonly ModelRef[]) {
    const rows: PickerRow[] = []
    for (const ref of refs) {
      const row = byKey.get(modelKey(ref))
      if (!row || shown.has(row.key) || hidden.has(row.key)) continue
      rows.push(row)
      shown.add(row.key)
    }
    if (rows.length) results.push({ key, open: true, rows })
  }
  if (!searching) {
    shortcut('favorites', prefs.favorites)
    shortcut('recent', prefs.recent)
  }
  results.push(...sections.values())
  return results
}

function findModel(state: DirectorySnapshot, { routeId, modelId }: ModelRef) {
  return state.groups.find(g => g.id === routeId)?.models.find(m => m.id === modelId)
}

/** Match ModelSelect's provider-specific "off" restriction and default choice. */
export function effortOptions(state: DirectorySnapshot) {
  if (!state.current) return
  const { provider, model, reasoningEffort } = state.current
  const ref = { routeId: provider, modelId: model }
  const reasoning = findModel(state, ref)?.reasoning
  if (!reasoning) return
  const hideOff = provider === 'deepseek-account' || provider === 'deepseek-official'
  const choices: { id: string | null; name?: string }[] = reasoning.efforts
    .filter(e => !hideOff || e.id !== 'off' || reasoning.defaultEffort === 'off')
  if (reasoning.defaultEffort === undefined) choices.unshift({ id: null })
  return { ref, choices, active: reasoningEffort ?? reasoning.defaultEffort ?? null }
}

/** Resolve against a fresh snapshot at click time. No fallback to another
 * route, and a late effort click may never switch back to a previous model. */
export function requestSelection(state: DirectorySnapshot, ref: ModelRef, effort?: string | null) {
  if (state.status !== 'ready' || state.pending) return
  const model = findModel(state, ref)
  if (!model) return
  const same = selected(state.current, ref)
  if (effort !== undefined && (!same || !effortOptions(state)?.choices.some(e => e.id === effort))) return
  const active = state.current?.reasoningEffort ?? model.reasoning?.defaultEffort
  const reasoningEffort = effort !== undefined ? effort ?? undefined : same ? active : model.reasoning?.defaultEffort
  return {
    unchanged: same && active === reasoningEffort,
    value: {
      provider: ref.routeId,
      model: ref.modelId,
      ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
    },
  }
}

/** DSH can resolve a late call with ok even after a Host reset. The caller
 * must not dismiss a different session's menu or put that call into recents. */
export async function submitChoice(
  directory: Directory,
  live: () => boolean,
  locked: boolean,
  ref: ModelRef,
  effort?: string | null,
) {
  if (locked || !live()) return
  const request = requestSelection(directory.store.getSnapshot(), ref, effort)
  if (!request) return 'unavailable'
  if (request.unchanged) return 'unchanged'
  try {
    const result = await directory.select(request.value)
    if (!live()) return
    if (result.ok) return 'saved'
    return result.error.code === 'session/writer-held' ? 'busy' : 'error'
  } catch {
    if (live()) return 'error'
  }
}
