/** The update center is shared by all entry points. Loading an inbox or
 * expanding a batch reads local data. Only check() contacts a source. */
import type { ReactElement, ReactNode } from 'react'
import { React } from './runtime.ts'
import type { HelperApi } from './api.ts'
import type { Translate } from './dsh.ts'
import type { BindingDiff, DiffArgs, HelperStatus, ModelDiff, ModelFieldName, Price, RpcFailure, RpcMethods } from '../shared/rpc.ts'
import { MODEL_FIELDS } from '../shared/rpc.ts'
import type { BatchResult, GroupsView, HistoryEntry } from '../shared/updates.ts'
import { Banner, fieldLabel, fmtTime, ProvenanceBadge } from './ui.tsx'
import { diffErrorText, errorText } from './errors.ts'
import { loadPrices } from './prices.ts'
import {
  afterApply, chosen, decide, issueCount, manualAfterApply, outstanding, recommendAll, reviews, selectedPlans,
  unsubmittedAfterApply, type Decisions, type Review, type Unsubmitted,
} from './update-state.ts'
import { Button, More, scope as groupScope } from './controls.tsx'

interface Inputs {
  api: HelperApi
  t: Translate
  view?: GroupsView
  status?: HelperStatus
  reload: () => Promise<void>
}

interface State {
  scope: DiffArgs
  local: BindingDiff[]
  manual: Map<string, BindingDiff>
  unsubmitted: Unsubmitted[]
  decisions: Decisions
  history: HistoryEntry[]
  busy: boolean
  loading: boolean
  readError?: RpcFailure
  error?: RpcFailure
  batch?: BatchResult
  notice?: { key: string; count?: number }
}

