import { describe, expect, it, vi } from 'vitest'
import type { HelperApi } from '../src/client/api.ts'
import {
  aggregate, batchPage, blocked, count, filterRows, initialGroup, previewAdd, providerList, quote, rowsFor, search,
} from '../src/client/library.ts'
import { createWorkspace, subscribeEnhanced, workspace } from '../src/client/workspace.ts'
import { emptyPreferences, modelKey, type Preferences } from '../src/shared/preferences.ts'
import type { BindingDiff, RpcResult } from '../src/shared/rpc.ts'
import type { CatalogModel, CatalogView, GroupsView, GroupView } from '../src/shared/updates.ts'

const ref = (routeId: string, modelId = 'vendor/m1') => ({ routeId, modelId })
const source = { kind: 'openrouter' as const }
function group(id: string, routes = [id]): GroupView {
  return {
    groupId: id, scopeId: 'grant-' + id, name: 'Shared display name', confirmed: true,
    go: false, access: 'binding', policy: { mode: 'manual' }, ignores: [],
    members: routes.map(routeId => ({
      routeId, configured: true, source, models: [{ ...ref(routeId), name: 'Local name' }],
    })),
  }
}
function model(routeId: string, patch: Partial<CatalogModel> = {}): CatalogModel {
  return {
    ...ref(routeId), name: 'Remote name', vendor: 'Company', family: 'Series', provenance: {},
    configured: false, deleted: false, pending: false, eligibility: 'eligible',
    unit: 'USD/1M', quoteStatus: 'missing', ...patch,
  }
}
function catalog(route: string, ...models: CatalogModel[]): CatalogView {
  return {
    sourceScope: 'scope-' + route, provider: 'openrouter', source, access: 'binding', endpoint: '',
    attemptedAt: '', online: true, complete: true, models,
  }
}
function plan(route: string, groupId: string, ids: string[]): BindingDiff {
  return {
    route, source, template: 'openrouter', api: 'openai-completions', baseURL: '', revision: 17,
    planId: route + '-plan', scope: { groupId, discover: true }, online: true, fetchedAt: '',
    catalog: catalog(route), added: [], conflicts: [], updates: [], removed: [], priceChanges: [], locked: [],
    candidates: ids.map(id => ({ id, kind: 'candidate', fields: [], defaultChecked: false })),
  }
}

