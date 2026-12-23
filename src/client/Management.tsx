import { React } from './runtime.ts'
import { useStatus, Banner, Failure, fmtTime } from './ui.tsx'
import { RouteControls } from './Card.tsx'
import { Button, target, versions, type GroupProps, type PageProps } from './controls.tsx'
import type { CatalogAccess, CredentialsPreview, GroupView, Policy, Rule } from '../shared/updates.ts'
import { MODEL_FIELDS, type RpcFailure, type RpcMethods } from '../shared/rpc.ts'
import { errorText } from './errors.ts'
import type { Translate } from './dsh.ts'

// Settings can return an equivalent policy with keys in schema order.
function policyKey(policy: Policy) {
  const { mode, additions, vendor, family, capability, fields } = policy
  return JSON.stringify([mode, additions, vendor, family, capability, Object.entries(fields ?? {}).sort()])
}

export function PolicyForm(p: GroupProps & { initial?: Policy }) {
  const { api, group, t, view, busy } = p
  const [draft, set] = React.useState<Policy>(p.initial ?? group.policy)
  const [original, baseline] = React.useState(group.policy)
  const [saved, done] = React.useState(false)
  const changed = policyKey(original) !== policyKey(group.policy)
  const filtered = draft.mode === 'follow' || draft.mode === 'subscribe'
  const update = (next: Partial<Policy>) => { done(false); set({ ...draft, ...next }) }
  const valid = draft.mode !== 'subscribe' || draft.vendor?.trim() || draft.family?.trim() || draft.capability
  const submit = async () => {
    const policy: Policy = { ...draft, vendor: draft.vendor?.trim() || undefined, family: draft.family?.trim() || undefined }
    if (!filtered) { delete policy.vendor; delete policy.family; delete policy.capability; delete policy.additions }
    if (await p.save(() => api.call('groups.policy', { ...target(p), policy }))) {
      baseline(policy)
      done(true)
    }
  }
  return <div className="dmh-stack">
    <label className="dmh-line">{t('sync.policy', { name: group.name })}
      <select className="dmh-select" value={draft.mode}
        onChange={e => update({ mode: e.target.value as Policy['mode'] })}>
        {['manual','maintain','subscribe','follow'].map(v => <option key={v} value={v}>{t('sync.' + v)}</option>)}
      </select>
    </label>
    {!view.enabled && draft.mode !== 'manual' && <Banner kind="warn">{t('app.paused')}</Banner>}
    {filtered && <div className="dmh-stack">
      <p className="dmh-hint">{t('app.match')}</p>
      {(['vendor','family'] as const).map(key => <label className="dmh-line" key={key}>{t('app.' + key)}
        <input className="dmh-input" maxLength={500} value={draft[key] ?? ''} onChange={e => update({ [key]: e.target.value })} />
      </label>)}
      <label className="dmh-line">{t('app.capability')}
        <select className="dmh-select" value={draft.capability ?? ''}
          onChange={e => update({ capability: e.target.value as Policy['capability'] || undefined })}>
          {['','image','reasoning'].map(v => <option key={v} value={v}>{t('app.' + (v || 'all'))}</option>)}
        </select>
      </label>
      <label className="dmh-check"><input type="checkbox" checked={draft.additions === 'add'}
        onChange={e => update({ additions: e.target.checked ? 'add' : 'notify' })} />{t('app.autoAdd')}</label>
    </div>}
    <details>
      <summary>{t('app.rules')}</summary>
      <p className="dmh-hint">{t('app.guard')}</p>
      {([...MODEL_FIELDS, 'price','shrink','missing'] as const).map(field => {
        const label = ['price','shrink','missing'].includes(field) ? t('app.' + field) : t('field.' + field)
        const def = ['name','contextWindow','maxTokens','price'].includes(field) ? 'auto' : 'confirm'
        return <label className="dmh-line" key={field}>{label}
          <select className="dmh-select" value={draft.fields?.[field] ?? ''} onChange={e => {
            const fields = { ...draft.fields }
            if (e.target.value) fields[field] = e.target.value as Rule
            else delete fields[field]
            update({ fields })
          }}>
            <option value="">{t('app.default', { value: t('app.' + def) })}</option>
            {['auto','confirm','ignore'].filter(v => field !== 'missing' || v !== 'auto' || draft.fields?.missing === 'auto')
              .map(v => <option key={v} value={v}>{t('app.' + v)}</option>)}
          </select>
        </label>
      })}
    </details>
    {changed && <Banner kind="warn">{t('app.modified')}</Banner>}
    <div className="dmh-row">
      <Button primary disabled={busy || !valid || changed} onClick={submit}>{t('app.save')}</Button>
      <Button disabled={busy} onClick={() => { baseline(group.policy); set(group.policy); done(false) }}>{t('app.reset')}</Button>
      {saved && !changed && <span role="status" className="dmh-ok">{t('app.saved')}</span>}
    </div>
    <Access {...p} />
    {group.ignores.length > 0 && <details>
      <summary>{t('app.ignoredRules', { n: group.ignores.length })}</summary>
      {group.ignores.map((rule, i) => <div key={i} className="dmh-line">
        <span>{rule.routeId} · {t('app.' + rule.kind)} · {rule.value}</span>
        <Button disabled={busy} onClick={() => p.save(() => api.call('groups.ignore', {
          ...target(p), rule, restore: true,
        }))}>{t('app.restore')}</Button>
      </div>)}
    </details>}
  </div>
}

