import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { HostContext } from './dsh.ts'
import type { Binding, PriceFile, SnapshotFile } from './domain.ts'
import { OFFERED_COMPAT } from './domain.ts'
import type { GroupView, GroupsView, Policy, UpdateMethods } from '../shared/updates.ts'
import { MODEL_FIELDS, deriveKeyRef } from '../shared/rpc.ts'
import { loadTemplateCatalog } from './pi-ai.ts'
import { effectiveConfig, effectiveProfile, routeDirectory, routeIds, userModels, userProfile } from './routes.ts'
import { GO_MODELS_URL, normalizeBaseURL } from './sources.ts'
import { legacyDir, llmDescriptor, readBindings, readPriceFile, writePriceFile } from './store.ts'
import { checkVersion, digest, emptyRoute, exclusive, groupFor, invalid, readState, safeId, saveState, settingsView, stale,
  type Group, type LocalState, type SyncConfig } from './state.ts'
import { deepEqual, iso } from './util.ts'
import { normalizePrice } from '../shared/cost.ts'

type Args<K extends keyof UpdateMethods> = UpdateMethods[K]['args']
export function routeIdentity(ctx: HostContext, route: string): string {
  const profile = effectiveProfile(ctx, route)
  const binding = readBindings(ctx)[route]
  return digest([route, !!profile, profile?.api, profile?.baseURL, profile?.apiKeyEnv,
    binding?.template, binding?.source, binding?.baseURL, binding?.api,
    ...binding?.instanceId ? [binding.instanceId] : []])
}

export function readOnly(ctx: HostContext, route: string, binding?: Binding): GroupView['members'][number]['readOnly'] {
  const entry = routeDirectory(ctx).get(route)
  if (!entry || !deepEqual(entry.settingsPath, ['providers', route])) return 'adapter'
  if (entry.declared !== true && !userProfile(ctx, route)?.models?.length) return 'catalog'
  const profile = effectiveProfile(ctx, route)
  const user = userProfile(ctx, route)
  const models = userModels(ctx, route)
  if (entry.declared === undefined || entry.error || !profile || !user || !models.length || user.models?.length !== models.length ||
      !deepEqual(profile.models?.map(m => m.id), models.map(m => m.id)) ||
      models.some(m => !safeId(m.id)) || new Set(models.map(m => m.id)).size !== models.length ||
      Object.keys(profile.modelOverrides ?? {}).length || !profile.api || !Object.hasOwn(OFFERED_COMPAT, profile.api) ||
      !profile.baseURL || !safeId(route)) return 'configuration'
  if (!binding) return 'unbound'
  if (binding.api !== profile.api ||
      normalizeBaseURL(binding.api, binding.baseURL) !== normalizeBaseURL(binding.api, profile.baseURL)) return 'configuration'
}

export function goRoute(binding: Binding | undefined): boolean {
  return binding?.template === 'opencode-go' &&
    /^https:\/\/opencode\.ai\/(inference|zen)\/go(?:\/[\w.-]+)*\/?$/.test(binding.baseURL)
}
function makeGroup(ctx: HostContext, routes: string[], name: string, id: string = randomUUID()): Group {
  return {
    groupId: id, name, members: routes.map(routeId => ({ routeId, identity: routeIdentity(ctx, routeId) })),
    generation: randomUUID(), mappings: [], ignores: [], access: 'binding', policy: { mode: 'manual' },
  }
}

// Only compare the current secret with the random grant's verifier. Neither
// the scope key, config, journal nor a client result is derived from a secret.
export async function credentialsFor(ctx: HostContext, group: Group) {
  const values: (string | undefined)[] = []
  for (const { routeId } of group.members) {
    const ref = effectiveProfile(ctx, routeId)?.apiKeyEnv
    const value = ref ? (await ctx.get('credentials')?.resolve(ref))?.value : undefined
    values.push(value)
  }
  if (group.access === 'go-account' && (!values[0] || values.some(v => v !== values[0]))) stale()
  return { verifier: digest([group.generation, group.access, group.members, 'catalog', GO_MODELS_URL, values]), key: group.access === 'go-account' ? values[0] : undefined }
}

export async function authorized(ctx: HostContext, state: LocalState, group: Group) {
  if (!state.verifiers[group.generation]) stale()
  for (const m of group.members) {
    if (state.detached.includes(m.identity) || m.identity !== routeIdentity(ctx, m.routeId)) stale()
    if (group.access !== 'binding' && !goRoute(readBindings(ctx)[m.routeId])) stale()
  }
  const { verifier, key } = await credentialsFor(ctx, group).catch(() => stale())
  if (state.verifiers[group.generation] !== verifier) stale()
  return key
}

