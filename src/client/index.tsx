/**
 * dsh-models-helper — Client half. Registered through the page's module
 * loader; React comes from the loader's module table.
 */
import type * as ReactNS from 'react'
import { React, setReact } from './runtime.ts'
import { createApi } from './api.ts'
import type { ClientContext } from './dsh.ts'
import { en, NS, zh } from './locales.ts'
import { Application, createNavigation } from './App.tsx'
import { registerPicker } from './Picker.tsx'
import { workspace } from './workspace.ts'
import { clearDrafts } from './Models.tsx'
import { resetStatus } from './ui.tsx'
import { resetPrices } from './prices.ts'
import { resetUpdates } from './Updates.tsx'
import { Card } from './Card.tsx'
import { Footer } from './Footer.tsx'
import { SessionCost, TurnCost } from './Cost.tsx'
import { PACKAGE_NAME } from '../shared/rpc.ts'

declare global {
  interface Window {
    __ModuleLoader__: {
      load(definition: { id: string; factory: (require: (id: string) => unknown) => unknown }): void
    }
  }
}

/** Built-in locales without their own dictionary fall back to English text. */
const OTHER_LOCALES = ['ja', 'de', 'es', 'fr', 'pt', 'ru']

function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, 'zh', zh), 'models-helper: zh')
  ctx.effect(() => ctx.locale.register(NS, 'en', en), 'models-helper: en')
  for (const locale of OTHER_LOCALES) {
    ctx.effect(() => ctx.locale.register(NS, locale, en), `models-helper: ${locale}`)
  }
  const api = createApi(ctx.connection)
  const navigation = createNavigation()
  const t = ctx.locale.bind(NS)
  let layout: ClientContext['layout']
  ctx.inject?.(['layout'], scoped => {
    layout = scoped.layout
    scoped.effect(() => () => { layout = undefined }, 'models-helper: panel navigation')
  })
  const open = (route?: string) => {
    try {
      if (!layout) return false
      layout.selectPanel(NS)
      navigation.visit(route)
      return true
    } catch { return false }
  }
  const clear = (reconnect: boolean) => {
    navigation.consume()
    clearDrafts(api)
    resetStatus(reconnect ? api : undefined)
    resetPrices(reconnect ? api : undefined)
    resetUpdates(api)
  }
  ctx.on?.('connection/reset', () => {
    clear(true)
    workspace(api).reset()
  })
  ctx.effect(() => () => clear(false), 'models-helper: client snapshots')
  // The native layouts in rc.4 address a global main seat by its key,
  // and the corresponding sidebar icon by its list id.
  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main', key: NS, locale: NS, inject: () => ({ api, navigation }),
  }, Application))
  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist', id: NS, order: 20, locale: NS, label: () => t('title'),
  }, Icon))
  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section', id: NS, order: 11, locale: NS, label: () => t('title'),
    inject: () => ({ api, settings: true, open }),
  }, Application))
  ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
    name: 'settings.section.icon', id: NS,
  }, Icon))
  registerPicker(ctx, api, open)

  ctx.slots.inject('settings.models.provider-card', () => ctx.slots.register({
    name: 'settings.models.provider-card',
    key: 'llm-pi-ai',
    locale: NS,
    inject: () => ({ api, open }),
  }, Card))

  ctx.slots.inject('settings.models.footer', () => ctx.slots.register({
    name: 'settings.models.footer',
    id: 'dsh-models-helper',
    order: 50,
    locale: NS,
    inject: () => ({ api, open }),
  }, Footer))

  // M2 conversation surfaces. `slots.inject` re-registers if the chat UI
  // mounts late and removes the entries when it unmounts.
  ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
    name: 'conversation.chat.turnTail',
    id: 'dsh-models-helper-turn-cost',
    order: 60,
    locale: NS,
    inject: () => ({ api }),
  }, TurnCost))

  ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
    name: 'conversation.session.header.utilities',
    id: 'dsh-models-helper-session-cost',
    order: 60,
    locale: NS,
    inject: () => ({ api }),
  }, SessionCost))
}

function Icon({ size }: { size: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" aria-hidden="true">
    <path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5" />
  </svg>
}

window.__ModuleLoader__.load({
  id: PACKAGE_NAME,
  factory(require) {
    setReact(require('react') as typeof ReactNS)
    return { inject: ['slots', 'locale', 'connection'], apply }
  },
})
