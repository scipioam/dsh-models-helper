import { React } from './runtime.ts'
import type { HelperApi } from './api.ts'
import type { Translate } from './dsh.ts'
import type { BatchResult, CatalogView, ModelRef, Policy } from '../shared/updates.ts'
import type { BindingDiff, RpcFailure } from '../shared/rpc.ts'
import { modelKey } from '../shared/preferences.ts'
import { aggregate, batchPage, blocked, filterRows, previewAdd, quote, rowsFor, type Filter, type Preview, type Row } from './library.ts'
import { useCatalogs, workspace } from './workspace.ts'
import { Banner, Failure, fmtTime, fieldText, fieldLabel, ProvenanceBadge } from './ui.tsx'
import { diffErrorText, errorText } from './errors.ts'
import { Button, More, Search, Tabs, scope, target, versions, type GroupProps, type PageProps } from './controls.tsx'
import { UndoPreview, writeUpdates } from './Updates.tsx'
import { PolicyForm } from './Management.tsx'
import { loadPrices } from './prices.ts'

function Rates({ row, t }: { row: Row; t: Translate }) {
  const price = quote(row)
  return <span className="dmh-rates">
    {price ? row.detail?.quoteStatus === 'free' ? t('app.free') : price.input + ' / ' + price.output : '—'}
    {row.detail?.quoteStatus === 'unknown' && <small>{t('app.unpriced')}</small>}
  </span>
}

function ModelDetails(p: GroupProps & { row: Row; library: boolean }) {
  const { row, t, api, group } = p
  const { detail, catalog, modelId, routeId, member } = row
  const [canonical, set] = React.useState(row.canonicalId ?? '')
  const [follow, setFollow] = React.useState<Policy>()
  const local = !catalog || catalog.access === group.access
  const editable = local && group.confirmed && !member.readOnly
  const vendor = detail?.subscriptionVendor ?? (group.access === 'binding' ? detail?.vendor : undefined)
  const hidden = p.prefs.hidden.some(r => modelKey(r) === modelKey(row))
  const costs = quote(row)
  return <div className="dmh-note dmh-stack">
    <div>
      <b>{group.name}</b> · {routeId} / {modelId}
      <small>{[vendor, detail?.family, detail?.version, row.canonicalId, member.api].filter(Boolean).join(' · ')}</small>
      <small>{[detail?.input?.join(', '), detail?.reasoning ? t('app.reasoning') : '', detail?.reasoningEfforts?.join(', ')].filter(Boolean).join(' · ')}</small>
    </div>
    <div>{t('app.rates')} · <Rates row={row} t={t} />
      {costs?.tiers?.map(tier => <small key={tier.inputTokensAbove}>&gt; {tier.inputTokensAbove} · {tier.input} / {tier.output}</small>)}
      {catalog && <small>{t('sync.' + catalog.access)} · {fmtTime(catalog.fetchedAt, t)} · {catalog.endpoint}</small>}
      {catalog && !catalog.complete && <small>{t('reason.stale')}</small>}
    </div>
    <div className="dmh-row">
      {p.library && <Button onClick={() => p.showGroup(group, row.configured ? 'mine' : 'add', modelId)}>
        {t(row.configured ? 'app.manage' : 'sync.discover')}
      </Button>}
      <Button onClick={() => p.prefer({ kind: 'hide', ref: { routeId, modelId }, enabled: !hidden })}>
        {t(hidden ? 'app.show' : 'app.hide')}
      </Button>
      {local && member.source && !member.readOnly && row.configured &&
        <Button disabled={p.busy} onClick={() => p.check({ route: routeId, modelId })}>{t('card.check')}</Button>}
      {editable && !detail?.ignored && <Button disabled={p.busy} onClick={() => p.save(() =>
        api.call('groups.ignore', { ...target(p), rule: { routeId, kind: 'model', value: modelId } }))}>{t('review.ignore')}</Button>}
      {detail?.ignored && <Button onClick={() => p.showGroup(group, 'policy')}>{t('app.restore')}</Button>}
    </div>
    {editable && <details>
      <summary>{t('app.identity')}</summary>
      <p>{t('app.identityHint')}</p>
      <input className="dmh-input" aria-label={t('app.identity')} maxLength={500} value={canonical} onChange={e => set(e.target.value)} />
      <Button disabled={p.busy || !!canonical.trim() && !/^[^/\s]+\/[^/\s]+$/.test(canonical.trim())}
        onClick={() => p.save(() => api.call('groups.map', { ...target(p), routeId, modelId, canonicalId: canonical.trim() || undefined }))}>
        {t(canonical.trim() ? 'app.save' : 'app.reset')}
      </Button>
    </details>}
    {editable && (vendor || detail?.family) && <div className="dmh-row">
      {(['vendor','family'] as const).map(kind => {
        const value = kind === 'vendor' ? vendor : detail?.family
        return value && <React.Fragment key={kind}>
          <Button onClick={() => setFollow({ mode: 'subscribe', [kind]: value, additions: 'notify', fields: group.policy.fields })}>
            {t('app.follow', { value })}
          </Button>
          <Button disabled={p.busy} onClick={() => p.save(() => api.call('groups.ignore', {
            ...target(p), rule: { kind, value, routeId },
          }))}>{t('app.ignoreValue', { value })}</Button>
        </React.Fragment>
      })}
    </div>}
    {follow && <div>
      <p>{t('app.followHint')}</p>
      <PolicyForm key={JSON.stringify(follow)} {...p} initial={follow} />
      <Button onClick={() => setFollow(undefined)}>{t('cancel')}</Button>
    </div>}
  </div>
}

