import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { HostContext } from './dsh.ts'
import { dataDir, writeJson } from './store.ts'
import { exclusive, invalid, safeId } from './state.ts'
import { emptyPreferences, modelKey, type Preferences, type PreferenceChange } from '../shared/preferences.ts'
import type { ModelRef } from '../shared/updates.ts'
import { RpcError } from './rpc.ts'

// UI-only changes must not invalidate an update plan by bumping settings.revision.
// Store preferences outside rebuildable catalogs and never persist a session selection.
const path = (ctx: HostContext) => join(dataDir(ctx), 'preferences.json')
function valid(ref: ModelRef) {
  return ref && safeId(ref.routeId) && safeId(ref.modelId)
}

export async function readPreferences(ctx: HostContext): Promise<Preferences> {
  try {
    const p = JSON.parse(await readFile(path(ctx), 'utf8')) as Preferences
    if (p.version !== 1 || typeof p.enhanced !== 'boolean' ||
        (p.lastGroup !== undefined && !safeId(p.lastGroup)) ||
        ![p.favorites, p.recent, p.hidden].every(list => Array.isArray(list) && list.every(valid))) invalid()
    return p
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return emptyPreferences()
    throw new RpcError('models-helper/unavailable', '偏好不可用，请检查数据版本')
  }
}

export function changePreference(ctx: HostContext, change: PreferenceChange) {
  return exclusive(ctx, async () => {
    const p = await readPreferences(ctx)
    if (!change) invalid()
    if (change.kind === 'group') {
      if (!safeId(change.groupId)) invalid()
      p.lastGroup = change.groupId
    } else {
      if (typeof change.enabled !== 'boolean') invalid()
      if (change.kind === 'enhanced') p.enhanced = change.enabled
      else {
        if (!['favorite', 'recent', 'hide'].includes(change.kind) || !valid(change.ref)) invalid()
        const list = change.kind === 'favorite' ? 'favorites' : change.kind === 'hide' ? 'hidden' : 'recent'
        const { routeId, modelId } = change.ref
        p[list] = p[list].filter(row => modelKey(row) !== modelKey(change.ref))
        if (change.enabled) p[list].unshift({ routeId, modelId })
        if (list === 'recent') p.recent = p.recent.slice(0, 20)
      }
    }
    await writeJson(path(ctx), p)
    return p
  })
}
