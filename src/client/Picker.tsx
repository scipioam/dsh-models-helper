import type { KeyboardEvent } from 'react'
import type { ModelRef } from '../shared/updates.ts'
import type { HelperApi } from './api.ts'
import type { ClientContext, Translate } from './dsh.ts'
import { NS } from './locales.ts'
import { effortOptions, pickerSections, submitChoice, type Directory } from './picker-state.ts'
import { React } from './runtime.ts'
import { pickerStyles } from './picker-locales.ts'
import { Styles } from './ui.tsx'
import { subscribeEnhanced, useWorkspace } from './workspace.ts'

const OPTION = 'conversation.input.model.options'
const PANE = 'conversation.input.model.pane'
const PAGE = 24

interface PickerScope extends ClientContext {
  modelDirectories: { directoryFor(sessionId: string): Directory }
  sessions: {
    binding(sessionId: string): object | undefined
    subagentAddress(sessionId: string): { mode: string } | undefined
  }
  on(event: 'connection/reset', callback: () => void): unknown
}
interface Controls {
  t: Translate
  locked: boolean
  dismiss(): void
  reportFailure(message: string): void
}
interface PaneProps extends Controls {
  api: HelperApi
  sessionId: string
  useMobile(): boolean
  directory?: Directory
  valid(): boolean
  generation(): number
  active: Set<() => void>
  manage(route?: string): void
}

/** In rc.4, the native seat declares label/options/pane. Replacing it would
 * strand other contributions, including agent-team. Keep both native entry
 * points and share their lazy Session directory (ui-model-selection/service.ts). */
export function registerPicker(ctx: ClientContext, api: HelperApi, open: (route?: string) => void) {
  const optional = ctx as { inject?: (keys: string[], callback: (scope: PickerScope) => void) => unknown }
  optional.inject?.(['modelDirectories', 'sessions', 'uiResponsive'], scope => {
    let generation = 0
    scope.on('connection/reset', () => { generation++ })
    scope.effect(() => {
      const active = new Set<() => void>()
      let dispose: (() => void) | undefined
      const stop = () => {
        generation++
        for (const dismiss of [...active]) dismiss()
        active.clear()
        dispose?.()
        dispose = undefined
      }
      const unsubscribe = subscribeEnhanced(api, enabled => {
        if (!enabled) return stop()
        if (dispose) return
        const detachPane = scope.slots.inject(PANE, () => scope.slots.register({
          name: PANE, key: NS, locale: NS,
          inject: (sessionId: string) => {
            const binding = scope.sessions.binding(sessionId)
            const valid = () => {
              const address = scope.sessions.subagentAddress(sessionId)
              return !!binding && scope.sessions.binding(sessionId) === binding
                && (!address || address.mode === 'continuable')
            }
            return {
              api, active, manage: open, valid, generation: () => generation,
              directory: valid() ? scope.modelDirectories.directoryFor(sessionId) : undefined,
            }
          },
        }, PickerPane))
        try {
          const detachOption = scope.slots.inject(OPTION, () => scope.slots.register({
            name: OPTION, id: NS, locale: NS, order: 50,
          }, PickerEntry))
          dispose = () => { detachOption(); detachPane() }
        } catch (error) {
          detachPane()
          throw error
        }
      })
      return () => { unsubscribe(); stop() }
    }, 'models-helper picker')
  })
}

function PickerEntry({ t, locked, openPane }: Controls & { openPane(pane: { key: string; title: string }): void }) {
  return <>
    <style>{pickerStyles}</style>
    <button type="button" role="menuitem" className="dmh-picker-entry" data-model-menu-pane={NS}
      disabled={locked} onClick={() => openPane({ key: NS, title: t('picker.title') })}>
      {t('picker.title')}<span aria-hidden="true">›</span>
    </button>
  </>
}