describe('M5 provider library', () => {
  it('restores a valid group and falls back to the first configured account, excluding unused templates from counts', () => {
    const unused = group('unused')
    unused.members[0]!.configured = false
    const providers = [unused, group('first', ['a', 'b', 'c', 'd']), group('second')]
    expect(initialGroup(providers, 'second')?.groupId).toBe('second')
    expect(initialGroup(providers, 'gone')?.groupId).toBe('first')
    expect(initialGroup([])).toBeUndefined()
    expect(providers.map(count)).toEqual([0, 4, 1])
    expect(rowsFor(unused, new Map(), false)).toEqual([])
    expect(rowsFor(providers[1]!, new Map(), false).map(r => r.routeId)).toEqual(['a', 'b', 'c', 'd'])
  })

  it('restores only visible groups but reveals an explicitly requested native template', () => {
    const template = group('unused')
    template.members[0]!.configured = false
    delete template.members[0]!.source
    const available = group('active')
    const providers = [template, available]
    const restored = providerList(providers, false, 'unused')
    expect(restored.group).toBe(available)
    expect(restored.candidates).toEqual([available])
    expect(providerList(providers, true, 'unused').group).toBe(template)
    expect(providerList(providers, false, 'active', 'unused')).toMatchObject({ group: template, expanded: true })
    expect(providerList([template], false, 'unused').group).toBe(template)
  })

  it('keeps configured names and quotes local to a specific route, including free, unknown and missing rates', () => {
    const catalogs = new Map([
      ['a', catalog('a', model('a', { quoteStatus: 'quoted', quote: { input: 1, output: 2 } }))],
      ['b', catalog('b', model('b', { quoteStatus: 'quoted', quote: { input: 4, output: 16 } }))],
      ['c', catalog('c', model('c', { quoteStatus: 'free', quote: { input: 0, output: 0 } }))],
      ['d', catalog('d', model('d', { quoteStatus: 'unknown', quote: { input: 3, output: 6 } }))],
      ['e', catalog('e', model('a', { quoteStatus: 'quoted', quote: { input: 1, output: 2 } }))],
    ])
    const rows = ['a', 'b', 'c', 'd', 'e', 'f'].flatMap(id => rowsFor(group(id), catalogs, false))
    expect(rows.map(quote)).toEqual([
      { input: 1, output: 2 }, { input: 4, output: 16 }, { input: 0, output: 0 }, undefined, undefined, undefined,
    ])
    expect(rows.every(row => row.name === 'Local name')).toBe(true)
    expect(quote({ ...rows[0]!, modelId: 'another-version' })).toBeUndefined()
  })

  it('does not use a public listing as workspace access evidence or leak a detached catalog', () => {
    const account = group('a')
    account.access = 'go-account'
    const listing = catalog('a', model('a', { modelId: 'new', quoteStatus: 'quoted', quote: { input: 2, output: 3 } }))
    listing.access = 'go-public'
    const catalogs = new Map([['a', listing]])
    const row = rowsFor(account, catalogs, true)[0]!
    expect(blocked(row)).toBe('public')
    expect(quote(row)).toBeUndefined()
    account.members[0]!.readOnly = 'detached'
    expect(rowsFor(account, catalogs, true)).toEqual([])
    expect(rowsFor(account, catalogs, false)[0]?.detail).toBeUndefined()
  })

  it('groups only matching canonical identities and versions, preserving each real target and an explicit correction', () => {
    const account = group('one', ['a', 'b', 'c', 'd', 'e', 'f'])
    const exact = { version: '2026-01-01', canonicalId: 'vendor/model-2026-01-01' }
    const catalogs = new Map(account.members.map(({ routeId }) => [
      routeId, catalog(routeId, model(routeId, {
        ...['a', 'b', 'c', 'f'].includes(routeId) ? exact : {},
        ...routeId === 'c' ? { version: '2026-01-02' } : {},
      })),
    ] as const))
    account.members[5]!.models[0]!.canonicalId = 'other/vendor-version'
    const rows = rowsFor(account, catalogs, false)
    expect(aggregate(rows, true).map(bucket => bucket.map(item => item.routeId))).toEqual([
      ['a', 'b'], ['c'], ['d'], ['e'], ['f'],
    ])
    expect(aggregate(rows, false).map(bucket => bucket.length)).toEqual([1, 1, 1, 1, 1, 1])
  })

  it('does not combine aliases with missing or floating version evidence', () => {
    const account = group('one', ['a', 'b'])
    const catalogs = new Map(account.members.map(({ routeId }) => [
      routeId, catalog(routeId, model(routeId, { canonicalId: 'vendor/model', version: undefined })),
    ] as const))
    const buckets = () => aggregate(rowsFor(account, catalogs, false), true)
    expect(buckets()).toHaveLength(2)
    for (const c of catalogs.values()) c.models[0]!.version = 'latest'
    expect(buckets()).toHaveLength(2)
    for (const c of catalogs.values()) c.models[0]!.version = undefined
    for (const member of account.members) member.models[0]!.canonicalId = 'vendor/version-1'
    expect(buckets()).toHaveLength(1)
  })

  it('searches across fields and filters hidden, favorite and recent models by exact route and model', () => {
    const catalogs = new Map([
      ['a', catalog('a', model('a', { input: ['text', 'image'] }))],
      ['b', catalog('b', model('b', { reasoning: true }))],
    ])
    const rows = rowsFor(group('same', ['a', 'b', 'c']), catalogs, false)
    const prefs: Preferences = {
      ...emptyPreferences(), favorites: [ref('a'), ref('c')], recent: [ref('b'), ref('a')], hidden: [ref('c')],
    }
    const ids = (filter: Parameters<typeof filterRows>[2]) => filterRows(rows, '', filter, prefs).map(row => row.routeId)
    expect(search('  M1   company ', 'Company', 'Vendor/M1')).toBe(true)
    expect(filterRows(rows, 'Local company SERIES m1', 'all', prefs)).toHaveLength(2)
    expect(ids('favorites')).toEqual(['a'])
    expect(ids('recent')).toEqual(['b', 'a'])
    expect(ids('hidden')).toEqual(['c'])
    expect(ids('image')).toEqual(['a'])
    expect(ids('reasoning')).toEqual(['b'])
    expect(count(rows[0]!.group)).toBe(3)
  })

  it('selects only eligible visible rows and retains hidden selections across filters and pages', () => {
    const account = group('a')
    account.ignores.push({ routeId: 'a', kind: 'model', value: 'ignored' })
    const listing = catalog('a', model('a'), model('a', { modelId: 'ignored' }),
      model('a', { modelId: 'policy', ignored: true }), model('a', { modelId: 'other', eligibility: 'protocol-unverified' }),
      model('a', { modelId: 'first' }), model('a', { modelId: 'second' }))
    const rows = rowsFor(account, new Map([['a', listing]]), true)
    expect(rows.map(blocked)).toEqual(['configured', 'ignored', 'ignored', 'protocol-unverified', undefined, undefined])
    expect(filterRows(rows, '', 'available', emptyPreferences()).map(r => r.modelId)).toEqual(['first', 'second'])
    const page = batchPage(rows.slice(0, 5), new Map(), true)
    expect([...page.next.values()]).toEqual([ref('a', 'first')])
    expect(page.visible).toBe(1)
    const filtered = batchPage(rows.slice(5), page.next, true)
    expect(filtered.hidden).toBe(1)
    expect(filtered.next.size).toBe(2)
    expect(page.next.size).toBe(1)
    const clear = batchPage(rows.slice(5), filtered.next, false)
    expect([...clear.next.keys()]).toEqual([modelKey(ref('a', 'first'))])
    listing.online = false
    expect(batchPage(rows, clear.next)).toMatchObject({ visible: 0, hidden: 1 })
  })

  it('builds only the reviewed per-route subsets and retains Host confirmation requirements without writing', () => {
    const account = group('g', ['a', 'b'])
    const a = plan('a', 'g', ['x', 'y', 'z'])
    const b = plan('b', 'g', ['x', 'y'])
    a.candidates[0]!.quickAdd = true
    b.candidates[0]!.requiresRouteChoice = true
    const refs = [ref('a', 'x'), ref('a', 'x'), ref('b', 'x'), ref('a', 'z'), ref('b', 'gone')]
    const before = structuredClone([account, refs, a, b])
    const preview = previewAdd(account, refs, [a, b])
    expect(preview.plans).toEqual([
      { route: 'a', revision: 17, planId: 'a-plan', selection: [{ id: 'x', mode: 'add' }, { id: 'z', mode: 'add' }] },
      { route: 'b', revision: 17, planId: 'b-plan', selection: [{ id: 'x', mode: 'add' }] },
    ])
    expect(preview.entries.map(entry => entry.row.quickAdd)).toEqual([true, undefined, undefined])
    expect(preview.entries[1]?.row.requiresRouteChoice).toBe(true)
    expect(preview.skipped).toEqual([ref('b', 'gone')])
    expect([account, refs, a, b]).toEqual(before)
  })

  it('skips foreign, stale, missing, configured and read-only targets even if a previous draft selected them', () => {
    const account = group('one')
    const selected = [ref('one', 'new')]
    const proposal = plan('one', 'one', ['new', 'vendor/m1'])
    const info = proposal.catalog!
    for (const alternative of [
      { ...proposal, scope: { discover: true, groupId: 'another' } },
      { ...proposal, scope: { discover: false, groupId: 'one' } },
      { ...proposal, catalog: { ...info, access: 'go-public' as const } },
      { ...proposal, catalog: { ...info, complete: false } },
      { ...proposal, online: false },
      { ...proposal, error: 'offline' },
      { ...proposal, planId: undefined },
      { ...proposal, candidates: proposal.candidates.map(row => ({ ...row, ignored: true })) },
    ]) expect(previewAdd(account, selected, [alternative])).toEqual({ plans: [], entries: [], skipped: selected })
    expect(previewAdd(account, [ref('one')], [proposal]).plans).toEqual([])
    account.members[0]!.readOnly = 'adapter'
    expect(previewAdd(account, selected, [proposal]).skipped).toEqual(selected)
  })

  it('accepts an unconfirmed single-route preview only with an explicit route scope', () => {
    const account = group('route:a', ['a'])
    account.confirmed = false
    const proposal = plan('a', account.groupId, ['new'])
    const selected = [ref('a', 'new')]
    expect(previewAdd(account, selected, [proposal]).plans).toHaveLength(0)
    proposal.scope = { route: 'a', discover: true }
    expect(previewAdd(account, selected, [proposal]).plans).toHaveLength(1)
  })
})

