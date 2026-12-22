/** Minimal controls in the existing Models footer. Only a button press can
 * check a source, authorize an account, or enable scheduling. */
import type { ReactElement } from 'react'
import type { GroupsView, HistoryEntry, Policy } from '../shared/updates.ts'
import type { RpcResult } from '../shared/rpc.ts'
import type { HelperApi } from './api.ts'
import type { Translate } from './dsh.ts'
import { errorText } from './errors.ts'
import { React } from './runtime.ts'
import { Banner, fmtTime } from './ui.tsx'

export function Sync(props: {
  api: HelperApi
  t: Translate
  check: (groupId: string) => Promise<void>
  reload: () => Promise<void>
  busy: boolean
  revision?: number
}): ReactElement {
  const { api, t } = props
  const [view, setView] = React.useState<GroupsView>()
  const [history, setHistory] = React.useState<HistoryEntry[]>([])
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState('')
  const [message, setMessage] = React.useState('')
  const [refresh, setRefresh] = React.useState(0)
  React.useEffect(() => {
    const controller = new AbortController()
    void (async () => {
      const groups = await api.call('groups.list', {}, controller.signal)
      if (controller.signal.aborted) return
      if (groups.ok) setView(groups.value)
      else setError(errorText(t, groups.error))
      const log = await api.call('updates.history', {}, controller.signal)
      if (!controller.signal.aborted && log.ok) setHistory(log.value)
    })()
    return () => controller.abort()
  }, [api, props.revision, refresh])

  const change = async (request: Promise<RpcResult<GroupsView>>) => {
    setSaving(true)
    setError('')
    const result = await request
    if (result.ok) setView(result.value)
    else {
      setError(errorText(t, result.error))
      setRefresh(n => n + 1)
    }
    setSaving(false)
  }
  const undo = async (batchId: string) => {
    setSaving(true)
    setError('')
    const result = await api.call('updates.undo', { batchId })
    if (result.ok) {
      setMessage(result.value.results.map(r => t('sync.undone', { route: r.route, changed: r.changed, skipped: r.skipped })).join(' · '))
      setRefresh(n => n + 1)
      await props.reload()
    } else setError(errorText(t, result.error))
    setSaving(false)
  }
  const busy = props.busy || saving
  const version = { revision: view?.revision ?? -1, llmRevision: view?.llmRevision ?? -1 }
  const groups = view?.groups.filter(g => g.members.some(m => m.source)) ?? []
  const batches = history.filter(b => !b.undoOf && b.items.some(i => i.status === 'applied'))
  return (
    <div className="dmh-group">
      {error && <Banner kind="err">{error}</Banner>}
      {message && <div role="status">{message}</div>}
      <div className="dmh-row dmh-spread">
        <label className="dmh-check">
          <input type="checkbox" disabled={!view || saving} checked={view?.enabled ?? false}
            onChange={e => { void change(api.call('sync.configure', { ...version, enabled: e.target.checked })) }} />
          {t('sync.enable', { hours: view?.intervalHours ?? 24 })}
        </label>
        <button type="button" className="dmh-link" disabled={busy} onClick={() => setRefresh(n => n + 1)}>{t('sync.reload')}</button>
      </div>
      <div className="dmh-hint">{t('sync.scope')}</div>
      {view && !view.migrated && view.legacy.length > 0 && (
        <div className="dmh-actions">
          <button className="dmh-button" type="button" disabled={busy}
            onClick={() => { void change(api.call('groups.migrate', { ...version, confirm: true })) }}>{t('sync.migrate')}</button>
          <span className="dmh-muted">{view.legacy.map(r => r.routeId).join(', ')}</span>
        </div>
      )}
      {view?.suggestions.map(routes => (
        <div className="dmh-actions" key={routes.join(',')}>
          <button className="dmh-button" type="button" disabled={busy}
            onClick={() => { void change(api.call('groups.save', { ...version, routes, confirm: true, name: routes[0]! })) }}>{t('sync.merge')}</button>
          <span className="dmh-mono">{routes.join(', ')}</span>
        </div>
      ))}
      {groups.map(g => (
        <div className="dmh-actions" key={g.groupId}>
          <span>{g.name}</span>
          <span className="dmh-mono">{g.members.map(m => m.routeId).join(', ')}</span>
          {g.members.some(m => m.readOnly) && <span className="dmh-warn">{t('sync.readonly')}</span>}
          {!g.confirmed || g.members.some(m => m.readOnly === 'detached') ? (
            <button className="dmh-button" type="button" disabled={busy || g.members.some(m => !m.configured)}
              onClick={() => { void change(api.call('groups.save', {
                ...version, groupId: g.confirmed ? g.groupId : undefined,
                routes: g.members.map(m => m.routeId), name: g.name, confirm: true,
              })) }}>{t('sync.confirm')}</button>
          ) : (
            <>
              <select className="dmh-select" aria-label={t('sync.policy', { name: g.name })} value={g.policy.mode} disabled={busy}
                onChange={e => { void change(api.call('groups.policy', {
                  ...version, groupId: g.groupId, policy: { ...g.policy, mode: e.target.value as Policy['mode'], additions: 'notify', vendor: undefined, family: undefined, capability: undefined },
                })) }}>
                {['manual', 'maintain', 'follow', ...(g.policy.mode === 'subscribe' ? ['subscribe'] : [])].map(mode =>
                  <option key={mode} value={mode}>{t('sync.' + mode)}</option>)}
              </select>
              <span className="dmh-muted">{t('sync.' + g.access)} · {g.members.map(m => m.source?.kind).filter((v, i, a) => a.indexOf(v) === i).join(', ')}</span>
              {g.go && <details>
                <summary>{t('sync.access')}</summary>
                <div className="dmh-hint">{t('sync.authorize')}</div>
                <div className="dmh-actions">
                  {(['binding', 'go-public', 'go-account'] as const).map(access =>
                    <button className="dmh-button" type="button" key={access} disabled={busy || g.access === access}
                      onClick={() => { void change(api.call('groups.authorize', { ...version, groupId: g.groupId, confirm: true, access })) }}>
                      {t('sync.' + access)}
                    </button>)}
                </div>
              </details>}
              {g.policy.additions === 'add' && <span className="dmh-warn">{t('sync.add')}</span>}
              <button className="dmh-button" type="button" disabled={busy}
                onClick={() => { void props.check(g.groupId) }}>{t('sync.check')}</button>
            </>
          )}
        </div>
      ))}
      {batches.length > 0 && <details>
        <summary>{t('sync.history')}</summary>
        {batches.map(b => (
          <div className="dmh-actions" key={b.batchId}>
            <span>{fmtTime(b.writtenAt, t)} · {[...new Set(b.items.map(i => i.routeId))].join(', ')}</span>
            <button type="button" className="dmh-button" disabled={busy} onClick={() => { void undo(b.batchId) }}>{t('sync.undo')}</button>
          </div>
        ))}
      </details>}
    </div>
  )
}