type AddAction = { pick: (row: Row) => void; selected?: Map<string, ModelRef>; busy: boolean }
function ModelLine(p: PageProps & { row: Row; library?: boolean; action?: AddAction }) {
  const { row, t, prefs, action } = p
  const [expanded, toggle] = React.useState(false)
  const key = modelKey(row)
  const favorite = prefs.favorites.some(ref => modelKey(ref) === key)
  const reason = action ? blocked(row) : row.member.readOnly
  const button = React.useRef<HTMLButtonElement>(null)
  const name = row.name
  return <div className="dmh-model" onKeyDown={e => {
    if (expanded && e.key === 'Escape' && !e.nativeEvent.isComposing) {
      e.stopPropagation(); toggle(false); button.current?.focus()
    }
  }}>
    <div className="dmh-line">
      {row.configured && <button type="button" className="dmh-star" aria-label={t('app.star', { name, route: row.routeId })}
        aria-pressed={favorite} onClick={() => p.prefer({ kind: 'favorite', ref: { routeId: row.routeId, modelId: row.modelId }, enabled: !favorite })}>
        {favorite ? '★' : '☆'}
      </button>}
      {action?.selected && !reason && <input type="checkbox" aria-label={t('app.pick', { name, route: row.routeId })}
        checked={action.selected.has(key)} disabled={action.busy} onChange={() => action.pick(row)} />}
      <button type="button" className="dmh-name" ref={button} aria-expanded={expanded} onClick={() => toggle(!expanded)}>
        <b>{name}</b>
        {name !== row.modelId && <small>{row.modelId}</small>}
        {p.library && <small>{row.group.name} · {row.routeId}</small>}
        {!p.library && action && row.group.members.length > 1 && <small>{row.routeId}</small>}
        {row.catalog && row.catalog.access !== 'go-account' && (action || p.library && !row.configured) && <small>{t('app.publicNote')}</small>}
        {reason && <small>{t('reason.' + reason)}</small>}
        {row.detail?.deleted && !reason && <small>{t('app.deleted')}</small>}
      </button>
      <div className="dmh-secondary"><Rates row={row} t={t} /></div>
      {action && !action.selected && !reason && <Button disabled={action.busy} onClick={() => action.pick(row)}>{t('app.addOne')}</Button>}
      {p.library && !row.configured && !blocked(row) && <Button onClick={() => p.showGroup(row.group, 'add', row.modelId)}>
        {t('sync.discover')}</Button>}
    </div>
    {expanded && <ModelDetails key={row.group.scopeId ?? row.group.groupId} {...p} group={row.group} library={!!p.library} />}
  </div>
}

