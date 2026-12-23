import { describe, expect, it, vi } from 'vitest'
import type { BindingDiff, FieldDiff, ModelDiff } from '../src/shared/rpc.ts'
import type { GroupsView, HistoryEntry } from '../src/shared/updates.ts'
import { emptyBuckets } from '../src/shared/cost.ts'
import type { HelperApi } from '../src/client/api.ts'
import { summarize } from '../src/client/cost-view.ts'
import { loadPrices, priceTableSnapshot, resetPrices } from '../src/client/prices.ts'
import { createReviewStore, writeUpdates } from '../src/client/Updates.tsx'
import {
  afterApply, decide, issueCount, manualAfterApply, outstanding, recommendAll, reviews, selectedPlans, unsubmittedAfterApply,
} from '../src/client/update-state.ts'

const source = { kind: 'openrouter' as const }
function groups(): GroupsView {
  return {
    revision: 2, llmRevision: 5, enabled: false, intervalHours: 24, migrated: false, suggestions: [], legacy: [],
    groups: ['alpha', 'beta'].map(routeId => ({
      groupId: routeId, name: 'Same provider', confirmed: true, go: false,
      members: [{ routeId, source, configured: true, models: [] }],
      access: 'binding', policy: { mode: 'manual' }, ignores: [],
    })),
  }
}

const name: FieldDiff = { field: 'name', old: 'A', new: 'B', baseline: 'A', provenance: 'source' }
const update: ModelDiff = { id: 'same/model', kind: 'update', defaultChecked: true, fields: [name] }
function diff(route = 'alpha', patch: Partial<BindingDiff> = {}): BindingDiff {
  return {
    route, source, api: 'openai-completions', baseURL: '', template: 'openrouter', online: true,
    planId: route + '-manual', revision: 5, policyRevision: 2, fetchedAt: '', locked: [],
    added: [], candidates: [], updates: [update], conflicts: [], removed: [], priceChanges: [],
    catalog: { sourceScope: route + '-account', provider: route, access: 'binding', source, endpoint: '',
      attemptedAt: '', online: true, complete: true },
    ...patch,
  }
}

function checked(...plans: BindingDiff[]) {
  return new Map(plans.map(item => [item.route, item]))
}