// Membership is part of the account grant. Removing one member retires
// that grant even if the same route, URL and credential are later restored.
export async function revokeMembership(ctx: HostContext, config: SyncConfig, state: LocalState,
  group: Group, route: string) {
  const members = group.members.filter(m => m.routeId !== route)
  const valid = members.length > 0 && await authorized(ctx, state, group).then(() => true, () => false)
  delete state.verifiers[group.generation]
  delete state.timers[group.generation]
  if (!members.length) {
    config.groups = config.groups.filter(g => g !== group)
    return
  }
  group.members = members
  group.generation = randomUUID()
  group.policy = { mode: 'manual' }
  group.access = 'binding'
  group.mappings = group.mappings.filter(m => m.routeId !== route)
  group.ignores = group.ignores.filter(i => i.routeId !== route)
  // Previously detached accounts still require explicit confirmation.
  if (valid) state.verifiers[group.generation] = (await credentialsFor(ctx, group)).verifier
}

export async function observeDetached(ctx: HostContext, state: LocalState, config: SyncConfig) {
  if (!llmDescriptor(ctx)) return
  let changed = false
  for (const group of config.groups) {
    for (const member of group.members) {
      if (!state.detached.includes(member.identity) && member.identity !== routeIdentity(ctx, member.routeId)) {
        state.detached.push(member.identity)
        changed = true
      }
    }
  }
  if (changed) await saveState(ctx, state)
}

async function legacy(ctx: HostContext, strict = false) {
  async function load<T extends { routes: object }>(file: string): Promise<T['routes']> {
    try {
      const { routes } = JSON.parse(await readFile(join(legacyDir(ctx), file), 'utf8'))
      if (!routes || typeof routes !== 'object' || Array.isArray(routes)) invalid()
      return routes
    } catch (error) {
      if (strict && (error as NodeJS.ErrnoException).code !== 'ENOENT') invalid()
      return {}
    }
  }
  const snapshots = await load<SnapshotFile>('snapshots.json')
  const prices = await load<PriceFile>('prices.json')
  const rows = Object.keys(readBindings(ctx)).map(routeId => ({
    routeId, snapshot: Object.hasOwn(snapshots, routeId), prices: Object.hasOwn(prices, routeId),
  }))
  return { rows, snapshots, prices }
}

async function migrate(ctx: HostContext, config: SyncConfig, state: LocalState, prices: PriceFile) {
  const old = await legacy(ctx, true)
  const bindings = readBindings(ctx)
  for (const { routeId: route, snapshot, prices: hasPrices } of old.rows) {
    const profile = effectiveProfile(ctx, route)
    if (!safeId(route) || !profile || readOnly(ctx, route, bindings[route])) {
      if (snapshot || hasPrices) stale()
      continue
    }
    const group = groupFor(config, route)
    if (!group) config.groups.push(makeGroup(ctx, [route], profile.displayName ?? route))
    if (!snapshot && !hasPrices) continue

    // M3 files are home-wide. Require explicit confirmation, a live binding
    // with a known account and overlapping evidence for an unscoped snapshot.
    if (group) await authorized(ctx, state, group)
    const identity = routeIdentity(ctx, route)
    const ref = profile.apiKeyEnv
    const data = state.routes[route] ??= emptyRoute(identity)
    if (!ref || !(await ctx.get('credentials')?.resolve(ref))?.value || data.identity !== identity ||
        state.detached.includes(identity) || data.legacyBlocked) stale()
    const current = new Set(userModels(ctx, route).map(m => m.id))
    const prior = old.snapshots[route]
    const source = old.prices[route]
    for (const row of [prior, source]) {
      if (row === undefined) continue
      if (!row || !row.models || typeof row.models !== 'object' || Array.isArray(row.models) ||
          !Object.keys(row.models).every(safeId)) invalid()
      if ('identity' in row && row.identity !== identity) stale()
    }
    if (prior) {
      const ids = Object.keys(prior.models)
      if (!prior.identity && ids.length && !ids.some(id => current.has(id))) stale()
      // Previous presence proves deletion only. Never adopt M3 ownership.
      const deleted = new Set([...data.deleted, ...ids.filter(id => !current.has(id))])
      data.deleted = [...deleted]
      data.configured = [...new Set([...data.configured, ...current])]
      data.pending = data.pending.filter(id => !deleted.has(id) && !current.has(id))
    }
    if (source) {
      for (const [id, value] of Object.entries(source.models)) {
        if (!current.has(id) || prices.routes[route]?.models[id]) continue
        const price = normalizePrice(value)
        if (!price || !safeId(source.fetchedAt)) invalid()
        const row = prices.routes[route] ??= { fetchedAt: source.fetchedAt, online: false, models: {} }
        row.models[id] = price
        if (row.online || row.fetchedAt !== source.fetchedAt) (row.legacyAt ??= {})[id] = source.fetchedAt
      }
    }
  }
  config.migrated = true
}