interface FilterProps {
  t: Translate
  query: string
  set: (q: string) => void
  value: Filter
  choose: (f: Filter) => void
  discover: boolean
}
function Filters(p: FilterProps) {
  return <div className="dmh-row">
    <Search label={p.t('app.findModel')} value={p.query} set={p.set} />
    <select className="dmh-select" aria-label={p.t('app.filter')} value={p.value} onChange={e => p.choose(e.target.value as Filter)}>
      {['all', ...(p.discover ? ['available'] : ['favorites','recent']), 'image','reasoning','hidden'].map(f =>
        <option key={f} value={f}>{p.t('app.' + f)}</option>)}
    </select>
  </div>
}

function CatalogStatus({ catalogs, t, reload }: { catalogs: ReturnType<typeof useCatalogs>; t: Translate; reload: () => Promise<void> }) {
  if (!catalogs) return <small role="status">{t('busy')}</small>
  return <>
    {[...catalogs.errors].map(([route, error]) => <Banner key={route} kind="err">
      {route} · {errorText(t, error)} <Button onClick={reload}>{t('retry')}</Button>
    </Banner>)}
    {[...catalogs.byRoute].filter(([, c]) => !c.complete || !c.online).map(([route, c]) =>
      <Banner kind="warn" key={route}>{route} · {t('reason.stale')} · {fmtTime(c.fetchedAt, t)}</Banner>)}
  </>
}

export function Library(p: PageProps) {
  const { t, view, api } = p
  const [discover, browse] = React.useState(false)
  const [combined, combine] = React.useState(true)
  const [query, set] = React.useState('')
  const [filter, choose] = React.useState<Filter>('all')
  const [limit, more] = React.useState(30)
  const [provider, select] = React.useState('')
  const catalogs = useCatalogs(api, view)
  const rows = view.groups.filter(g => !provider || provider === g.groupId)
    .flatMap(g => rowsFor(g, catalogs?.byRoute ?? new Map(), discover))
  const entries = aggregate(filterRows(rows, query, filter, p.prefs), combined)
  const active = view.groups.find(g => g.groupId === provider)
  return <div className="dmh-stack">
    <div className="dmh-row dmh-spread">
      <Tabs value={discover ? 'discover' : 'mine'} set={v => {
        browse(v === 'discover'); more(30); choose('all')
      }} label={t('app.library')} items={[[ 'mine', t('app.mine') ], [ 'discover', t('app.discover') ]]} />
      <div className="dmh-seg">{[true, false].map(value => <Button key={String(value)} aria-pressed={combined === value}
        onClick={() => combine(value)}>{t(value ? 'app.combined' : 'app.separate')}</Button>)}</div>
    </div>
    <div className="dmh-row">
      <Filters t={t} query={query} set={v => { set(v); more(30) }} value={filter} choose={choose} discover={discover} />
      <select className="dmh-select" aria-label={t('app.groups')} value={provider} onChange={e => select(e.target.value)}>
        <option value="">{t('review.all')}</option>
        {view.groups.filter(g => g.members.some(m => m.configured || m.source)).map(g =>
          <option key={g.groupId} value={g.groupId}>{g.name} · {g.members[0]?.routeId}</option>)}
      </select>
      {active && discover && <Button onClick={() => p.showGroup(active, 'add', query)}>{t('sync.discover')}</Button>}
    </div>
    <CatalogStatus catalogs={catalogs} t={t} reload={p.reload} />
    {discover && <small>{t('app.local')}</small>}
    <div>
      <small>{t('app.rates')}</small>
      {entries.slice(0, limit).map(bucket => {
        const first = bucket[0]!
        if (bucket.length === 1) return <ModelLine {...p} library row={first} key={modelKey(first)} />
        return <details key={JSON.stringify(bucket.map(modelKey))}>
          <summary>{first.canonicalId} · {t('app.channels', { n: bucket.length })}</summary>
          {bucket.map(row => <ModelLine {...p} library row={row} key={modelKey(row)} />)}
        </details>
      })}
      <More t={t} shown={limit} total={entries.length} next={() => more(limit + 30)} />
      {!entries.length && catalogs && <div className="dmh-empty">{t('app.noMatch')}
        <Button onClick={() => { set(''); choose('all'); select('') }}>{t('app.clear')}</Button>
        <Button onClick={p.native}>{t('app.native')}</Button>
      </div>}
    </div>
  </div>
}