function Access(p: GroupProps) {
  const { api, group, t } = p
  const [access, select] = React.useState(group.access)
  if (!group.go) return <div className="dmh-hint">{t('sync.binding')} · {sources(group)}</div>
  return <details>
    <summary>{t('sync.access')} · {t('sync.' + group.access)}</summary>
    <p>{t('sync.authorize')}</p>
    <p className="dmh-warn">{t('app.resetRules')}</p>
    <div className="dmh-row">
      <select className="dmh-select" aria-label={t('sync.access')} value={access} onChange={e => select(e.target.value as CatalogAccess)}>
        {['binding','go-public','go-account'].map(v => <option key={v} value={v}>{t('sync.' + v)}</option>)}
      </select>
      <Button disabled={p.busy || group.access === access} onClick={() => p.save(() =>
        api.call('groups.authorize', { ...target(p), access, confirm: true }))}>{t('app.confirmAccess')}</Button>
    </div>
  </details>
}

function sources(group: GroupView) {
  if (group.access !== 'binding') return 'opencode.ai'
  return [...new Set(group.members.flatMap(m => !m.source ? [] : m.source.kind === 'openrouter'
    ? ['OpenRouter'] : ['models.dev']))].join(', ')
}

export function Settings(p: PageProps) {
  const { t, api, busy, view } = p
  const [interval, set] = React.useState<string>()
  const [selected, select] = React.useState('')
  const groups = view.groups.filter(g => g.confirmed && g.members.some(m => m.source && !m.readOnly))
  const group = groups.find(g => g.groupId === selected) ?? groups[0]
  const hours = Number(interval ?? view.intervalHours)
  const valid = Number.isInteger(hours) && hours >= 1 && hours <= 720
  const saveInterval = async () => {
    if (await p.save(() => api.call('sync.configure', { ...versions(p), intervalHours: hours, enabled: view.enabled }))) set(undefined)
  }
  return <div className="dmh-stack">
    <h3>{t('app.background')}</h3>
    <label className="dmh-check"><input type="checkbox" role="switch" checked={view.enabled}
      disabled={busy} onChange={e => {
        const enabled = e.target.checked
        void p.save(() => api.call('sync.configure', { ...versions(p), enabled }))
      }} />{t('sync.enable', { hours: view.intervalHours })}</label>
    <p>{t('sync.scope')} {t('app.guard')}</p>
    {!view.enabled && <strong>{t('app.manual')}</strong>}
    {groups.map(g => <div className="dmh-line" key={g.groupId}>
      <div><b>{g.name}</b> · {sources(g)} · {t('sync.' + g.access)}
        <small>{t('app.lastSuccess', { time: fmtTime(g.lastSuccess, t) })} · {t('app.due', { time: fmtTime(g.nextAttempt, t) })}</small>
      </div>
      <span>{policyLabel(t, g, view.enabled)} {g.policy.additions === 'add' && t('sync.add')}</span>
    </div>)}
    <details>
      <summary>{t('app.frequency')}</summary>
      <div className="dmh-row">
        <label>{t('app.hours')} <input className="dmh-input" type="number" min={1} max={720} step={1}
          value={interval ?? view.intervalHours} onChange={e => set(e.target.value)} /></label>
        <Button disabled={busy || !valid} onClick={saveInterval}>{t('app.save')}</Button>
      </div>
    </details>
    <details>
      <summary>{t('app.rulesAccess')}</summary>
      <p>{t('app.fieldDefaults')}</p>
      {group ? <>
        <select aria-label={t('app.groups')} className="dmh-select" value={group.groupId} onChange={e => select(e.target.value)}>
          {groups.map(g => <option key={g.groupId} value={g.groupId}>{g.name} · {g.members[0]?.routeId}</option>)}
        </select>
        <PolicyForm {...p} group={group} key={group.scopeId ?? group.groupId} />
      </> : <p>{t('app.setup')}</p>}
    </details>
    <h3>{t('app.picker')}</h3>
    <label className="dmh-check"><input type="checkbox" role="switch" checked={p.prefs.enhanced}
      onChange={e => void p.prefer({ kind: 'enhanced', enabled: e.target.checked })} />{t('app.enablePicker')}</label>
    <p className="dmh-hint">{t('app.compat')}</p>
    {!view.migrated && view.legacy.length > 0 && <details>
      <summary>{t('app.migration')}</summary>
      {view.legacy.map(r => <p key={r.routeId}>{r.routeId} · {r.snapshot && t('app.snapshot')} {r.prices && t('app.price')}</p>)}
      <Button disabled={busy} onClick={() => p.save(() => api.call('groups.migrate', { ...versions(p), confirm: true }))}>{t('sync.migrate')}</Button>
    </details>}
    <Cache {...p} />
  </div>
}