export async function groupsList(ctx: HostContext): Promise<GroupsView> {
  const view = settingsView(ctx)
  const { config } = view
  const state = await exclusive(ctx, async () => {
    const data = await readState(ctx)
    checkVersion(ctx, view)
    await observeDetached(ctx, data, config)
    return data
  })
  const { rows } = await legacy(ctx)
  const llm = ctx.get('llm')
  const live = new Map(llm?.listProviders?.().map(p => [p.id, p.name]))
  const directory = new Map(llm?.listConfigurableProviders().map(p => [p.provider, p]))
  const profiles = effectiveConfig(ctx).providers ?? {}
  const bindings = readBindings(ctx)
  const catalog = await loadTemplateCatalog(ctx).catch(() => undefined)
  const all = new Set([...Object.keys(profiles), ...live.keys(), ...directory.keys(), ...Object.keys(bindings)])
  const groups: GroupView[] = []
  const suggestions = new Map<string, string[]>()
  const ungrouped = [...all].filter(id => safeId(id) && !groupFor(config, id))
  const entries: Group[] = [...config.groups, ...ungrouped.map((route): Group => ({
    groupId: 'route:' + route, name: profiles[route]?.displayName ?? live.get(route) ?? directory.get(route)?.displayName ?? route,
    members: [{ routeId: route, identity: '' }], generation: '', ignores: [], mappings: [], policy: { mode: 'manual' }, access: 'binding',
  }))]
  for (const group of entries) {
    const confirmed = !group.groupId.startsWith('route:')
    const members: GroupView['members'] = []
    const timer = state.timers[group.generation]
    const valid = !confirmed || await authorized(ctx, state, group).then(() => true, () => false)
    for (const { routeId } of group.members) {
      const profile = profiles[routeId]
      const binding = bindings[routeId]
      const configured = !!profile || live.has(routeId)
      const pi = directory.get(routeId)?.settingsNs === 'llm-pi-ai'
      // Only the verified pi-ai adapter lists models from a local snapshot.
      const local = pi && live.has(routeId) ? await llm?.listModels?.(routeId).catch(() => undefined) : undefined
      const models = local?.length ? local : profile?.models?.length ? profile.models : pi ? catalog?.models(routeId) ?? [] : []
      const reason = !valid || (!configured && binding) ? 'detached'
        : !pi ? 'adapter' : !profile && directory.get(routeId)?.declared !== true ? 'catalog' : readOnly(ctx, routeId, binding)
      members.push({
        routeId, configured, api: profile?.api, source: binding?.source, readOnly: reason,
        models: models.map(({ id, name }) => ({
          routeId, modelId: id, name,
          canonicalId: group.mappings.find(m => m.routeId === routeId && m.modelId === id)?.canonicalId,
        })),
      })
      if (!reason && binding && routeId.startsWith(binding.template + '-')) {
        const key = JSON.stringify([binding.template, binding.source, goRoute(binding) ? 'go' : binding.baseURL])
        suggestions.set(key, [...suggestions.get(key) ?? [], routeId])
      }
    }
    groups.push({
      groupId: group.groupId, name: group.name, confirmed, members, policy: group.policy,
      ...confirmed && valid ? { scopeId: digest([group.generation]) } : {},
      go: group.members.every(m => goRoute(bindings[m.routeId])),
      ignores: group.ignores, access: group.access,
      lastSuccess: timer?.success ? iso(timer.success) : undefined, nextAttempt: timer ? iso(timer.next) : undefined,
    })
  }
  return {
    groups, revision: view.revision, llmRevision: view.llmRevision, migrated: config.migrated,
    legacy: rows, enabled: config.enabled, intervalHours: config.intervalHours,
    suggestions: [...suggestions.values()].filter(ids => ids.length > 1 && new Set(ids.map(id => groupFor(config, id)?.groupId ?? id)).size > 1),
  }
}