function PickerPane(props: PaneProps) {
  const { active, dismiss, t, directory } = props
  React.useLayoutEffect(() => {
    active.add(dismiss)
    return () => { active.delete(dismiss) }
  }, [active, dismiss])
  return <div className="dmh-picker">
    <Styles />
    <style>{pickerStyles}</style>
    {directory && props.valid()
      ? <SessionPicker key={props.sessionId} {...props} directory={directory} />
      : <><div role="status">{t('picker.disabled')}</div>
        <button type="button" onClick={dismiss}>{t('picker.dismiss')}</button></>}
  </div>
}

function SessionPicker(props: PaneProps & { directory: Directory }) {
  const { api, t, directory, valid, generation, dismiss, reportFailure, locked, manage } = props
  const mobile = props.useMobile()
  const { prefs, prefer, view, error, reload } = useWorkspace(api)
  const state = React.useSyncExternalStore(
    fn => directory.store.subscribe(fn), () => directory.store.getSnapshot())
  const [query, setQuery] = React.useState('')
  const [expanded, setExpanded] = React.useState<Record<string, boolean>>({})
  const [limits, setLimits] = React.useState<Record<string, number>>({})
  const [saving, setSaving] = React.useState(false)
  const panel = React.useRef<HTMLDivElement>(null)
  const input = React.useRef<HTMLInputElement>(null)
  const composing = React.useRef(false)
  const mounted = React.useRef(false)
  React.useLayoutEffect(() => {
    mounted.current = true
    if (mobile) panel.current?.focus({ preventScroll: true })
    return () => { mounted.current = false }
  }, [directory, mobile])
  const sections = React.useMemo(
    () => pickerSections(state, view?.groups ?? [], prefs, query), [state, view, prefs, query])
  const searching = query.trim().length > 0
  const efforts = effortOptions(state)
  const loading = state.status === 'loading' || state.status === 'idle'
  const pending = state.pending !== null || state.status === 'selecting'
  const disabled = locked || pending || state.status !== 'ready'

  async function choose(ref: ModelRef, effort?: string | null) {
    // Retain the keyboard when a focused row becomes disabled for the save.
    if (!input.current?.matches(':focus')) panel.current?.focus({ preventScroll: true })
    const epoch = generation()
    const live = () => mounted.current && generation() === epoch && valid()
    const result = await submitChoice(directory, live, locked, ref, effort)
    if (!result || !live()) return
    if (result !== 'saved' && result !== 'unchanged') return reportFailure(t('picker.' + result))
    dismiss()
    if (result === 'saved' && effort === undefined) void prefer({ kind: 'recent', enabled: true, ref })
  }

  async function star(ref: ModelRef, enabled: boolean) {
    const epoch = generation()
    if (!input.current?.matches(':focus')) panel.current?.focus({ preventScroll: true })
    setSaving(true)
    try {
      const saved = await prefer({ kind: 'favorite', ref, enabled })
      if (!saved && mounted.current && generation() === epoch) reportFailure(t('picker.preference'))
    } finally {
      if (mounted.current) setSaving(false)
    }
  }

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    // Escape returns to the native menu, Tab closes it per its detail-pane
    // contract. Use only our own controls for arrow navigation.
    if (composing.current || event.nativeEvent.isComposing || event.keyCode === 229) {
      event.stopPropagation()
      return
    }
    const searchEnter = event.target === input.current && event.key === 'Enter'
    if (!searchEnter && event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.stopPropagation()
    event.preventDefault()
    if (searchEnter && searching && sections.length === 1 && sections[0]!.rows.length === 1 && !disabled) {
      void choose(sections[0]!.rows[0]!.ref)
      return
    }
    const root = event.currentTarget
    if (event.target === input.current && event.key !== 'ArrowUp') {
      const first = root.querySelector<HTMLButtonElement>('.dmh-picker-model:enabled')
      if (first) return first.focus()
    }
    const controls = Array.from(root.querySelectorAll<HTMLElement>('input:enabled,button:enabled'))
    const index = controls.indexOf(event.target as HTMLElement)
    const delta = event.key === 'ArrowUp' ? -1 : 1
    const start = index < 0 && delta < 0 ? 0 : index
    controls[(start + delta + controls.length) % controls.length]?.focus()
  }

  return <div ref={panel} tabIndex={-1} onKeyDown={navigate}>
    <input className="dmh-input" ref={input} type="search" autoFocus={!mobile}
      aria-label={t('picker.search')} placeholder={t('picker.search')} value={query}
      onCompositionStart={() => { composing.current = true }} onCompositionEnd={() => { composing.current = false }}
      onChange={e => { setQuery(e.target.value); setLimits({}) }} />
    {loading || pending ? <div role="status">{t('busy')}</div>
      : locked && <div role="status">{t('picker.locked')}</div>}
    {error && <div role="alert">{t('picker.noGroups')} <button type="button" onClick={() => void reload()}>{t('retry')}</button></div>}
    {state.failures.length > 0 && <div role="status">{t('picker.noCatalog', { names: state.failures.map(f => f.name).join(', ') })}</div>}
    {state.status === 'error' && <div role="alert">{t('picker.error')}
      <button type="button" onClick={() => void directory.load().catch(() => reportFailure(t('picker.error')))}>{t('retry')}</button>
    </div>}
    {!loading && !sections.length && <div role="status">{t('picker.empty')}
      {searching && <button type="button" onClick={() => { setQuery(''); input.current?.focus() }}>{t('picker.clear')}</button>}
    </div>}
    {sections.map(section => {
      const { key, rows } = section
      const visible = searching || (expanded[key] ?? section.open)
      const limit = limits[key] ?? PAGE
      const title = section.label ?? t('picker.' + key)
      return <section key={key} aria-label={title}>
        {searching ? <div className="dmh-picker-heading">{title} · {rows.length}</div>
          : <button type="button" className="dmh-picker-heading" aria-expanded={visible}
            onClick={() => setExpanded({ ...expanded, [key]: !visible })}>
            {title} · {rows.length}<span aria-hidden="true">{visible ? '−' : '+'}</span>
          </button>}
        {visible && rows.slice(0, limit).map(row => <div className="dmh-picker-line" key={row.key}>
          <button type="button" className="dmh-picker-model" aria-pressed={row.current}
            disabled={disabled} onClick={() => void choose(row.ref)}>
            <span>{row.name}
              <small>{section.label === undefined && row.group + ' · '}{row.ref.routeId}
                {row.ref.modelId !== row.name && ' / ' + row.ref.modelId}</small>
            </span>
            {row.current && <span aria-hidden="true">✓</span>}
          </button>
          <button type="button" className="dmh-picker-star" disabled={saving || locked}
            aria-pressed={row.favorite} aria-label={t('picker.star', { route: row.ref.routeId, model: row.ref.modelId })}
            onClick={() => void star(row.ref, !row.favorite)}>{row.favorite ? '★' : '☆'}</button>
        </div>)}
        {visible && rows.length > limit && <button type="button" onClick={() => setLimits({ ...limits, [key]: limit + PAGE })}>
          {t('picker.more', { count: Math.min(PAGE, rows.length - limit) })}
        </button>}
      </section>
    })}
    {efforts && efforts.choices.length > 0 && <section aria-label={t('picker.effort')}>
      <div className="dmh-picker-heading">{t('picker.effort')} · {efforts.ref.modelId}</div>
      <div className="dmh-row">{efforts.choices.map(choice =>
        <button key={JSON.stringify(choice.id)} type="button" aria-pressed={choice.id === efforts.active}
          disabled={disabled} onClick={() => void choose(efforts.ref, choice.id)}>
          {choice.name ?? t('picker.default')}
        </button>)}</div>
    </section>}
    <section>
      <button type="button" onClick={() => { dismiss(); manage(state.current?.provider) }}>{t('picker.manage')}</button>
      <small className="dmh-picker-footer">{t('picker.compat')}</small>
    </section>
  </div>
}