// Keep only IDs and selection mode across navigations. Never persist a plan,
// quote or private response, or transfer drafts to a new account grant.
interface Draft { selected: Map<string, ModelRef>; batch: boolean; query: string }
const drafts = new WeakMap<HelperApi, Map<string, Draft>>()
export function clearDrafts(api: HelperApi) { drafts.delete(api) }
function useDraft(p: GroupProps & { discover: boolean; initialQuery?: string }) {
  const key = JSON.stringify([p.group.groupId, p.group.scopeId, p.discover])
  const cache = drafts.get(p.api) ?? new Map<string, Draft>()
  drafts.set(p.api, cache)
  const [draft, set] = React.useState<Draft>(() => {
    const saved = cache.get(key)
    return { selected: saved?.selected ?? new Map(), batch: saved?.batch ?? false, query: p.initialQuery ?? saved?.query ?? '' }
  })
  const current = React.useRef(draft)
  React.useLayoutEffect(() => { cache.set(key, current.current) }, [cache, key])
  return [draft, (patch: Partial<Draft>) => {
    if (cache.get(key) !== current.current) return
    const next = { ...current.current, ...patch }
    current.current = next
    cache.set(key, next)
    set(next)
  }] as const
}

export function Models(p: GroupProps & { discover: boolean; initialQuery?: string }) {
  const { api, group, t, discover, prefs } = p
  const [draft, edit] = useDraft(p)
  const { query, selected, batch } = draft
  const [filter, choose] = React.useState<Filter>('all')
  const [limit, more] = React.useState(30)
  const [busy, setBusy] = React.useState(false)
  const [error, fail] = React.useState<RpcFailure>()
  const [diffs, setDiffs] = React.useState<BindingDiff[]>([])
  const [browse, showPublic] = React.useState<Map<string, CatalogView>>()
  const [preview, show] = React.useState<Preview>()
  const [result, report] = React.useState<BatchResult>()
  const controller = React.useRef<AbortController>()
  const catalogs = useCatalogs(api, p.view, group.groupId)
  const current = diffs.filter(d => d.revision === p.view.llmRevision && d.policyRevision === p.view.revision)
  const data = new Map(browse ?? catalogs?.byRoute)
  if (!browse) for (const d of current) if (d.temporaryCatalog) data.set(d.route, d.temporaryCatalog)
  const rows = filterRows(rowsFor(group, data, discover), query, filter, prefs)
  const page = rows.slice(0, limit)
  const { hidden, visible } = batchPage(page, selected)
  const writable = group.members.some(m => m.source && !m.readOnly)
  const focus = React.useRef<HTMLDivElement>(null)
  React.useLayoutEffect(() => () => controller.current?.abort(), [])
  // Revisions can change in the settings panel while an add preview is open.
  const stale = !!preview && preview.plans.some(plan => !current.some(d => d.planId === plan.planId))
  React.useLayoutEffect(() => {
    if (stale) {
      show(undefined)
      fail({ code: 'models-helper/revision', message: '', details: {} })
    } else if (preview) focus.current?.focus()
  }, [preview, stale])
  const execute = async (work: (signal: AbortSignal) => Promise<void>) => {
    if (controller.current) return
    const request = controller.current = new AbortController()
    setBusy(true); fail(undefined); report(undefined)
    try { await work(request.signal) }
    finally { controller.current = undefined; setBusy(false) }
  }
  const commit = async (changes: Preview, quick: boolean) => {
    const plans = changes.plans.map(plan => quick ? { ...plan, quickAdd: true as const } : plan)
    const response = await writeUpdates(api, { plans })
    show(undefined)
    setDiffs([])
    if (response.ok) {
      report(response.value)
      const ok = new Set(response.value.results.filter(r => !r.errorCode && !r.skipped).map(r => r.route))
      const remaining = new Map(selected)
      for (const row of changes.entries) if (ok.has(row.routeId)) remaining.delete(modelKey(row))
      edit({ selected: remaining, batch: batch && remaining.size > 0 })
    } else fail(response.error)
    await p.reload()
  }
  const prepare = (refs?: ModelRef[]) => execute(async signal => {
    let plans = current
    if (!refs || !plans.length || plans.some(d => !!d.error)) {
      const r = await api.call('binding.diff', { ...scope(group), ...versions(p), discover: true }, signal)
      if (signal.aborted) return
      if (!r.ok) { fail(r.error); setDiffs([]); return }
      plans = r.value.results
      setDiffs(plans)
      await p.reload()
      await loadPrices(api, true)
    }
    if (!refs || signal.aborted) return
    const latest = workspace(api).snapshot().view
    if (!latest || latest.revision !== p.view.revision || latest.llmRevision !== p.view.llmRevision ||
        !latest.groups.some(g => g.groupId === group.groupId && g.scopeId === group.scopeId)) {
      fail({ code: 'models-helper/revision', message: '', details: {} })
      return
    }
    const changes = previewAdd(group, refs, plans)
    if (group.confirmed && !batch && changes.entries.length === 1 && !changes.skipped.length && changes.entries[0]?.row.quickAdd)
      await commit(changes, true)
    else show(changes)
  })
  const publicList = () => execute(async signal => {
    const r = await api.call('catalog.public', target(p), signal)
    if (signal.aborted) return
    if (r.ok) showPublic(new Map(r.value.map(c => [c.routeId, c])))
    else fail(r.error)
  })
  const pick = (row: Row) => {
    if (blocked(row)) return
    if (!batch) void prepare([{ routeId: row.routeId, modelId: row.modelId }])
    else edit({ selected: batchPage([row], selected, !selected.has(modelKey(row))).next })
  }
  const locked = busy || !!preview || p.busy
  const canBatch = discover && writable && !browse
  return <div className="dmh-stack">
    {discover && writable && <div>
      <div className="dmh-row">
        <strong>{t('sync.' + (browse ? 'go-public' : group.access))}</strong>
        {!browse && <Button primary disabled={locked} onClick={() => prepare()}>{t('app.refreshCatalog')}</Button>}
        {group.access === 'go-account' && <Button disabled={locked} onClick={() => browse ? showPublic(undefined) : publicList()}>
          {t(browse ? 'sync.go-account' : 'app.publicSearch')}</Button>}
      </div>
      <small>{t(browse ? 'reason.public' : 'app.addHint')}</small>
    </div>}
    {busy && <span role="status">{t('busy')}</span>}
    <Failure t={t} error={error} />
    {!browse && <CatalogStatus catalogs={catalogs} t={t} reload={p.reload} />}
    {browse && [...browse].filter(([, c]) => !c.complete || !c.online).map(([route, c]) =>
      <Banner kind="warn" key={route}>{route} · {t('reason.stale')} · {fmtTime(c.fetchedAt, t)}
        <Button disabled={locked} onClick={publicList}>{t('retry')}</Button>
      </Banner>)}
    {current.filter(d => d.error).map(d => <Banner kind="err" key={d.route}>{d.route} · {diffErrorText(t, d)}
      <Button disabled={locked} onClick={() => prepare()}>{t('retry')}</Button>
    </Banner>)}
    {result && <div role="status">
      {result.results.map(r => <Banner key={r.route} kind={r.errorCode || r.skipped ? 'warn' : 'ok'}>
        {t('sync.applied', { route: r.route, changed: r.changed, skipped: r.skipped })}
        {r.errorCode && errorText(t, { code: r.errorCode, details: {}, message: '' })}
      </Banner>)}
      {result.batchId && <UndoPreview api={api} t={t} batchId={result.batchId} reload={p.reload} />}
    </div>}
    <div className="dmh-row dmh-spread">
      <Filters t={t} query={query} set={q => { edit({ query: q }); more(30) }} value={filter} choose={choose} discover={discover} />
      {canBatch && <Button disabled={locked} onClick={() => edit({ batch: !batch, selected: new Map() })}>
        {t(batch ? 'app.exitBatch' : 'app.batch')}</Button>}
    </div>
    {batch && canBatch && <div className="dmh-row">
      <Button disabled={!visible || locked} onClick={() => edit({ selected: batchPage(page, selected, true).next })}>{t('app.selectPage')}</Button>
      <Button disabled={locked} onClick={() => edit({ selected: new Map() })}>{t('app.deselect')}</Button>
      <span>{t('app.selected', { n: selected.size, hidden })}</span>
      <Button primary disabled={locked || !selected.size} onClick={() => prepare([...selected.values()])}>{t('app.preview')}</Button>
    </div>}
    {preview && <div tabIndex={-1} ref={focus} className="dmh-note dmh-stack" onKeyDown={e => {
      if (e.key === 'Escape' && !busy) { e.stopPropagation(); show(undefined) }
    }}>
      <b>{t('app.plan', { n: preview.entries.length, skipped: preview.skipped.length })}</b>
      <div className="dmh-scroll">
        {preview.entries.map(ref => <details key={modelKey(ref)}>
          <summary>{ref.routeId} / {ref.modelId} · {t(ref.row.requiresRouteChoice ? 'app.routeChoice' : 'app.confirm')}</summary>
          {ref.row.fields.map(f => <div key={f.field}>{fieldLabel(t, f.field)} · {fieldText(f.new)} <ProvenanceBadge t={t} provenance={f.provenance} /></div>)}
        </details>)}
        {preview.skipped.map(ref => <div key={modelKey(ref)}>{t('app.skipped')} · {ref.routeId} / {ref.modelId}</div>)}
      </div>
      <div className="dmh-row">
        <Button disabled={busy} onClick={() => show(undefined)}>{t('cancel')}</Button>
        <Button primary disabled={busy || p.busy || stale || !preview.entries.length} onClick={() => execute(() => commit(preview, false))}>{t('app.confirmAdd')}</Button>
      </div>
    </div>}
    <div>
      <small>{t('app.rates')}</small>
      {page.map(row => <ModelLine {...p} key={modelKey(row)} row={row}
        action={discover ? { selected: batch ? selected : undefined, busy: locked, pick } : undefined} />)}
      <More shown={limit} total={rows.length} t={t} next={() => more(limit + 30)} />
      {catalogs && !page.length && <div className="dmh-empty">
        {t(!data.size && discover ? 'app.needCatalog' : 'app.noMatch')}
        <Button onClick={() => { choose('all'); edit({ query: '' }) }}>{t('app.clear')}</Button>
        {!discover && <Button onClick={() => p.showGroup(group, 'add')}>{t('sync.discover')}</Button>}
      </div>}
    </div>
  </div>
}
