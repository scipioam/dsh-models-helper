import type { ReactNode } from 'react'
import type { HelperApi } from './api.ts'
import type { Translate } from './dsh.ts'
import type { GroupView } from '../shared/updates.ts'
import { appStyles } from './app-styles.ts'
import { updateStyles } from './update-styles.ts'
import { React } from './runtime.ts'
import { Styles, Failure, fmtTime, useStatus } from './ui.tsx'
import { useWorkspace } from './workspace.ts'
import { Updates, useUpdates } from './Updates.tsx'
import { Advanced, GroupEditor, PolicyForm, Settings, policyLabel } from './Management.tsx'
import { count, providerList, search } from './library.ts'
import { Button, More, Search, Tabs, scope, type GroupProps, type PageProps, type Tab } from './controls.tsx'
import { Library, Models } from './Models.tsx'
import type { RpcFailure } from '../shared/rpc.ts'

export function createNavigation() {
  let request: { route?: string } | undefined
  const listeners = new Set<() => void>()
  return {
    visit(route?: string) { request = { route }; for (const fn of listeners) fn() },
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } },
    current: () => request,
    consume() { request = undefined },
  }
}

interface Props {
  api: HelperApi
  t: Translate
  navigation?: ReturnType<typeof createNavigation>
  settings?: boolean
  route?: string
  close?: () => void
  open?: (route?: string) => boolean
  renderFactorySlot?: (name: 'settings.section.view', props: { id: string; close(): void }) => ReactNode
}

type Page = 'groups' | 'library' | 'updates' | 'settings' | 'native'
interface Position { id?: string; tab: Tab; detail: boolean; query?: string }

export function Application(props: Props) {
  const { api, t, navigation, renderFactorySlot } = props
  const [page, go] = React.useState<Page>(props.settings ? 'settings' : 'groups')
  const [position, move] = React.useState<Position>({ tab: 'mine', detail: false })
  const [error, fail] = React.useState<RpcFailure>()
  const [saving, setSaving] = React.useState(false)
  const writing = React.useRef(false)
  const ws = useWorkspace(api)
  const { view } = ws
  const state = useStatus(api)
  const reload = async () => { await Promise.all([state.reload(), ws.reload()]) }
  const updates = useUpdates({ api, t, view, reload, status: state.status })
  const [request, receive] = React.useState(() => props.route ? { route: props.route } : navigation?.current())
  React.useEffect(() => navigation?.subscribe(() => receive(navigation.current())), [navigation])
  React.useEffect(() => {
    if (!view || !request) return
    const group = view.groups.find(g => g.members.some(m => m.routeId === request.route))
    if (group) move({ id: group.groupId, tab: 'advanced', detail: true })
    else move({ tab: 'mine', detail: false })
    go('groups')
    receive(undefined)
    navigation?.consume()
  }, [request, view, navigation])
  const save: PageProps['save'] = async action => {
    if (writing.current) return false
    writing.current = true
    setSaving(true); fail(undefined)
    try {
      const result = await action()
      if (!result.ok) fail(result.error)
      await reload()
      return result.ok
    } finally { writing.current = false; setSaving(false) }
  }
  const showGroup = (group: GroupView, tab: Tab = 'mine', query?: string) => {
    go('groups')
    move({ id: group.groupId, tab, detail: true, query })
    if (group.groupId !== ws.prefs.lastGroup) void ws.prefer({ kind: 'group', groupId: group.groupId })
  }
  const content = () => {
    if (!view) return null
    const p: PageProps = {
      view, api, t, reload, save, prefs: ws.prefs, prefer: ws.prefer, status: state.status, showGroup,
      busy: saving || updates.busy || ws.busy,
      native: () => go('native'),
      check: args => { go('updates'); void updates.check(args) },
      bound: diff => { updates.accept(diff); go('updates') },
    }
    if (page === 'native') return <div className="dmh-pad">
      <Button onClick={() => go('groups')}>{t('app.back')}</Button>
      <p>{t('app.nativeHelp')}</p>
      {/* The settings section already lives in this factory. Only main may host a new one. */}
      {navigation && !props.settings && renderFactorySlot?.('settings.section.view', { id: 'models', close: () => go('groups') })}
    </div>
    if (page === 'updates') return <div className="dmh-pad"><Updates {...updates} /></div>
    if (page === 'settings') return <div className="dmh-pad"><Settings {...p} /></div>
    if (page === 'library') return <div className="dmh-pad"><Library {...p} /></div>
    return <Providers {...p} position={position} move={move} />
  }
  return <div className={'dmh-app' + (props.settings || !navigation ? ' dmh-inline' : '')}>
    <Styles />
    <style>{appStyles + updateStyles}</style>
    <div className="dmh-wrap">
      <div className="dmh-row dmh-spread dmh-heading">
        <h2>{t('title')}</h2>
        <div className="dmh-row">
          {view && <span className="dmh-badge">{view.enabled ? t('app.every', { n: view.intervalHours }) : t('app.manual')}</span>}
          {props.settings && props.open && <Button onClick={() => {
            if (props.open?.()) props.close?.()
            else go('groups')
          }}>{t('app.manage')}</Button>}
          <Button disabled={ws.busy || saving} onClick={() => { fail(undefined); void reload() }}>
            {ws.busy ? t('busy') : ws.error || error ? t('retry') : t('app.reload')}
          </Button>
        </div>
      </div>
      {(!props.settings || page !== 'settings') && <Tabs<Page> value={page} set={go} label={t('title')} items={[
        ['groups', t('app.groups')], ['library', t('app.library')],
        ['updates', <>{t('app.updates')}{updates.count > 0 && <span className="dmh-badge">{updates.count}</span>}</>],
        ['settings', t('app.settings')],
      ]} />}
      <div role="alert">
        <Failure t={t} error={ws.error ?? error ?? ws.preferenceError ?? state.error} />
      </div>
      {content()}
    </div>
  </div>
}

