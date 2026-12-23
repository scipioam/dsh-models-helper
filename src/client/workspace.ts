import type { HelperApi } from './api.ts'
import type { GroupsView, CatalogView } from '../shared/updates.ts'
import type { RpcFailure } from '../shared/rpc.ts'
import { emptyPreferences, type PreferenceChange, type Preferences } from '../shared/preferences.ts'
import { React } from './runtime.ts'

export interface Snapshot {
  view?: GroupsView
  prefs: Preferences
  busy: boolean
  error?: RpcFailure
  preferenceError?: RpcFailure
}

// One instance per Client connection. A late response must never replace a
// newer group or restore a revoked account catalog.
export function createWorkspace(api: HelperApi) {
  const listeners = new Set<() => void>()
  let state: Snapshot = { busy: false, prefs: emptyPreferences() }
  let version = 0
  let generation = 0
  let preferenceVersion = 0
  let writes = Promise.resolve()
  let prefsLoaded = false
  const publish = (patch: Partial<Snapshot>) => {
    state = { ...state, ...patch }
    for (const fn of listeners) fn()
  }
  const subscribe = (fn: () => void) => {
    listeners.add(fn)
    return () => { listeners.delete(fn) }
  }
  const readPrefs = async () => {
    const ticket = ++preferenceVersion
    const priorError = state.preferenceError
    await writes
    if (preferenceVersion !== ticket) return
    const result = await api.call('preferences.get', {})
    if (preferenceVersion !== ticket) return
    prefsLoaded = result.ok
    publish(result.ok ? { prefs: result.value, preferenceError: state.preferenceError === priorError ? undefined : state.preferenceError }
      : { prefs: emptyPreferences(), preferenceError: result.error })
  }
  const prefer = (change: PreferenceChange) => {
    const session = generation
    const task = writes.then(async () => {
      if (session !== generation) return false
      const result = await api.call('preferences.change', change)
      if (session !== generation) return false
      // Only successful writes supersede an initial read. A rejected change
      // must not strand the panel with empty preferences on first mount.
      if (result.ok) {
        preferenceVersion++
        prefsLoaded = true
        publish({ prefs: result.value, preferenceError: undefined })
      } else publish({ preferenceError: result.error })
      return result.ok
    })
    writes = task.then(() => {})
    return task
  }
  const reload = async () => {
    const ticket = ++version
    publish({ busy: true })
    const [groups] = await Promise.all([api.call('groups.list', {}), readPrefs()])
    if (ticket !== version) return
    publish(groups.ok ? { view: groups.value, busy: false, error: undefined }
      : { view: undefined, busy: false, error: groups.error })
  }
  return {
    subscribe, snapshot: () => state, reload, prefer,
    ensurePrefs: () => { if (!prefsLoaded) void readPrefs() },
    reset: () => {
      // A reconnect may change profiles. Never dispatch a queued write from
      // the previous connection or wait for its in-flight response to finish.
      generation++
      preferenceVersion++
      writes = Promise.resolve()
      prefsLoaded = false
      publish({ view: undefined, prefs: emptyPreferences(), error: undefined, preferenceError: undefined })
      void reload()
    },
  }
}

const stores = new WeakMap<HelperApi, ReturnType<typeof createWorkspace>>()
export function workspace(api: HelperApi) {
  if (!stores.has(api)) stores.set(api, createWorkspace(api))
  return stores.get(api)!
}

export function subscribeEnhanced(api: HelperApi, onChange: (enabled: boolean) => void): () => void {
  const store = workspace(api)
  let last: boolean | undefined
  const sync = () => {
    const enabled = store.snapshot().prefs.enhanced
    if (last === enabled) return
    last = enabled
    onChange(enabled)
  }
  const off = store.subscribe(sync)
  sync()
  store.ensurePrefs()
  return off
}

export function useWorkspace(api: HelperApi) {
  const store = workspace(api)
  const snapshot = React.useSyncExternalStore(store.subscribe, store.snapshot)
  React.useEffect(() => {
    if (!store.snapshot().busy) void store.reload()
  }, [store])
  return { ...snapshot, prefer: store.prefer, reload: store.reload }
}

type CatalogSnapshot = {
  view?: GroupsView
  scope?: string
  byRoute: Map<string, CatalogView>
  errors: Map<string, RpcFailure>
}
export function useCatalogs(api: HelperApi, view: GroupsView | undefined, scope?: string) {
  const [snapshot, set] = React.useState<CatalogSnapshot>()
  React.useEffect(() => {
    if (!view) return
    const controller = new AbortController()
    const { signal } = controller
    const groups = view.groups.filter(g => !scope || g.groupId === scope)
    const byRoute = new Map<string, CatalogView>()
    const errors = new Map<string, RpcFailure>()
    void (async () => {
      // Each local read validates the account. Avoid an unbounded fan-out.
      for (const group of groups) for (const member of group.members) {
        if (!member.source || member.readOnly === 'detached') continue
        const route = member.routeId
        const result = await api.call('catalog.list', {
          route, revision: view.revision, llmRevision: view.llmRevision,
        }, signal)
        if (signal.aborted) return
        if (!result.ok) errors.set(route, result.error)
        else if (result.value?.access === group.access) byRoute.set(route, result.value)
      }
      if (!signal.aborted) set({ view, scope, byRoute, errors })
    })()
    return () => controller.abort()
  }, [api, view, scope])
  return snapshot && snapshot.view === view && snapshot.scope === scope ? snapshot : undefined
}