export function validatePolicy(p: Policy) {
  if (!p || !['manual', 'maintain', 'subscribe', 'follow'].includes(p.mode) ||
      (p.additions !== undefined && !['notify', 'add'].includes(p.additions)) ||
      (p.capability !== undefined && !['image', 'reasoning'].includes(p.capability)) ||
      [p.vendor, p.family].some(s => s !== undefined && !safeId(s)) ||
      (p.mode === 'subscribe' && !p.vendor && !p.family && !p.capability)) invalid()
  for (const [field, rule] of Object.entries(p.fields ?? {})) {
    if (![...MODEL_FIELDS, 'price', 'shrink', 'missing'].includes(field) || !['auto', 'confirm', 'ignore'].includes(rule)) invalid()
  }
}

type EditMethod = Exclude<keyof UpdateMethods, 'groups.list' | `catalog.${string}` | `updates.${string}` | `credentials.${string}`>
type Edit = { [K in EditMethod]: { method: K; args: Args<K> } }[EditMethod]
export async function editGroups(ctx: HostContext, edit: Edit): Promise<GroupsView> {
  await exclusive(ctx, async () => {
    const { ns, config, revision } = checkVersion(ctx, edit.args)
    const state = await readState(ctx)
    const initial = structuredClone(config)
    let importedPrices: PriceFile | undefined
    let rollback: { state: LocalState; prices: PriceFile } | undefined
    const bindings = readBindings(ctx)
    if (edit.method === 'sync.configure') {
      const { enabled, intervalHours = config.intervalHours } = edit.args
      if (typeof enabled !== 'boolean' || !Number.isInteger(intervalHours) || intervalHours < 1 || intervalHours > 720) invalid()
      config.enabled = enabled
      config.intervalHours = intervalHours
    } else if (edit.method === 'groups.migrate') {
      if (edit.args.confirm !== true) invalid()
      if (config.migrated) return
      importedPrices = await readPriceFile(ctx, true)
      rollback = { state: structuredClone(state), prices: structuredClone(importedPrices) }
      await migrate(ctx, config, state, importedPrices)
    } else if (edit.method === 'groups.save') {
      const { groupId, name, routes, confirm } = edit.args
      const target = config.groups.find(g => g.groupId === groupId)
      if (!safeId(name) || !name.trim() || (groupId !== undefined && !target)) invalid()
      if (!routes) {
        if (!target) invalid()
        target.name = name.trim()
      } else {
        const known = new Set([...Object.keys(effectiveConfig(ctx).providers ?? {}),
          ...ctx.get('llm')?.listProviders?.().map(p => p.id) ?? [],
          ...ctx.get('llm')?.listConfigurableProviders().map(p => p.provider) ?? []])
        if (confirm !== true || !Array.isArray(routes) || !routes.length || routes.some(id => !safeId(id) || !known.has(id)) ||
            new Set(routes).size !== routes.length) invalid()
        const next: Group[] = []
        for (const g of config.groups) {
          const rest = g.members.filter(m => !routes.includes(m.routeId))
          if (g === target) {
            for (const m of rest) next.push(makeGroup(ctx, [m.routeId], m.routeId))
          } else if (rest.length === g.members.length) next.push(g)
          else if (rest.length) {
            const retained = new Set(rest.map(m => m.routeId))
            next.push({
              ...g, members: rest, policy: { mode: 'manual' }, access: 'binding', generation: randomUUID(),
              mappings: g.mappings.filter(m => retained.has(m.routeId)),
              ignores: g.ignores.filter(i => retained.has(i.routeId)),
            })
          }
        }
        const updated = makeGroup(ctx, routes, name.trim(), groupId)
        next.push(updated)
        config.groups = next
      }
    } else {
      const id = edit.args.groupId
      const group = config.groups.find(g => g.groupId === id)
      if (!group) invalid()
      if (edit.method === 'groups.policy') {
        validatePolicy(edit.args.policy)
        group.policy = edit.args.policy
      } else if (edit.method === 'groups.authorize') {
        const { access, confirm } = edit.args
        if (confirm !== true || !['binding', 'go-public', 'go-account'].includes(access) ||
            (access !== 'binding' && group.members.some(m => !goRoute(bindings[m.routeId])))) invalid()
        group.access = access
        group.generation = randomUUID()
        group.policy = { mode: 'manual' }
        group.ignores = []
      } else if (edit.method === 'groups.map') {
        const { routeId, modelId, canonicalId } = edit.args
        if (!group.members.some(m => m.routeId === routeId) || !safeId(modelId) ||
            (canonicalId !== undefined && !safeId(canonicalId))) invalid()
        group.mappings = group.mappings.filter(m => m.routeId !== routeId || m.modelId !== modelId)
        if (canonicalId) group.mappings.push({ routeId, modelId, canonicalId })
      } else {
        const { rule, restore } = edit.args
        if (!rule || !group.members.some(m => m.routeId === rule.routeId) ||
            !['vendor','family','model','change'].includes(rule.kind) || !safeId(rule.value)) invalid()
        group.ignores = group.ignores.filter(i => !deepEqual(i, rule))
        if (!restore) group.ignores.push(rule)
      }
    }
    if (deepEqual(initial, config)) return
    for (const group of config.groups) {
      if (!initial.groups.some(g => g.generation === group.generation)) {
        // A reconnected route or rotated account must not inherit old
        // ownership or be a target of an older batch's undo.
        for (const member of group.members) {
          const prior = groupFor(initial, member.routeId)
          const same = !prior || await authorized(ctx, state, prior).then(() => true, () => false)
          if (!same || state.detached.includes(member.identity)) {
            state.routes[member.routeId] = { ...emptyRoute(member.identity), legacyBlocked: true }
          }
          state.detached = state.detached.filter(id => id !== member.identity)
        }
        state.verifiers[group.generation] = (await credentialsFor(ctx, group)).verifier
      }
    }
    for (const generation of Object.keys(state.verifiers)) {
      if (!config.groups.some(g => g.generation === generation)) {
        delete state.verifiers[generation]
        delete state.timers[generation]
      }
    }
    checkVersion(ctx, edit.args)
    state.authority = digest(config)
    try {
      // Publish the migrated flag only after both idempotent imports are
      // durable. A rejected settings revision must leave existing grants intact.
      if (importedPrices) {
        await writePriceFile(ctx, importedPrices)
        await saveState(ctx, state)
        for (const group of config.groups) {
          if (group.members.some(m => bindings[m.routeId])) await authorized(ctx, state, group)
        }
        checkVersion(ctx, edit.args)
      }
      await ctx.get('settings')!.mutate(ns, [{ op: 'set', path: ['sync'], value: config }], revision)
    } catch (error) {
      if (rollback) {
        await saveState(ctx, rollback.state)
        await writePriceFile(ctx, rollback.prices)
      }
      if (/changed since it was read/.test(String(error))) stale()
      throw error
    }
    if (!importedPrices) await saveState(ctx, state)
  })
  return groupsList(ctx)
}

