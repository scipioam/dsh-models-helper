import type { ReactNode, ButtonHTMLAttributes } from 'react'
import { React } from './runtime.ts'
import type { Translate } from './dsh.ts'
import type { HelperApi } from './api.ts'
import type { GroupsView, GroupView } from '../shared/updates.ts'
import type { BindingDiff, DiffArgs, HelperStatus, RpcResult } from '../shared/rpc.ts'
import type { useWorkspace } from './workspace.ts'

export interface PageProps {
  api: HelperApi
  t: Translate
  view: GroupsView
  status?: HelperStatus
  reload: () => Promise<void>
  prefs: ReturnType<typeof useWorkspace>['prefs']
  prefer: ReturnType<typeof useWorkspace>['prefer']
  save: (action: () => Promise<RpcResult<GroupsView>>) => Promise<boolean>
  busy: boolean
  native: () => void
  check: (scope: DiffArgs) => void
  bound: (diff: BindingDiff) => void
  showGroup: (group: GroupView, tab?: Tab, query?: string) => void
}
export type Tab = 'mine' | 'add' | 'policy' | 'advanced'
export type GroupProps = PageProps & { group: GroupView }
export function versions({ view }: PageProps) {
  return { revision: view.revision, llmRevision: view.llmRevision }
}
export function target(p: GroupProps) {
  return { ...versions(p), groupId: p.group.groupId }
}
export function scope(group: GroupView): DiffArgs {
  return group.confirmed ? { groupId: group.groupId } : { route: group.members[0]!.routeId }
}
export function Button({ primary, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean }) {
  return <button type="button" className={primary ? 'dmh-button dmh-button-primary' : 'dmh-button'} {...props} />
}

export function Search({ label, value, set }: { label: string; value: string; set: (v: string) => void }) {
  return <label className="dmh-search">
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <circle cx="8.5" cy="8.5" r="5.8" /><path d="m13 13 4.6 4.6" />
    </svg>
    <input type="search" className="dmh-input" placeholder={label} aria-label={label} value={value}
      onChange={e => set(e.target.value)} />
  </label>
}
export function Tabs<T extends string>({ items, value, set, label }: {
  items: [T, ReactNode][]; value: T; set: (value: T) => void; label: string
}) {
  return <nav className="dmh-tabs" aria-label={label}>{items.map(([id, text]) =>
    <button type="button" key={id} aria-current={id === value ? 'page' : undefined}
      onClick={() => set(id)}>{text}</button>)}</nav>
}

export function More({ t, shown, total, next }: { t: Translate; shown: number; total: number; next: () => void }) {
  return shown < total ? <Button onClick={next}>{t('app.more', { n: total - shown })}</Button> : null
}