export function policyLabel(t: Translate, group: GroupView, enabled: boolean) {
  return t('sync.' + group.policy.mode) + (!enabled && group.policy.mode !== 'manual' ? ' · ' + t('app.suspended') : '')
}

function Cache({ api, t, reload }: PageProps) {
  const { status } = useStatus(api)
  const [message, report] = React.useState('')
  const [busy, set] = React.useState(false)
  return <details>
    <summary>{t('footer.cache')}</summary>
    {(['modelsDev','openrouter'] as const).map(k => {
      const c = status?.cache[k]
      return <div className="dmh-line" key={k}><b>{k === 'modelsDev' ? 'models.dev' : 'OpenRouter'}</b>
        {c?.fetchedAt ? t('footer.cacheValue', { fetched: fmtTime(c.fetchedAt, t), checked: fmtTime(c.checkedAt, t) }) : t('footer.cacheMissing')}
        {c?.staleReason && <span className="dmh-warn">{t('prices.stale')}</span>}
      </div>
    })}
    <p>{t('footer.refreshHint')}</p>
    <Button disabled={busy} onClick={async () => {
      set(true)
      const r = await api.call('cache.refresh', {})
      report(!r.ok ? errorText(t, r.error) : r.value.online ? t('footer.refreshDone') : t('prices.stale'))
      await reload()
      set(false)
    }}>{busy ? t('busy') : t('footer.refresh')}</Button>
    <span role="status">{message}</span>
  </details>
}

export function GroupEditor(p: GroupProps) {
  const { view, group, api, t, busy } = p
  const [name, set] = React.useState(group.name)
  const [routes, select] = React.useState(group.members.map(m => m.routeId))
  const members = view.groups.flatMap(g => g.members.filter(m => m.configured).map(m => ({ ...m, owner: g.name })))
  const suggestion = view.suggestions.find(ids => group.members.some(m => ids.includes(m.routeId)))
  const save = async (rename: boolean) => {
    const version = versions(p)
    let saved: GroupView | undefined
    const ok = await p.save(async () => {
      const result = await api.call('groups.save', { ...version, name, groupId: group.confirmed ? group.groupId : undefined,
        ...rename ? {} : { routes, confirm: true as const } })
      if (result.ok) saved = result.value.groups.find(g => group.confirmed ? g.groupId === group.groupId
        : g.members.some(m => m.routeId === routes[0]))
      return result
    })
    if (ok && saved) p.showGroup(saved, 'advanced')
  }
  return <div className="dmh-stack">
    <label className="dmh-line">{t('app.groupName')}
      <input className="dmh-input" maxLength={500} value={name} onChange={e => set(e.target.value)} />
    </label>
    {group.confirmed && <div><Button disabled={busy || !name.trim() || name.trim() === group.name}
      onClick={() => save(true)}>{t('app.rename')}</Button></div>}
    <details open={!group.confirmed && group.members.some(m => m.configured)}>
      <summary>{t('app.members')}</summary>
      <p>{t('app.regroup')}</p>
      {suggestion && <Button onClick={() => select(suggestion)}>{t('app.suggest', { routes: suggestion.join(', ') })}</Button>}
      <div className="dmh-scroll">{members.map(m => <label className="dmh-check" key={m.routeId}>
        <input type="checkbox" checked={routes.includes(m.routeId)} onChange={e =>
          select(e.target.checked ? [...routes, m.routeId] : routes.filter(x => x !== m.routeId))} />
        {m.owner} · {m.routeId}
      </label>)}</div>
      <p className="dmh-mono">{routes.join(' + ')}</p>
      <Button disabled={busy || !name.trim() || !routes.length || routes.some(r => !members.some(m => m.routeId === r))}
        onClick={() => save(false)}>{t('sync.confirm')}</Button>
    </details>
  </div>
}