export function createReviewStore(api: HelperApi) {
  let state: State = {
    scope: {}, local: [], manual: new Map(), unsubmitted: [], decisions: new Map(), history: [], busy: false, loading: true,
  }
  const listeners = new Set<() => void>()
  let grants = new Map<string, string>()
  let version = 0
  let disposed = false
  function patch(next: Partial<State>) {
    if (disposed) return
    state = { ...state, ...next }
    for (const listener of listeners) listener()
  }
  async function read(view?: GroupsView) {
    if (disposed) return
    const attempt = ++version
    if (view) {
      const current = new Map<string, string>()
      for (const group of view.groups) {
        if (!group.scopeId || group.access === 'binding') continue
        for (const member of group.members) if (member.source && !member.readOnly) {
          current.set(member.routeId, JSON.stringify([group.groupId, group.scopeId, group.access]))
        }
      }
      const expired = new Set([...grants].filter(([route, grant]) => current.get(route) !== grant).map(([route]) => route))
      grants = current
      if (expired.size) patch({
        manual: new Map([...state.manual].filter(([route]) => !expired.has(route))),
        local: state.local.filter(diff => !expired.has(diff.route)),
        decisions: new Map([...state.decisions].filter(([, item]) => !expired.has(item.route))),
      })
    }
    patch({ loading: true, unsubmitted: view ? outstanding(state.unsubmitted, view, []) : state.unsubmitted })
    const pending = await api.call('updates.pending', {})
    if (attempt !== version) return
    const log = await api.call('updates.history', {})
    if (attempt !== version) return
    const local = pending.ok ? pending.value.results : []
    patch({
      local,
      unsubmitted: state.unsubmitted.filter(item => !local.some(diff =>
        diff.route === item.route && diff.revision === item.llmRevision && diff.policyRevision === item.revision)),
      history: log.ok ? log.value : [],
      readError: !pending.ok ? pending.error : !log.ok ? log.error : undefined,
      loading: false,
    })
  }
  function accept(diffs: BindingDiff[]) {
    const manual = new Map(state.manual)
    for (const diff of diffs) {
      if (!diff.scope?.discover) manual.set(diff.route, diff)
    }
    patch({ manual, unsubmitted: state.unsubmitted.filter(item => !manual.has(item.route)) })
  }
  async function run(work: () => Promise<void>) {
    // Multiple mounted entry points and fast repeat clicks share this gate.
    if (disposed || state.busy) return
    patch({ busy: true, error: undefined, batch: undefined, notice: undefined })
    try { await work() } finally { patch({ busy: false }) }
  }
  return {
    snapshot: () => state, patch, read, accept, run,
    dispose() {
      disposed = true
      version++
      state = { scope: {}, local: [], manual: new Map(), unsubmitted: [], decisions: new Map(), history: [], busy: false, loading: true }
      for (const listener of listeners) listener()
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}

const stores = new WeakMap<HelperApi, ReturnType<typeof createReviewStore>>()

export function resetUpdates(api: HelperApi) {
  const store = stores.get(api)
  stores.delete(api)
  store?.dispose()
}

/** The shared cost table only lists configured models. A partial write
 * can also add or restore a priced model. */
export async function writeUpdates(api: HelperApi, args: RpcMethods['updates.apply']['args'] | RpcMethods['updates.undo']['args']) {
  const result = 'plans' in args ? await api.call('updates.apply', args) : await api.call('updates.undo', args)
  if (result.ok && result.value.results.some(row => row.changed > 0)) await loadPrices(api, true)
  return result
}

export function useUpdates(input: Inputs) {
  const { api, view, reload } = input
  const store = stores.get(api) ?? createReviewStore(api)
  stores.set(api, store)
  const state = React.useSyncExternalStore(store.subscribe, store.snapshot)
  React.useEffect(() => { if (view) void store.read(view) }, [store, view])
  const all = React.useMemo(() => reviews(view, state.local, state.manual), [view, state.local, state.manual])
  const remaining = outstanding(state.unsubmitted, view, all)
  const visible = React.useMemo(() => state.scope.route || state.scope.groupId
    ? reviews(view, state.local, state.manual, state.scope) : all, [all, view, state.local, state.manual, state.scope])
  const plans = React.useMemo(() => selectedPlans(visible, state.decisions), [visible, state.decisions])
  const check = (scope: DiffArgs) => store.run(async () => {
    if (!view) return
    store.patch({ scope })
    const result = await api.call('binding.diff', { ...scope, revision: view.revision, llmRevision: view.llmRevision })
    if (!result.ok) {
      const manual = new Map(store.snapshot().manual)
      for (const entry of reviews(view, [], manual, scope)) manual.delete(entry.diff.route)
      store.patch({ manual, error: result.error })
      return
    }
    store.accept(result.value.results)
    if (!result.value.results.length) store.patch({ notice: { key: 'review.noBinding' } })
    await loadPrices(api, true)
    await reload()
  })
  function accept(diff: BindingDiff) {
    store.accept([diff])
    if (!diff.scope?.discover) store.patch({ scope: { route: diff.route }, error: undefined, batch: undefined, notice: undefined })
    if (diff.scope?.discover) void store.read()
  }
  function apply() {
    return store.run(async () => {
      if (!plans.length) return
      const result = await writeUpdates(api, { plans })
      let history: HistoryEntry | undefined
      if (result.ok && result.value.batchId && result.value.results.some(row => row.errorCode || row.skipped)) {
        const log = await api.call('updates.history', {})
        if (log.ok) history = log.value.find(item => item.batchId === result.value.batchId)
      }
      // A changed grant may have removed this plan during the write.
      const current = store.snapshot()
      const active = ({ diff }: Review) => !!diff.planId && current.manual.get(diff.route)?.planId === diff.planId
      const manual = manualAfterApply(current.manual, plans, result)
      store.patch(result.ok ? {
        manual, batch: result.value, decisions: afterApply(current.decisions, visible.filter(active), result.value, history),
        unsubmitted: unsubmittedAfterApply(remaining.filter(item => current.unsubmitted.includes(item)),
          all.filter(active), plans, result.value, history),
      } : { manual, error: result.error })
      await reload()
    })
  }
  function prices(diff: BindingDiff) {
    return store.run(async () => {
      if (!diff.planId) return
      const result = await api.call('updates.confirmPrices', { planId: diff.planId })
      if (!result.ok) return store.patch({ error: result.error })
      store.accept([{ ...diff, priceConfirmation: false }])
      store.patch({ notice: { key: 'sync.confirmedPrices', count: result.value.changed } })
      await loadPrices(api, true)
      await store.read()
    })
  }
  function lock(route: string, model: string, field: ModelFieldName, locked: boolean) {
    return store.run(async () => {
      if (!view) return
      const result = await api.call('binding.lock', {
        route, model, field, locked, revision: view.revision, llmRevision: view.llmRevision,
      })
      store.patch(result.ok ? { notice: { key: 'review.changed' } } : { error: result.error })
      await reload()
    })
  }
  function ignore(entry: Review, row: ModelDiff, kind: 'change' | 'model') {
    return store.run(async () => {
      const value = kind === 'model' ? row.id : row.changeId
      if (!view || !entry.group.confirmed || !value) return
      const result = await api.call('groups.ignore', {
        groupId: entry.group.groupId, revision: view.revision, llmRevision: view.llmRevision,
        rule: { routeId: entry.diff.route, kind, value },
      })
      store.patch(result.ok ? { notice: { key: 'review.changed' } } : { error: result.error })
      await reload()
    })
  }
  return {
    ...input, state, store, visible, plans, check, accept, apply, lock, ignore, prices,
    unsubmitted: outstanding(remaining, view, all, state.scope),
    busy: state.busy, count: issueCount(all) + remaining.reduce((total, item) => total + item.count, 0),
  }
}

type Center = ReturnType<typeof useUpdates>

/** Restrict rendering, never the identities submitted to the Host. */
function List<T>({ rows, render, t }: { rows: T[]; render: (row: T, i: number) => ReactNode; t: Translate }): ReactElement {
  const [limit, setLimit] = React.useState(20)
  return <>
    {rows.slice(0, limit).map(render)}
    <More t={t} total={rows.length} shown={limit} next={() => setLimit(n => n + 20)} />
  </>
}

function Results({ t, batch, undo = false }: { t: Translate; batch: BatchResult; undo?: boolean }): ReactElement {
  return <div role="status">
    {batch.results.map(row => <Banner key={row.route} kind={row.errorCode || row.skipped ? 'warn' : 'ok'}>
      {t(undo ? 'sync.undone' : 'sync.applied', { route: row.route, changed: row.changed, skipped: row.skipped })}
      {row.errorCode && <> · {errorText(t, { code: row.errorCode, message: '', details: {} })}</>}
    </Banner>)}
  </div>
}

type Preview = RpcMethods['updates.previewUndo']['result']
type UndoProps = Pick<Inputs, 'api' | 't' | 'reload'> & { batchId: string; completed?: boolean }

export function UndoPreview(props: UndoProps): ReactElement {
  return <Undo key={props.batchId} {...props} />
}

function Undo({ api, t, batchId, reload, completed }: UndoProps): ReactElement {
  const [preview, setPreview] = React.useState<Preview>()
  const [error, setError] = React.useState<RpcFailure>()
  const [batch, setBatch] = React.useState<BatchResult>()
  const [busy, setBusy] = React.useState(false)
  const trigger = React.useRef<HTMLButtonElement>(null)
  const cancel = () => {
    setPreview(undefined)
    trigger.current?.focus()
  }
  async function open() {
    setBusy(true)
    setError(undefined)
    const result = await api.call('updates.previewUndo', { batchId })
    if (result.ok) setPreview(result.value)
    else setError(result.error)
    setBusy(false)
  }
  async function confirm() {
    if (!preview || busy) return
    setBusy(true)
    const result = await writeUpdates(api, { batchId, token: preview.token })
    setPreview(undefined)
    if (result.ok) setBatch(result.value)
    else setError(result.error)
    await reload()
    setBusy(false)
  }
  return <div className="dmh-undo" onKeyDown={e => {
    if (e.key === 'Escape' && preview && !busy) { e.stopPropagation(); cancel() }
  }}>
    {!completed && <button type="button" ref={trigger} className="dmh-button" aria-expanded={!!preview} disabled={busy}
      onClick={() => preview ? cancel() : void open()}>{busy ? t('busy') : t('review.preview')}</button>}
    {error && <Banner kind="err">{errorText(t, error)}</Banner>}
    {batch && <Results t={t} batch={batch} undo />}
    {preview && !completed && <div className="dmh-group">
      <strong>{t('review.revert', { count: preview.items.filter(item => !item.reason).length })}</strong>
      <div className="dmh-hint">{t('review.undoHint')}</div>
      <List t={t} rows={preview.items} render={(item, i) => <div key={i} className="dmh-row">
        <span className="dmh-mono">{item.routeId} · {item.modelId}</span>
        <span>{item.field === 'add' || item.field === 'remove' ? t('review.reverse.' + item.field) : fieldLabel(t, item.field)}</span>
        {item.reason && <span className="dmh-warn">{t('review.skip.' + item.reason)}</span>}
      </div>} />
      <div className="dmh-actions">
        <button type="button" className="dmh-button" onClick={cancel} disabled={busy}>{t('cancel')}</button>
        <button type="button" className="dmh-button dmh-button-danger" onClick={() => { void confirm() }}
          disabled={busy || !preview.items.some(item => !item.reason)}>{t('sync.undo')}</button>
      </div>
    </div>}
  </div>
}

function display(value: unknown): string {
  if (value === undefined) return '—'
  return typeof value === 'string' ? value : JSON.stringify(value)
}

function rates(t: Translate, price?: Price): string {
  if (!price) return '—'
  return [price, ...price.tiers ?? []].map(rate =>
    ('inputTokensAbove' in rate ? '>' + rate.inputTokensAbove + ' · ' : '') +
    t('prices.summary', { input: rate.input, output: rate.output, cacheRead: rate.cacheRead ?? '—', cacheWrite: rate.cacheWrite ?? '—' })
  ).join(' / ')
}

function ChangeRow({ center, entry, row }: { center: Center; entry: Review; row: ModelDiff }): ReactElement {
  const { t, busy, state, store } = center
  const { diff, group } = entry
  const editable = !!diff.planId && !busy
  const add = row.kind === 'added' || row.kind === 'candidate'
  const remove = row.kind === 'removed'
  const conflict = row.kind === 'conflict'
  const choose = (field: ModelDiff['fields'][number] | undefined, checked: boolean) =>
    store.patch({ decisions: decide(store.snapshot().decisions, diff, row, field, checked) })
  return <div className="dmh-review-item">
    <div className="dmh-row dmh-spread">
      <label className="dmh-check">
        {(add || remove) && <input type="checkbox" disabled={!editable} checked={chosen(state.decisions, entry, row)}
          aria-label={t(remove ? 'review.remove' : 'review.add', { model: row.id, route: diff.route })}
          onChange={e => choose(undefined, e.target.checked)} />}
        <strong className="dmh-mono">{row.id}</strong>
        {conflict && <span className="dmh-badge dmh-badge-warn">{t('review.conflict')}</span>}
      </label>
      {group.confirmed && <div className="dmh-row">
        {row.changeId && <button type="button" className="dmh-link" disabled={busy}
          onClick={() => { void center.ignore(entry, row, 'change') }}>
          {t(add ? 'review.skipChange' : 'review.keep')}
        </button>}
        <button type="button" className="dmh-link" disabled={busy}
          onClick={() => { void center.ignore(entry, row, 'model') }}>{t('review.ignore')}</button>
      </div>}
    </div>
    {row.requiresRouteChoice && <div className="dmh-warn">{t('review.choice', { route: diff.route, api: diff.api })}</div>}
    {remove && <div className="dmh-warn">
      {t(diff.catalog?.access === 'go-account' ? 'review.invisible' : 'review.missing')} {t('diff.removedHint')}
    </div>}
    {add ? <details>
      <summary>{t('review.parameters', { api: diff.api })}</summary>
      {row.fields.map(f => <div className="dmh-row" key={f.field}>
        {fieldLabel(t, f.field)} <span className="dmh-mono">{display(f.new)}</span>
        <ProvenanceBadge t={t} provenance={f.provenance} />
      </div>)}
    </details> : row.fields.map(f => <div key={f.field} className="dmh-review-field">
      <label className="dmh-check">
        <input type="checkbox" disabled={!editable || diff.locked.includes(row.id + '/' + f.field)}
          checked={chosen(state.decisions, entry, row, f)}
          aria-label={t('review.use', { model: row.id, route: diff.route, field: fieldLabel(t, f.field) })}
          onChange={e => choose(f, e.target.checked)} />
        {fieldLabel(t, f.field)}
      </label>
      <div className="dmh-review-values">
        {conflict && <div>
          <div className="dmh-muted">{t('review.baseline')}</div>
          <div className="dmh-mono">{display(f.baseline)}</div>
        </div>}
        <div>
          <div className="dmh-muted">{t('review.current')}</div>
          <div className="dmh-mono">{display(f.old)}</div>
        </div>
        <div>
          <div className="dmh-muted">{t('review.source')} <ProvenanceBadge t={t} provenance={f.provenance} /></div>
          <div className="dmh-mono dmh-new">{f.new === undefined ? t('review.clear') : display(f.new)}</div>
        </div>
      </div>
      <button type="button" className="dmh-link" disabled={busy}
        onClick={() => { void center.lock(diff.route, row.id, f.field, true) }}>{t('diff.lockField')}</button>
    </div>)}
  </div>
}

function Prices({ center, entry }: { center: Center; entry: Review }): ReactElement {
  const { t, busy, state } = center
  const { diff } = entry
  // A whole-plan price confirmation must never be submitted while a
  // narrower filter hides part of the same plan.
  const complete = !state.scope.modelId || state.scope.modelId === diff.scope?.modelId
  return <details>
    <summary>{t('diff.priceChanges')} · {diff.priceChanges.length} · {t(diff.priceConfirmation ? 'review.toConfirm' : 'review.refreshed')}</summary>
    <div className="dmh-hint">{t('review.unit')}</div>
    <List t={t} rows={diff.priceChanges} render={price => <div key={price.id} className="dmh-review-item">
      <strong className="dmh-mono">{price.id}</strong>
      {price.overridden && <span className="dmh-badge">{t('diff.priceOverridden')}</span>}
      <div className="dmh-mono">{rates(t, price.old)} → {rates(t, price.new)}</div>
    </div>} />
    {diff.priceConfirmation && diff.planId && complete &&
      <button type="button" className="dmh-button" disabled={busy}
        onClick={() => { void center.prices(diff) }}>{t('sync.confirmPrices')} ({diff.priceChanges.length})</button>}
  </details>
}

function RouteRows({ center, entry, additions }: { center: Center; entry: Review; additions?: boolean }): ReactElement {
  const { t, busy } = center
  const { diff, group } = entry
  const rows = additions ? entry.additions : entry.changes
  const fresh = diff.planId && !diff.error
  const reason = diff.staleReason && (/^HTTP \d+$/.test(diff.staleReason)
    ? diff.staleReason : t('review.issue.' + diff.staleReason))
  return <section className="dmh-review-route">
    <div className="dmh-row dmh-spread">
      <div className="dmh-row">
        <strong>{group.name}</strong><span className="dmh-mono">{diff.route}</span>
        {diff.catalog && <span className="dmh-badge">{t('sync.' + diff.catalog.access)}</span>}
      </div>
      {!fresh && <button type="button" className="dmh-button" disabled={busy}
        onClick={() => { void center.check({ route: diff.route, modelId: center.state.scope.modelId }) }}>{t('diff.recheck')}</button>}
    </div>
    {diff.error ? <Banner kind="err">{diffErrorText(t, diff)} {reason && (diff.fetchedAt
      ? t('diff.stale', { time: fmtTime(diff.fetchedAt, t), reason }) : t('review.noCache', { reason }))}</Banner> : <>
      <div className="dmh-muted">{t('time.checked', { time: fmtTime(diff.catalog?.validatedAt, t) })} · {t('diff.online', { time: fmtTime(diff.fetchedAt, t) })}</div>
      {!fresh && <div className="dmh-hint">{t('review.local')}</div>}
      <List t={t} rows={rows} render={row => <ChangeRow key={row.id} center={center} entry={entry} row={row} />} />
      {!additions && diff.priceConfirmation && diff.priceChanges.length > 0 && <Prices center={center} entry={entry} />}
    </>}
    {!additions && diff.catalog?.issues?.length ? <details>
      <summary className="dmh-warn">{t('review.issues', { count: diff.catalog.issues.length })}</summary>
      <List t={t} rows={diff.catalog.issues} render={(item, i) => <div key={i} className="dmh-row">
        <span className="dmh-mono">{item.modelId}</span>{t('review.issue.' + item.reason)}
        {item.detail && <span>{t('review.issue.' + item.detail)}</span>}
      </div>} />
    </details> : null}
  </section>
}

function Locks({ center }: { center: Center }): ReactElement | null {
  const { visible, busy, t, state, status, view } = center
  const { scope } = state
  // A no-store catalog may have no local pending rows, even after a lock.
  const known = new Map(status?.bindings.map(binding => [binding.route, binding.locked]))
  for (const { diff } of visible) known.set(diff.route, diff.locked)
  const locks: { route: string; model: string; field: ModelFieldName }[] = []
  for (const group of view?.groups ?? []) {
    if (scope.groupId && group.groupId !== scope.groupId) continue
    for (const { routeId: route, source, readOnly } of group.members) {
      if (!source || readOnly || (scope.route && scope.route !== route)) continue
      for (const id of known.get(route) ?? []) {
        const field = MODEL_FIELDS.find(name => id.endsWith('/' + name))
        const model = id.slice(0, id.lastIndexOf('/'))
        if (field && (!scope.modelId || model === scope.modelId)) locks.push({ route, model, field })
      }
    }
  }
  if (!locks.length) return null
  return <details>
    <summary>{t('diff.lockedNote', { count: locks.length })}</summary>
    <List t={t} rows={locks} render={({ route, model, field }) =>
      <div className="dmh-row" key={JSON.stringify([route, model, field])}>
        <span className="dmh-mono">{route} · {model}</span>{fieldLabel(t, field)}
        <button type="button" className="dmh-link" disabled={busy}
          onClick={() => { void center.lock(route, model, field, false) }}>{t('diff.unlockField')}</button>
      </div>} />
  </details>
}

function History({ center }: { center: Center }): ReactElement {
  const { t, state, api, reload } = center
  return <section>
    <h3>{t('review.history')}</h3>
    {!state.history.length && <div className="dmh-muted">{t('review.noHistory')}</div>}
    <List t={t} rows={state.history} render={row => <div className="dmh-review-item" key={row.batchId}>
      <details>
        <summary>
          {fmtTime(row.writtenAt ?? row.createdAt, t)} · {t('review.origin.' + row.origin)} · {t('review.actions', { count: row.items.length })}
          {' · '}<span className="dmh-mono">{[...new Set(row.items.map(item => item.routeId))].join(', ')}</span>
          {row.items.some(item => item.status === 'conflict' || item.status === 'failed') && <span className="dmh-warn"> · {t('review.partial')}</span>}
          {row.items.every(item => item.status === 'undone') && <span className="dmh-muted"> · {t('review.status.undone')}</span>}
        </summary>
        <List t={t} rows={row.items} render={(item, i) => <div key={i} className="dmh-row">
          <span className="dmh-mono">{item.routeId} · {item.modelId}</span>
          {item.field === 'add' || item.field === 'remove' ? t('review.action.' + item.field) : fieldLabel(t, item.field)}
          <span className="dmh-badge">{t('review.status.' + item.status)}</span>
        </div>} />
        {!row.undoOf && <UndoPreview api={api} t={t} batchId={row.batchId} reload={reload}
          completed={!row.items.some(item => item.status === 'applied')} />}
      </details>
    </div>} />
  </section>
}

export function Updates(center: Center): ReactElement {
  const { t, view, state, store, busy, plans, visible, count, check, apply } = center
  const { scope } = state
  const groups = view?.groups.filter(g => g.members.some(member => member.source)) ?? []
  const active = groups.find(group => scope.groupId === group.groupId || group.members.some(member => member.routeId === scope.route))
  const missing = (scope.groupId || scope.route) && !active
  const narrowScope = missing || (scope.route && (scope.modelId || active?.confirmed))
  const changes = visible.filter(row => row.changes.length || row.diff.error ||
    (row.diff.priceConfirmation && row.diff.priceChanges.length) || row.diff.catalog?.issues?.length)
  const refreshed = visible.filter(row => !row.diff.priceConfirmation && row.diff.priceChanges.length)
  const news = visible.filter(row => row.additions.length)
  const selection = plans.flatMap(p => p.selection.map(item => ({ ...item, route: p.route })))
  const hasPending = issueCount(visible) > 0 || center.unsubmitted.length > 0
  return <div className="dmh-review" aria-busy={busy}>
    <div className="dmh-row dmh-spread">
      <div>
        <div className="dmh-hint">{t(view?.enabled ? 'review.on' : 'review.off', { hours: view?.intervalHours ?? 24 })}</div>
        <div className="dmh-hint">{t('review.scopeHint')}</div>
      </div>
      <div className="dmh-row">
        <select className="dmh-select" aria-label={t('review.scope')} value={narrowScope ? 'current' : active?.groupId ?? ''} disabled={busy}
          onChange={e => {
            const group = groups.find(g => g.groupId === e.target.value)
            store.patch({ scope: group ? groupScope(group) : {}, error: undefined, batch: undefined, notice: undefined })
          }}>
          <option value="">{t('review.all')}</option>
          {narrowScope && <option disabled value="current">{scope.route ?? scope.groupId} {scope.modelId}</option>}
          {groups.map(group => <option key={group.groupId} value={group.groupId}>
            {group.name} · {group.members[0]?.routeId}
          </option>)}
        </select>
        <Button primary disabled={busy || !groups.length || !!missing} onClick={() => { void check(scope) }}>
          {t(!active ? 'footer.checkAll' : scope.modelId || scope.route ? 'diff.recheck' : 'sync.check')}
        </Button>
      </div>
    </div>
    {(scope.route || scope.groupId) && <div className="dmh-row">
      <span className="dmh-mono">{scope.route} {scope.modelId}</span>
      <button type="button" className="dmh-link" disabled={busy} onClick={() => store.patch({ scope: {} })}>
        {t('review.showAll', { count })}
      </button>
    </div>}
    <div role="status">
      {(busy || state.loading) && <span className="dmh-muted">{t('busy')}</span>}
      {state.error && <Banner kind="err">{errorText(t, state.error)}</Banner>}
      {state.readError && <Banner kind="err">
        {errorText(t, state.readError)}{' '}
        <button type="button" className="dmh-link" disabled={busy} onClick={() => { void store.read() }}>{t('retry')}</button>
      </Banner>}
      {state.notice && <Banner kind="ok">{t(state.notice.key, { count: state.notice.count ?? 0 })}</Banner>}
      {state.batch && <Results t={t} batch={state.batch} />}
      {!state.loading && !busy && center.unsubmitted.map(item => <Banner key={item.route} kind="warn">
        {t('review.unsubmitted', { route: item.route, count: item.count })}{' '}
        <Button onClick={() => { void check({ route: item.route }) }}>{t('diff.recheck')}</Button>
      </Banner>)}
    </div>
    {!state.loading && !busy && !state.readError && !state.error && !hasPending &&
      <div className="dmh-review-empty">
        {t(!groups.length || missing ? 'review.noBinding' : visible.length ? 'diff.empty' : 'review.notChecked')}
        {visible.length > 0 && <div className="dmh-muted">
          {visible.map(({ diff }) => <div key={diff.route}>
            {diff.route} · {t('time.checked', { time: fmtTime(diff.catalog?.validatedAt, t) })}
          </div>)}
        </div>}
      </div>}
    {changes.length > 0 && <section>
      <h3>{t('review.required')}</h3>
      {changes.some(entry => entry.changes.length) && <div className="dmh-hint">{t('review.hint')}</div>}
      {changes.map(entry => <RouteRows key={JSON.stringify([entry.diff.route, entry.diff.planId])} center={center} entry={entry} />)}
    </section>}
    <Locks center={center} />
    {news.length > 0 && <section>
      <h3>{t('review.new')}</h3>
      {news.map(entry => <RouteRows key={JSON.stringify([entry.diff.route, entry.diff.planId])} center={center} entry={entry} additions />)}
    </section>}
    {visible.some(entry => entry.diff.planId && (entry.changes.length || entry.additions.length)) && <div className="dmh-review-apply">
      {selection.length > 0 && <details>
        <summary>{t('review.scopeApply', { count: selection.length, routes: plans.length })}</summary>
        <List t={t} rows={selection} render={(item, i) => <div key={i} className="dmh-row">
          <span className="dmh-mono">{item.route} · {item.id}</span>
          {item.fields?.map(field => fieldLabel(t, field)).join(', ') ?? t('review.action.' + item.mode)}
        </div>} />
      </details>}
      <div className="dmh-actions">
        <Button primary disabled={busy || !selection.length} onClick={() => { void apply() }}>{t('diff.apply')} ({selection.length})</Button>
        <Button disabled={busy} onClick={() => store.patch({ decisions: recommendAll(state.decisions, visible, true) })}>
          {t('review.recommend')}
        </Button>
        <Button disabled={busy || !selection.length} onClick={() => store.patch({ decisions: recommendAll(state.decisions, visible, false) })}>
          {t('diff.unselectAll')}
        </Button>
        {selection.some(row => row.mode === 'remove') && <span className="dmh-warn">{t('review.deleting', {
          count: selection.filter(row => row.mode === 'remove').length,
        })}</span>}
      </div>
    </div>}
    {refreshed.map(entry => <div key={entry.diff.route} className="dmh-row">
      <span className="dmh-mono">{entry.diff.route}</span>
      <Prices center={center} entry={entry} />
    </div>)}
    <History center={center} />
  </div>
}