function view(revision: number): GroupsView {
  return {
    revision, llmRevision: 1, enabled: false, intervalHours: 24, migrated: true,
    suggestions: [], legacy: [], groups: [group(String(revision))],
  }
}
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}
function helper(call: (method: string) => Promise<RpcResult<unknown>>): HelperApi {
  return { call } as unknown as HelperApi
}
const ok = <T>(value: T) => ({ ok: true as const, value })

describe('M5 shared client workspace', () => {
  it('loads only local state, with an older group and preference response unable to replace a newer one', async () => {
    const original = deferred<GroupsView>()
    const prefs = deferred<Preferences>()
    let reads = 0
    let lookups = 0
    const call = vi.fn(async (method: string) => {
      if (method === 'groups.list') return ok(reads++ ? view(2) : await original.promise)
      if (method === 'preferences.get') return ok(lookups++ ? { ...emptyPreferences(), lastGroup: '2' } : await prefs.promise)
      throw new Error('Unexpected source request')
    })
    const client = createWorkspace(helper(call))
    const earlier = client.reload()
    await Promise.resolve()
    await client.reload()
    original.resolve(view(1))
    prefs.resolve({ ...emptyPreferences(), lastGroup: '1' })
    await earlier
    expect(client.snapshot()).toMatchObject({ view: { revision: 2 }, prefs: { lastGroup: '2' }, busy: false })
    expect(new Set(call.mock.calls.map(([method]) => method))).toEqual(new Set(['groups.list', 'preferences.get']))
  })

  it('preserves a successful preference write when a slower first read finishes', async () => {
    const initial = deferred<Preferences>()
    const client = createWorkspace(helper(async method => {
      if (method === 'groups.list') return ok(view(1))
      if (method === 'preferences.get') return ok(await initial.promise)
      return ok({ ...emptyPreferences(), enhanced: true })
    }))
    const loading = client.reload()
    await Promise.resolve()
    expect(await client.prefer({ kind: 'enhanced', enabled: true })).toBe(true)
    initial.resolve(emptyPreferences())
    await loading
    expect(client.snapshot().prefs.enhanced).toBe(true)
  })

  it('hydrates preferences after a parallel failed write and keeps its error visible', async () => {
    const initial = deferred<Preferences>()
    const failure = { code: 'models-helper/unavailable', message: '', details: {} }
    const client = createWorkspace(helper(async method => {
      if (method === 'groups.list') return ok(view(1))
      if (method === 'preferences.get') return ok(await initial.promise)
      return { ok: false, error: failure }
    }))
    const loading = client.reload()
    await Promise.resolve()
    expect(await client.prefer({ kind: 'group', groupId: 'new' })).toBe(false)
    initial.resolve({ ...emptyPreferences(), favorites: [ref('a')] })
    await loading
    expect(client.snapshot().prefs.favorites).toEqual([ref('a')])
    expect(client.snapshot().preferenceError).toBe(failure)
  })

  it('drops queued writes on reset and lets the new profile load while the old request is in flight', async () => {
    const pending = deferred<Preferences>()
    const call = vi.fn(async (method: string) => {
      if (method === 'preferences.change') return ok(await pending.promise)
      if (method === 'groups.list') return ok(view(2))
      return ok({ ...emptyPreferences(), lastGroup: '2' })
    })
    const api = helper(call)
    const client = workspace(api)
    const first = client.prefer({ kind: 'enhanced', enabled: true })
    const queued = client.prefer({ kind: 'group', groupId: 'old' })
    await Promise.resolve()
    client.reset()
    expect(client.snapshot().prefs.enhanced).toBe(false)
    await client.reload()
    expect(client.snapshot().prefs.lastGroup).toBe('2')
    pending.resolve({ ...emptyPreferences(), lastGroup: 'old', enhanced: true })
    expect(await Promise.all([first, queued])).toEqual([false, false])
    expect(call.mock.calls.filter(([method]) => method === 'preferences.change')).toHaveLength(1)
    expect(client.snapshot()).toMatchObject({ view: { revision: 2 }, prefs: { lastGroup: '2', enhanced: false } })
  })

  it('shares the picker preference only within one connection and stops notifying on release', async () => {
    const api = helper(async method => method === 'groups.list' ? ok(view(1))
      : ok({ ...emptyPreferences(), enhanced: method === 'preferences.change' }))
    const enabled = vi.fn()
    const release = subscribeEnhanced(api, enabled)
    expect(enabled).toHaveBeenCalledWith(false)
    await workspace(api).prefer({ kind: 'enhanced', enabled: true })
    expect(enabled.mock.calls).toEqual([[false], [true]])
    expect(workspace(helper(async () => ok(emptyPreferences()))).snapshot().prefs.enhanced).toBe(false)
    release()
    workspace(api).reset()
    expect(enabled).toHaveBeenCalledTimes(2)
  })
})