export async function previewKeys(ctx: HostContext, { groupId }: Args<'credentials.preview'>) {
  const { config, revision, llmRevision } = settingsView(ctx)
  const group = config.groups.find(g => g.groupId === groupId)
  if (!group) invalid()
  const profiles = effectiveConfig(ctx).providers ?? {}
  const refs = new Set<string>()
  const data = await readState(ctx)
  await authorized(ctx, data, group)
  for (const member of group.members) {
    if (member.identity !== routeIdentity(ctx, member.routeId)) stale()
    const ref = profiles[member.routeId]?.apiKeyEnv
    if (ref && !readOnly(ctx, member.routeId, readBindings(ctx)[member.routeId]) && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(ref)) refs.add(ref)
  }
  // A built-in route can share a writable member's key without a profile entry.
  const all = routeIds(ctx)
  return {
    revision, llmRevision,
    references: [...refs].map(ref => ({
      ref, routes: all.filter(route => (profiles[route]?.apiKeyEnv || deriveKeyRef(route)) === ref).sort(),
    })),
  }
}

export function replaceKeys(ctx: HostContext, args: Args<'credentials.replace'>) {
  return exclusive(ctx, async () => {
    const preview = await previewKeys(ctx, args)
    if (!Array.isArray(args.references) || !args.references.length ||
        new Set(args.references.map(r => r.ref)).size !== args.references.length ||
        args.references.some(r => !preview.references.some(p => deepEqual(p, r)))) invalid()
    checkVersion(ctx, args)
    const results: UpdateMethods['credentials.replace']['result'] = args.references.map(({ ref }) => ({ ref, status: 'unattempted' }))
    if (args.confirm !== true) return results
    const value = typeof args.value === 'string' ? args.value.trim() : ''
    if (!value) invalid()
    const credentials = ctx.get('credentials')
    if (!credentials) return results
    for (const result of results) {
      try { checkVersion(ctx, args) } catch { break }
      try {
        await credentials.set(result.ref, value)
        result.status = (await credentials.resolve(result.ref))?.value === value ? 'success' : 'failed'
      } catch { result.status = 'failed' }
    }
    return results
  })
}
