import { React } from './runtime.ts'
import type { HelperApi } from './api.ts'
import type { Translate } from './dsh.ts'
import { Application } from './App.tsx'
import { Button } from './controls.tsx'
import { Styles } from './ui.tsx'

interface Shortcut {
  api: HelperApi
  t: Translate
  open: (route?: string) => boolean
  route?: string
}

// Native provider extensions do not own the settings modal's close action.
// Leave it under user control and retain an inline fallback without layout.
export function Manage({ api, t, open, route }: Shortcut) {
  const [state, set] = React.useState<'closed' | 'opened' | 'inline'>('closed')
  return <>
    <Button onClick={() => set(state === 'inline' ? 'closed' : open(route) ? 'opened' : 'inline')}>
      {t(state === 'inline' ? 'cancel' : 'app.manage')}
    </Button>
    {state === 'opened' && <small role="status">{t('app.opened')}</small>}
    {state === 'inline' && <Application api={api} t={t} route={route} />}
  </>
}

export function Footer(props: Shortcut) {
  return <div className="dmh-panel dmh-row dmh-spread">
    <Styles />
    <b>{props.t('title')}</b>
    <Manage {...props} />
  </div>
}
