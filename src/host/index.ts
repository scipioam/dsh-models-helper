/**
 * dsh-models-helper — Host half.
 *
 * M1: bindings + merge/diff engines + clone/bind/check-update actions behind
 * one owner-only RPC route. All operations are implemented once here; the
 * Client only renders state and calls them.
 */
import Schema from '@deepseek-ai/schemastery'
import type { HostContext } from './dsh.ts'
import { resetTemplateCatalog } from './pi-ai.ts'
import { usageTotalsProjection, usageTurnsProjection } from './usage.ts'
import { pricesList, setPriceOverride } from './prices.ts'
import { groupsList, editGroups, previewKeys, replaceKeys } from './groups.ts'
import { applyPlans, catalogList, clearPlans, confirmPrices, pendingUpdates, publicCatalog } from './updates.ts'
import { history, previewUndo, undo } from './journal.ts'
import { startScheduler } from './scheduler.ts'
import { registerRpc } from './rpc.ts'
import { readPreferences, changePreference } from './preferences.ts'
import { registerAgentTools } from './tools.ts'
import {
  bindOptions,
  bindingApply,
  bindingBind,
  bindingDiff,
  bindingLock,
  bindingSetAutoInclude,
  bindingUnbind,
  cacheRefresh,
  cloneApply,
  clonePlan,
  helperStatus,
  separateKey,
  useDefaultModel,
} from './actions.ts'

export const name = 'dsh-models-helper'

/**
 * Bindings (with locks and price overrides) are volatile so the Models page can
 * edit them live through `settings.mutate` without restarting this plugin.
 * Model-field and price snapshots live in the data directory instead.
 */
export const Config = Schema.object({
  sync: Schema.dict(Schema.any()).default({}).volatile()
    .description('Confirmed account groups, catalog permissions and opt-in update policies.'),
  bindings: Schema.dict(Schema.any()).default({}).volatile()
    .description('Custom pi-ai routes bound to a metadata source, keyed by route id.'),
  priceOverrides: Schema.dict(Schema.dict(Schema.any())).default({}).volatile()
    .description('Manual unit-price overrides (USD per 1M tokens), keyed by route id and model id.'),
})

export function apply(ctx: HostContext): void {
  ctx.effect(() => () => { resetTemplateCatalog(); clearPlans(ctx) }, 'models-helper: template cache')
  const scheduler = startScheduler(ctx)
  ctx.effect(() => scheduler.dispose, 'models-helper: scheduled updates')
  ctx.inject(['connection'], (scoped) => {
    const connection = scoped.get('connection')
    if (connection === undefined) return
    // The route belongs to the Context that read `connection`; keep its
    // disposer in this plugin's own effect too, so either teardown removes it.
    const dispose = registerRpc(connection, {
      'preferences.get': () => readPreferences(ctx),
      'preferences.change': args => changePreference(ctx, args),
      'helper.status': () => helperStatus(ctx),
      'cache.refresh': () => cacheRefresh(ctx),
      'clone.plan': args => clonePlan(ctx, args),
      'clone.apply': args => cloneApply(ctx, args),
      'bind.options': args => bindOptions(ctx, args),
      'binding.bind': args => bindingBind(ctx, args),
      'binding.diff': (args, signal) => bindingDiff(ctx, args, 'ui', signal),
      'groups.list': () => groupsList(ctx),
      'catalog.list': args => catalogList(ctx, args),
      'catalog.public': (args, signal) => publicCatalog(ctx, args, signal),
      'credentials.preview': args => previewKeys(ctx, args),
      'credentials.replace': args => { scheduler.cancel(); return replaceKeys(ctx, args) },
      'updates.confirmPrices': args => confirmPrices(ctx, args),
      'updates.apply': args => applyPlans(ctx, args),
      'updates.history': () => history(ctx),
      'updates.pending': () => pendingUpdates(ctx),
      'updates.previewUndo': args => previewUndo(ctx, args),
      'updates.undo': args => undo(ctx, args),
      'groups.save': args => { scheduler.cancel(); return editGroups(ctx, { method: 'groups.save', args }) },
      'groups.migrate': args => editGroups(ctx, { method: 'groups.migrate', args }),
      'groups.policy': args => { scheduler.cancel(); return editGroups(ctx, { method: 'groups.policy', args }) },
      'groups.authorize': args => { scheduler.cancel(); return editGroups(ctx, { method: 'groups.authorize', args }) },
      'groups.ignore': args => { scheduler.cancel(); return editGroups(ctx, { method: 'groups.ignore', args }) },
      'groups.map': args => editGroups(ctx, { method: 'groups.map', args }),
      'sync.configure': args => { scheduler.cancel(); return editGroups(ctx, { method: 'sync.configure', args }) },
      'binding.apply': args => bindingApply(ctx, args),
      'binding.lock': args => { scheduler.cancel(); return bindingLock(ctx, args) },
      'binding.setAutoInclude': args => bindingSetAutoInclude(ctx, args),
      'binding.unbind': args => { scheduler.cancel(); return bindingUnbind(ctx, args) },
      'route.separateKey': args => { scheduler.cancel(); return separateKey(ctx, args) },
      'defaultModel.use': args => useDefaultModel(ctx, args),
      'prices.list': () => pricesList(ctx),
      'prices.setOverride': args => setPriceOverride(ctx, args),
    }, ctx.logger)
    scoped.effect(() => dispose, 'models-helper: rpc route')
  })
  // M3: agent tools. The same Host actions the Models page calls, plus an
  // approval gate for the writing tool. Optional injection keeps the plugin
  // loadable on compositions without the tool registry.
  ctx.inject(['tools'], (scoped) => {
    const dispose = registerAgentTools(scoped, ctx)
    scoped.effect(() => dispose, 'models-helper: agent tools')
  })
  // M2: per-turn/per-route token usage for the conversation slots. Registered
  // under an optional injection so the plugin still loads on compositions
  // without the projection registry.
  ctx.inject(['sessionProjections'], (scoped) => {
    const registry = scoped.get('sessionProjections')
    if (registry === undefined) return
    for (const definition of [usageTotalsProjection, usageTurnsProjection]) {
      void registry.register(definition).catch((error: unknown) => {
        ctx.logger.warn('models-helper: cannot register projection %s: %s', definition.key, error instanceof Error ? error.message : String(error))
      })
    }
  })
}