function Providers(p: PageProps & { position: Position; move: (next: Position) => void }) {
  const { view, prefs, position, move, t } = p
  const [query, filter] = React.useState('')
  const [limit, more] = React.useState(30)
  const [all, include] = React.useState(false)
  const trigger = React.useRef<HTMLButtonElement | null>(null)
  const list = React.useRef<HTMLDivElement>(null)
  const scroll = React.useRef(0)
  const root = React.useRef<HTMLDivElement>(null)
  const [narrow, resize] = React.useState(true)
  React.useLayoutEffect(() => {
    const el = root.current!
    const observer = new ResizeObserver(entries => resize(entries[0]!.contentRect.width < 760))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const { candidates, expanded, available, group } = providerList(view.groups, all, prefs.lastGroup, position.id)
  const groups = candidates.filter(g =>
    search(query, g.name, ...g.members.map(m => m.routeId)))
  const single = narrow && position.detail && !!group
  const back = () => {
    move({ ...position, detail: false })
    requestAnimationFrame(() => {
      if (list.current) list.current.scrollTop = scroll.current
      if (trigger.current?.isConnected) trigger.current.focus({ preventScroll: true })
      else list.current?.focus()
    })
  }
  return <div ref={root} className={'dmh-master' + (narrow ? ' dmh-narrow' : '')}
    onKeyDown={e => {
      if (single && !e.defaultPrevented && e.key === 'Escape' && !e.nativeEvent.isComposing) {
        e.stopPropagation()
        back()
      }
    }}>
    <div className="dmh-side" hidden={single}>
      <Search label={t('app.findGroup')} value={query} set={v => { filter(v); more(30) }} />
      <label className="dmh-check"><input type="checkbox" checked={expanded} disabled={!available.length}
        onChange={e => {
          include(e.target.checked)
          if (!e.target.checked && group && !available.includes(group)) move({ tab: 'mine', detail: false })
        }} />{t('app.include')}</label>
      <div className="dmh-providers" ref={list} tabIndex={-1}>
        {groups.slice(0,limit).map(g => <button className="dmh-provider" key={g.groupId} type="button"
          aria-pressed={group === g && !narrow} onClick={e => {
            trigger.current = e.currentTarget
            scroll.current = list.current?.scrollTop ?? 0
            p.showGroup(g)
          }}>
          <span className="dmh-initial" aria-hidden="true">{[...g.name][0]}</span>
          <span><b>{g.name}</b>
            <small>{t('app.count', { n: count(g) })} · {g.members.every(m => m.readOnly) ? t('app.readOnly') : policyLabel(t, g, view.enabled)}</small>
            {view.groups.some(peer => peer !== g && peer.name === g.name) && <small>{g.members[0]?.routeId}</small>}
          </span>
        </button>)}
        {!groups.length && <Button onClick={() => filter('')}>{t('app.clear')}</Button>}
        <More shown={limit} total={groups.length} next={() => more(limit + 30)} t={t} />
      </div>
      {!available.length && <p>{t('app.none')}</p>}
      <Button onClick={p.native}>{t('app.native')}</Button>
    </div>
    <div className="dmh-pad" hidden={narrow && !single}>
      {single && <Button onClick={back}>{t('app.back')}</Button>}
      {group && <Detail {...p} group={group} key={group.groupId} narrow={single}
        tab={position.tab} query={position.query} setTab={tab => move({ id: group.groupId, detail: true, tab })} />}
    </div>
  </div>
}

function Detail(p: GroupProps & { narrow: boolean; tab: Tab; setTab: (tab: Tab) => void; query?: string }) {
  const { t, group, tab, status, view } = p
  const title = React.useRef<HTMLHeadingElement>(null)
  React.useLayoutEffect(() => { if (p.narrow) title.current?.focus() }, [p.narrow])
  const writable = group.members.some(m => m.source && !m.readOnly)
  const last = status?.bindings.filter(b => group.members.some(m => m.routeId === b.route)).map(b => b.lastSync ?? '').sort().at(-1)
  return <div className="dmh-stack">
    <div className="dmh-row dmh-spread">
      <div>
        <h2 ref={title} tabIndex={-1}>{group.name}</h2>
        <small>{t('app.count', { n: count(group) })} · {policyLabel(t, group, view.enabled)} · {t('app.checked', { time: fmtTime(last, t) })}</small>
      </div>
      {writable && <Button primary disabled={p.busy} onClick={() => p.check(scope(group))}>{t('sync.check')}</Button>}
    </div>
    <Tabs<Tab> value={tab} set={p.setTab} label={group.name} items={[
      ['mine', t('app.mine')], ['add', t('sync.discover')], ['policy', t('app.policy')], ['advanced', t('app.advanced')],
    ]} />
    {!writable && tab !== 'advanced' && <div className="dmh-note">
      {group.members.map(m => <div key={m.routeId}>{m.routeId} · {t('reason.' + (m.readOnly ?? 'unbound'))}</div>)}
      <Button onClick={() => p.setTab('advanced')}>{t('app.setupRoute')}</Button>
      <Button onClick={p.native}>{t('app.native')}</Button>
    </div>}
    {tab === 'advanced' ? <Advanced {...p} /> : tab === 'policy' ?
      group.confirmed && writable ? <PolicyForm key={group.scopeId} {...p} /> : <GroupEditor key={group.scopeId} {...p} />
      : <Models {...p} key={JSON.stringify([group.scopeId, tab, p.query])} discover={tab === 'add'} initialQuery={p.query} />}
  </div>
}
