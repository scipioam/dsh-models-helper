import type { HostContext } from './dsh.ts'
import type { ApplyArgs, ApplySelection, BindingDiff } from '../shared/rpc.ts'
import type { Policy } from '../shared/updates.ts'
import { applyPlans, bindingDiff, fieldRule } from './updates.ts'
import { authorized, observeDetached, validatePolicy } from './groups.ts'
import { readBindings, selfNamespace } from './store.ts'
import { effectiveProfile } from './routes.ts'
import { digest, exclusive, lease, readState, saveState, settingsView, type Group } from './state.ts'
import { recover } from './journal.ts'

// Background never calls the manual recommended-selection helper. The rules
// are an upper bound: inferred fields, conflicts and removal stay manual.
export function automatic(diff: BindingDiff, policy: Policy): ApplySelection[] {
  if (!diff.catalog?.complete || !diff.online || diff.error || !diff.planId || policy.mode === 'manual') return []
  const rows: ApplySelection[] = []
  const go = diff.catalog.access === 'go-public' || diff.catalog.access === 'go-account'
  for (const model of diff.updates) {
    if (model.tools !== true) continue
    const fields = model.fields.filter(f => {
      if (f.new === undefined || f.protected || f.provenance === 'inferred' || f.provenance === 'same') return false
      if (go && f.field === 'reasoningEfforts' && f.provenance !== 'source') return false
      const kind = fieldRule(f)
      const lowRisk = kind === 'name' || kind === 'contextWindow' || kind === 'maxTokens'
      if ((policy.fields?.[kind] ?? (lowRisk ? 'auto' : 'confirm')) !== 'auto') return false
      if (kind === 'name' && (typeof f.new !== 'string' || !f.new.trim())) return false
      return true
    }).map(f => f.field)
    if (fields.length) rows.push({ id: model.id, mode: 'update', fields })
  }
  if (policy.mode !== 'maintain' && policy.additions === 'add') {
    for (const model of [...diff.added, ...diff.candidates]) {
      if (model.tools !== true || model.requiresRouteChoice) continue
      if (go && (!model.explicitEndpoint ||
          model.fields.some(f => f.field === 'reasoningEfforts' && f.provenance !== 'source'))) continue
      if (!model.changeId || model.fields.some(f => f.provenance === 'inferred' || f.provenance === 'same' ||
          f.new === undefined || (policy.fields?.[f.field] ?? 'auto') !== 'auto')) continue
      const required = ['contextWindow', 'maxTokens', 'input']
      if (!required.every(name => model.fields.some(f => f.field === name && f.provenance === 'source'))) continue
      rows.push({ id: model.id, mode: 'add' })
    }
  }
  return rows
}

async function synchronize(ctx: HostContext, group: Group, signal: AbortSignal) {
  const state = await readState(ctx)
  const { config } = settingsView(ctx)
  if (state.authority !== digest(config) || !config.enabled ||
      !config.groups.some(g => g.groupId === group.groupId && g.generation === group.generation)) return false
  validatePolicy(group.policy)
  await authorized(ctx, state, group)
  const bindings = readBindings(ctx)
  for (const { routeId } of group.members) {
    const ref = effectiveProfile(ctx, routeId)?.apiKeyEnv
    if (!bindings[routeId] || !ref || !(await ctx.get('credentials')?.resolve(ref))?.value) return false
  }
  signal.throwIfAborted()
  // A changed generation during credential resolution must not schedule
  // a check under a new group's authority using the old group's policy.
  if (digest(settingsView(ctx).config) !== digest(config)) return false
  const { results } = await bindingDiff(ctx, { groupId: group.groupId }, 'background', signal)
  if (!results.length || results.length !== group.members.length ||
      results.some(diff => !diff.catalog?.complete || !diff.planId)) return false
  const plans: ApplyArgs[] = []
  for (const diff of results) {
    const selection = automatic(diff, group.policy)
    if (selection.length) plans.push({ route: diff.route, revision: diff.revision, planId: diff.planId, selection })
  }
  if (!plans.length) return true
  const applied = await applyPlans(ctx, { plans }, 'background', signal)
  return applied.results.every(r => !r.errorCode)
}

const hour = 3600_000
export async function runDue(ctx: HostContext, signal: AbortSignal) {
  if (signal.aborted || !settingsView(ctx).config.enabled) return
  const release = await lease(ctx, 'scheduler')
  if (!release) return
  try {
    const { config } = settingsView(ctx)
    for (const group of config.groups) {
      if (signal.aborted || digest(settingsView(ctx).config) !== digest(config)) return
      if (!config.enabled || group.policy.mode === 'manual') continue
      const previous = (await readState(ctx)).timers[group.generation]
      const due = previous?.failures ? previous.next : previous?.success === undefined ? 0 : previous.success + config.intervalHours * hour
      if (due > Date.now()) continue
      const success = await synchronize(ctx, group, signal).catch(() => false)
      if (signal.aborted && !success) return
      await exclusive(ctx, async () => {
        const data = await readState(ctx)
        if (data.authority !== digest(config) || !data.verifiers[group.generation]) return
        const now = Date.now()
        const failures = success ? 0 : (previous?.failures ?? 0) + 1
        data.timers[group.generation] = {
          success: success ? now : previous?.success, failures,
          next: now + (success ? config.intervalHours * hour : Math.min(24 * hour, 300_000 * 2 ** Math.min(9, failures - 1))),
        }
        await saveState(ctx, data)
      })
    }
  } finally { await release() }
}

// The Cordis effect disposer cancels the current pass and prevents rearming.
// Polling merely checks the local due time, never the external source.
export function startScheduler(ctx: HostContext) {
  let closed = false
  let controller: AbortController | undefined
  let work: Promise<void> | undefined
  let timer: ReturnType<typeof setTimeout>
  const cancel = () => controller?.abort()
  const tick = () => {
    if (closed || work) return
    controller = new AbortController()
    work = runDue(ctx, controller.signal).catch(() => {
      if (!closed && !controller?.signal.aborted) ctx.logger.warn('models-helper: scheduled sync unavailable')
    }).finally(() => {
      work = undefined
      if (!closed) timer = setTimeout(tick, 60_000)
    })
  }
  const reconcile = () => exclusive(ctx, async () => {
    if (closed) return
    const state = await readState(ctx)
    await recover(ctx, state)
    await observeDetached(ctx, state, settingsView(ctx).config)
  }).catch(() => { if (!closed) ctx.logger.warn('models-helper: local state unavailable') })
  const off = ctx.on('settings/document-updated', (ns: string) => {
    if (ns === selfNamespace(ctx) || ns === 'llm-pi-ai') cancel()
    if (ns === 'llm-pi-ai') void reconcile()
  })
  const offKeys = ctx.on('credentials/reference-updated', cancel)
  void reconcile()
  timer = setTimeout(tick, 5000)
  return {
    cancel,
    async dispose() {
      closed = true
      clearTimeout(timer)
      off()
      offKeys()
      cancel()
      await work
    },
  }
}