function Credentials(p: GroupProps) {
  const { api, t, group, reload } = p
  const [preview, show] = React.useState<CredentialsPreview>()
  const [refs, choose] = React.useState<string[]>([])
  const [busy, block] = React.useState(false)
  const [error, fail] = React.useState<RpcFailure>()
  const [result, report] = React.useState<RpcMethods['credentials.replace']['result']>()
  const secret = React.useRef<HTMLInputElement>(null)
  const stale = preview && (preview.revision !== p.view.revision || preview.llmRevision !== p.view.llmRevision)
  React.useLayoutEffect(() => {
    if (stale) {
      show(undefined)
      fail({ code: 'models-helper/revision', message: '', details: {} })
    }
  }, [stale])
  React.useLayoutEffect(() => { show(undefined); choose([]) }, [group.scopeId])
  const begin = async () => {
    block(true); fail(undefined); report(undefined)
    const r = await api.call('credentials.preview', { groupId: group.groupId })
    block(false)
    if (!r.ok) return fail(r.error)
    show(r.value); choose(r.value.references.map(ref => ref.ref))
  }
  const replace = async () => {
    const value = secret.current?.value.trim()
    if (stale || !preview || !secret.current || !value) return
    block(true)
    const pending = api.call('credentials.replace', { ...preview, groupId: group.groupId, confirm: true,
      references: preview.references.filter(ref => refs.includes(ref.ref)), value })
    secret.current.value = ''
    show(undefined)
    const r = await pending
    if (r.ok) report(r.value)
    else fail(r.error)
    block(false)
    await reload()
  }
  return <div>
    <Button disabled={busy || p.busy || !!preview} onClick={begin}>{t('app.keys')}</Button>
    <Failure t={t} error={error} />
    {preview && <div className="dmh-group">
      {preview.references.length === 0 ? t('sync.readonly') : <>
        <p className="dmh-warn">{t('app.keyImpact')}</p>
        {preview.references.map(r => <label key={r.ref} className="dmh-check">
          <input type="checkbox" checked={refs.includes(r.ref)} onChange={e =>
            choose(e.target.checked ? [...refs, r.ref] : refs.filter(x => x !== r.ref))} />
          {r.ref} → {r.routes.join(', ')}
        </label>)}
        <input className="dmh-input" type="password" autoComplete="new-password" ref={secret} placeholder={t('app.newKey')}
          aria-label={t('app.newKey')} />
        <Button disabled={!refs.length || busy || p.busy || stale} onClick={replace}>{t('app.replace')}</Button>
      </>}
      <Button onClick={() => show(undefined)}>{t('cancel')}</Button>
    </div>}
    {result?.map(r => <div role="status" key={r.ref}>{r.ref} · {t('app.' + r.status)}</div>)}
  </div>
}

export function Advanced(p: GroupProps) {
  const { t, group, status } = p
  return <div className="dmh-stack">
    <GroupEditor {...p} key={group.scopeId ?? group.groupId} />
    {group.confirmed && <Credentials {...p} />}
    <div className="dmh-row dmh-spread"><h3>{t('app.routes')}</h3><Button onClick={p.native}>{t('app.native')}</Button></div>
    {group.members.map(m => {
      const route = status?.routes.find(r => r.id === m.routeId)
      return <div key={m.routeId}>
        <strong>{m.routeId}</strong> · {m.api ?? '—'}
        {m.readOnly && <p className="dmh-hint">{t('reason.' + m.readOnly)}</p>}
        {route && m.readOnly !== 'adapter' && <RouteControls key={group.scopeId ?? group.groupId} version={versions(p)} provider={{
          provider: route.id, declared: route.declared, displayName: route.displayName,
        }} api={p.api} t={t} onBound={p.bound} changed={p.reload} />}
        {!route && m.source && <Orphan {...p} route={m.routeId} />}
      </div>
    })}
  </div>
}

function Orphan(p: GroupProps & { route: string }) {
  const [error, fail] = React.useState<RpcFailure>()
  return <details>
    <summary>{p.t('card.unbind')}</summary>
    <p>{p.t('card.unbindConfirm')}</p>
    <Button onClick={async () => {
      const r = await p.api.call('binding.unbind', { ...versions(p), route: p.route })
      if (!r.ok) return fail(r.error)
      await p.reload()
    }}>{p.t('footer.unbindConfirm')}</Button>
    <Failure t={p.t} error={error} />
  </details>
}