describe('M5 update center', () => {
  it.each([true, false])('requires new approval after apply, undo and recheck (explicit choice: %s)', explicit => {
    const view = groups()
    view.groups[0]!.policy.mode = 'maintain'
    const first = diff()
    const visible = reviews(view, [], checked(first))
    const before = explicit ? decide(new Map(), first, update, name, true) : new Map()
    expect(selectedPlans(visible, before)).toHaveLength(1)
    const decisions = afterApply(before, visible, { revision: 6, results: [{ route: 'alpha', changed: 1, skipped: 0 }] })
    // Undo restores the same source and current values with a new revision.
    view.llmRevision = 7
    const recheck = diff('alpha', { revision: 7, planId: 'fresh' })
    const entries = reviews(view, [], checked(recheck, diff('beta', { revision: 7 })))
    expect(selectedPlans(entries, decisions).map(plan => plan.route)).toEqual(['beta'])
    expect(selectedPlans(entries, decide(decisions, recheck, update, name, true)).map(plan => plan.route)).toEqual(['alpha', 'beta'])
  })

  it('refreshes the shared cost table for models added by partial apply or restored by undo', async () => {
    let configured = 'original'
    const call = vi.fn(async (method: string) => {
      if (method === 'prices.list') return { ok: true, value: { routes: [{
        route: 'alpha', displayName: 'A', bound: true, declared: true,
        models: [{ id: configured, price: { input: 2, output: 3 }, source: 'snapshot' }],
      }] } }
      configured = method === 'updates.apply' ? 'added' : 'original'
      return { ok: true, value: { revision: 6, results: [{ route: 'alpha', changed: 2, skipped: method === 'updates.apply' ? 1 : 0 }] } }
    })
    const api = { call } as unknown as HelperApi
    const costs = (id: string) => summarize({ alpha: { [id]: { ...emptyBuckets(), input: 1_000_000 } } }, priceTableSnapshot().table)
    resetPrices()
    try {
      await loadPrices(api)
      expect(costs('added').missing).toBe(1)
      await writeUpdates(api, { plans: [{ route: 'alpha', planId: 'reviewed', revision: 5,
        selection: [{ id: 'added', mode: 'add' }, { id: 'original', mode: 'remove' }] }] })
      expect(costs('added').amount).toBe(2)
      expect(costs('original').missing).toBe(1)
      await writeUpdates(api, { batchId: 'batch', token: 'preview' })
      expect(costs('original').amount).toBe(2)
      expect(call.mock.calls.map(([method]) => method)).toEqual(['prices.list', 'updates.apply', 'prices.list', 'updates.undo', 'prices.list'])
    } finally {
      resetPrices()
    }
  })

  it('keeps unconsumed plans on preflight rejection and prevents retry after an uncertain write', () => {
    const view = groups()
    const manual = checked(diff(), diff('beta'))
    const plans = selectedPlans(reviews(view, [], manual), new Map())
    const rejected = (code: string) => manualAfterApply(manual, plans, { ok: false, error: { code, message: '', details: {} } })
    const remaining = rejected('models-helper/refresh-required')
    expect(selectedPlans(reviews(view, [], remaining, { route: 'beta' }), new Map())).toEqual([plans[1]])
    expect(reviews({ ...view, revision: 3 }, [], remaining)).toHaveLength(0)
    const uncertain = reviews(view, [], rejected('models-helper/transport'))
    expect(issueCount(uncertain)).toBe(2)
    expect(selectedPlans(uncertain, new Map())).toEqual([])
    const partial = { revision: 6, results: [
      { route: 'alpha', changed: 1, skipped: 0 }, { route: 'beta', changed: 0, skipped: 1 },
    ] }
    expect(manualAfterApply(manual, plans, { ok: true, value: partial }).size).toBe(0)
  })

  it('counts selected but skipped no-store models without a journal, including complete write failures', () => {
    const view = groups()
    const group = view.groups[0]!
    group.access = 'go-account'
    group.scopeId = 'grant'
    const check = diff('alpha', { updates: [update, { ...update, id: 'second' }] })
    check.catalog!.access = group.access
    const entries = reviews(view, [], checked(check))
    const plans = selectedPlans(entries, new Map())
    const partial = { revision: 6, results: [{ route: 'alpha', changed: 1, skipped: 1, errorCode: 'models-helper/write-failed' }] }
    const pending = unsubmittedAfterApply([], entries, plans, partial)
    expect(pending.map(item => item.count)).toEqual([1])
    expect(unsubmittedAfterApply(pending, entries, plans, partial)).toEqual(pending)
    expect(unsubmittedAfterApply([], entries, plans, { revision: 5, results: [
      { route: 'alpha', changed: 0, skipped: 2 },
    ] }).map(item => item.count)).toEqual([2])
    expect(selectedPlans(entries, afterApply(new Map(), entries, partial))).toEqual([])
  })

  it('counts failed fields once per model and only retries verified failures against identical evidence', () => {
    const view = groups()
    const group = view.groups[0]!
    group.access = 'go-account'
    group.scopeId = 'grant'
    const capacity: FieldDiff = { field: 'maxTokens', old: 100, new: 200, provenance: 'source' }
    const first = { ...update, fields: [name, capacity] }
    const second = { ...first, id: 'second' }
    const check = diff('alpha', { updates: [first, second] })
    check.catalog!.access = group.access
    const entries = reviews(view, [], checked(check))
    const before = decide(new Map(), check, second, capacity, false)
    const plans = selectedPlans(entries, before)
    const partial = { batchId: 'review', revision: 6, results: [{ route: 'alpha', changed: 1, skipped: 2 }] }
    const history: HistoryEntry = { batchId: 'review', origin: 'ui', createdAt: '', items: [
      { routeId: 'alpha', modelId: first.id, field: 'name', status: 'applied' },
      { routeId: 'alpha', modelId: first.id, field: 'maxTokens', status: 'failed' },
      { routeId: 'alpha', modelId: second.id, field: 'name', status: 'conflict' },
    ] }
    expect(unsubmittedAfterApply([], entries, plans, partial, history).map(item => item.count)).toEqual([2])
    const retry = afterApply(before, entries, partial, history)
    expect(selectedPlans(entries, retry)[0]?.selection).toEqual([{ id: first.id, mode: 'update', fields: ['maxTokens'] }])
    const changed = { ...check, updates: [{ ...first, fields: [name, { ...capacity, new: 201 }] }, second] }
    expect(selectedPlans(reviews(view, [], checked(changed)), retry)).toEqual([])
    const other = { ...history, batchId: 'different' }
    expect(selectedPlans(entries, afterApply(before, entries, partial, other))).toEqual([])
  })

  it('keeps only a session count for a partially applied no-store route until local data or a new check supersedes it', async () => {
    const view = groups()
    const account = view.groups[0]!
    account.access = 'go-account'
    account.scopeId = 'grant'
    const second = { ...update, id: 'private-model' }
    const check = diff('alpha', { updates: [update, second] })
    check.catalog!.access = account.access
    const entries = reviews(view, [], checked(check))
    const decisions = decide(new Map(), check, second, name, false)
    const plans = selectedPlans(entries, decisions)
    const batch = { revision: 6, results: [{ route: 'alpha', changed: 1, skipped: 0 }] }
    const unsubmitted = unsubmittedAfterApply([], entries, plans, batch)
    expect(unsubmitted).toEqual([{
      route: 'alpha', groupId: 'alpha', scopeId: 'grant', access: 'go-account', revision: 2, llmRevision: 6, count: 1,
    }])
    view.llmRevision = 6
    const call = vi.fn(async (method: string) => ({ ok: true, value: method === 'updates.pending' ? { results: [] } : [] }))
    const store = createReviewStore({ call } as unknown as HelperApi)
    store.patch({ unsubmitted })
    await store.read(view)
    expect(store.snapshot().unsubmitted).toEqual(unsubmitted)
    expect(outstanding(unsubmitted, view, [], { groupId: 'beta' })).toEqual([])
    const next = { ...check, revision: 6, updates: [second] }
    const local = reviews(view, [next], new Map())
    expect(issueCount(local)).toBe(1)
    expect(outstanding(unsubmitted, view, local)).toEqual([])
    store.patch({ decisions })
    store.accept([next])
    expect(store.snapshot().unsubmitted).toEqual([])
    expect(unsubmittedAfterApply([], entries, selectedPlans(entries, new Map()), batch)).toEqual([])
    account.access = 'go-public'
    await store.read(view)
    expect(store.snapshot().manual.size).toBe(0)
    expect(store.snapshot().decisions.size).toBe(0)
  })

  it('counts a partial field selection and a sibling invalidated by the same write, dropping expired grants', async () => {
    const view = groups()
    const account = view.groups[0]!
    account.access = 'go-account'
    account.scopeId = 'grant'
    account.members.push(view.groups.pop()!.members[0]!)
    const a = diff('alpha', { updates: [{ ...update, fields: [name, { field: 'input', new: ['text'], provenance: 'source' }] }] })
    const b = diff('beta')
    a.catalog!.access = b.catalog!.access = account.access
    const entries = reviews(view, [], checked(a, b))
    const plans = selectedPlans(entries.slice(0, 1), new Map())
    const unsubmitted = unsubmittedAfterApply([], entries, plans, { revision: 6, results: [{ route: 'alpha', changed: 1, skipped: 0 }] })
    expect(unsubmitted.map(item => [item.route, item.count])).toEqual([['alpha', 1], ['beta', 1]])
    view.llmRevision = 6
    account.members[0]!.readOnly = 'detached'
    expect(outstanding(unsubmitted, view, []).map(item => item.route)).toEqual(['beta'])
    account.scopeId = 'replaced'
    const store = createReviewStore({ call: async () => ({ ok: true, value: { results: [] } }) } as unknown as HelperApi)
    store.patch({ unsubmitted })
    await store.read(view)
    expect(store.snapshot().unsubmitted).toEqual([])
  })

  it('shows a local inbox without treating its rows as a writable plan', () => {
    const entries = reviews(groups(), [diff()], new Map())
    expect(issueCount(entries)).toBe(1)
    expect(entries[0]!.diff.planId).toBeUndefined()
    expect(selectedPlans(entries, new Map())).toEqual([])
  })

  it('excludes discovery, automatic price refreshes and completed activity from badges', () => {
    const discovery = diff('alpha', { scope: { discover: true }, candidates: [
      { ...update, kind: 'candidate', defaultChecked: false },
    ] })
    const prices = diff('beta', { updates: [], priceChanges: [{ id: 'change', overridden: false }] })
    const view = groups()
    expect(issueCount(reviews(view, [], checked(discovery, prices)))).toBe(0)
    expect(issueCount(reviews(view, [], checked({ ...prices, priceConfirmation: true })))).toBe(1)
    const store = createReviewStore({} as HelperApi)
    store.accept([diff(), discovery])
    store.patch({ history: [{ batchId: 'done', createdAt: '', origin: 'background', items: [] }] })
    const { manual, local } = store.snapshot()
    expect(issueCount(reviews(view, local, manual))).toBe(1)
    expect(manual.get('alpha')?.scope).toBeUndefined()
  })

  it('keeps manual opt-outs across checks and isolates equal IDs on two accounts', () => {
    const decisions = decide(new Map(), diff(), update, name, false)
    const entries = reviews(groups(), [], checked(diff('alpha', { planId: 'refreshed' }), diff('beta')))
    expect(selectedPlans(entries, decisions)).toEqual([{
      route: 'beta', revision: 5, planId: 'beta-manual',
      selection: [{ id: 'same/model', mode: 'update', fields: ['name'] }],
    }])
    const replacement = diff()
    replacement.catalog!.sourceScope = 'other-account'
    expect(selectedPlans(reviews(groups(), [], checked(replacement)), decisions)).toHaveLength(1)
  })

  it('surfaces later background work without adding it to an open manual plan', () => {
    const inbox = diff('alpha', { candidates: [
      { id: 'new', kind: 'candidate', fields: [], defaultChecked: false },
    ] })
    const entries = reviews(groups(), [inbox], checked(diff()))
    expect(issueCount(entries)).toBe(2)
    expect(entries.find(row => row.additions.length)?.diff.planId).toBeUndefined()
    expect(selectedPlans(entries, new Map())[0]?.selection.map(row => row.id)).toEqual(['same/model'])
    const failed = diff('alpha', { error: 'offline' })
    failed.catalog!.attemptedAt = '2026-12-23T12:00:00Z'
    expect(selectedPlans(reviews(groups(), [failed], checked(diff())), new Map())).toEqual([])
  })

  it('retains explicit conflict choices only for unchanged evidence', () => {
    const field: FieldDiff = { ...name, old: 'manually edited', protected: true }
    const conflict: ModelDiff = { ...update, fields: [field], defaultChecked: false, kind: 'conflict' }
    const first = diff('alpha', { updates: [], conflicts: [conflict] })
    const decisions = decide(new Map(), first, conflict, field, true)
    const same = reviews(groups(), [], checked({ ...first, planId: 'another' }))
    expect(selectedPlans(same, new Map())).toEqual([])
    expect(selectedPlans(same, decisions)[0]?.planId).toBe('another')
    const consumed = afterApply(decisions, same, { revision: 6, results: [{ route: first.route, changed: 1, skipped: 0 }] })
    expect(selectedPlans(same, consumed)).toEqual([])
    const revised = { ...first, conflicts: [{ ...conflict, fields: [{ ...field, new: 'new evidence' }] }] }
    expect(selectedPlans(reviews(groups(), [], checked(revised)), decisions)).toEqual([])
    expect(selectedPlans(reviews(groups(), [], checked({ ...first, locked: ['same/model/name'] })), decisions)).toEqual([])
  })

  it('does not default to confirmed fields, inferred values, deletions or ambiguous additions', () => {
    const view = groups()
    view.groups[0]!.policy.fields = { name: 'confirm' }
    const changes = diff('alpha', {
      updates: [{ ...update, fields: [
        name, { field: 'contextWindow', old: 30, new: 20, provenance: 'source' },
        { field: 'maxTokens', old: 15, new: 30, provenance: 'inferred' },
      ] }],
      removed: [{ id: 'gone', kind: 'removed', fields: [], defaultChecked: false }],
      candidates: [{ id: 'new', kind: 'candidate', fields: [], defaultChecked: false, requiresRouteChoice: true }],
    })
    const entries = reviews(view, [], checked(changes))
    expect(issueCount(entries)).toBe(3)
    expect(selectedPlans(entries, recommendAll(new Map(), entries, true))).toEqual([])
    const selection = decide(new Map(), changes, changes.candidates[0]!, undefined, true)
    expect(selectedPlans(entries, selection)[0]?.selection).toEqual([{ id: 'new', mode: 'add' }])
  })

  it('preserves other local items after a model check and submits only the selected scope', () => {
    const view = groups()
    const local = [diff('alpha', { updates: [update, { ...update, id: 'other' }] })]
    const scope = { route: 'alpha', modelId: update.id }
    const manual = checked(diff('alpha', { scope }), diff('beta'))
    const entries = reviews(view, local, manual)
    expect(issueCount(entries)).toBe(3)
    expect(selectedPlans(entries, new Map()).map(row => row.route)).toEqual(['alpha', 'beta'])
    const visible = reviews(view, local, manual, scope)
    expect(issueCount(visible)).toBe(1)
    expect(selectedPlans(visible, new Map())[0]?.selection).toEqual([{ id: update.id, mode: 'update', fields: ['name'] }])
    expect(selectedPlans(entries, recommendAll(new Map(), visible, false)).map(row => row.route)).toEqual(['beta'])
    expect(issueCount(reviews(view, local, manual, { groupId: 'alpha' }))).toBe(2)
  })

  it('rejects expired revisions, detached accounts and mismatched source scopes', () => {
    const view = groups()
    const manual = checked(diff())
    expect(reviews({ ...view, revision: 3 }, [], manual)).toEqual([])
    expect(reviews({ ...view, llmRevision: 6 }, [], manual)).toEqual([])
    const local = diff()
    local.catalog!.sourceScope = 'changed'
    expect(selectedPlans(reviews(view, [local], manual), new Map())).toEqual([])
    view.groups[0]!.members[0]!.readOnly = 'detached'
    expect(reviews(view, [local], manual)).toEqual([])
  })

  it('prevents a stale local read from winning and never calls an online method', async () => {
    let release!: () => void
    const deferred = new Promise<void>(resolve => { release = resolve })
    const call = vi.fn(async (method: string) => ({ ok: true, value: method === 'updates.history' ? [] : { results: [diff('beta')] } }))
      .mockImplementationOnce(async () => {
        await deferred
        return { ok: true, value: { results: [diff()] } }
      })
    const store = createReviewStore({ call } as unknown as HelperApi)
    const earlier = store.read()
    await store.read()
    release()
    await earlier
    expect(store.snapshot().local[0]?.route).toBe('beta')
    expect(call.mock.calls.map(([method]) => method)).toEqual(['updates.pending', 'updates.pending', 'updates.history'])
  })

  it('gates duplicate actions and drops late updates after a reconnect', async () => {
    const store = createReviewStore({} as HelperApi)
    const start = vi.fn(async () => { await Promise.resolve(); store.accept([diff()]) })
    const first = store.run(start)
    const second = store.run(start)
    store.dispose()
    await Promise.all([first, second])
    expect(start).toHaveBeenCalledTimes(1)
    expect(store.snapshot().manual.size).toBe(0)
  })
})
