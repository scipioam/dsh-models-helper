import type { ModelRef } from './updates.ts'

export interface Preferences {
  version: 1
  enhanced: boolean
  favorites: ModelRef[]
  recent: ModelRef[]
  hidden: ModelRef[]
  lastGroup?: string
}

export type PreferenceChange =
  | { kind: 'enhanced'; enabled: boolean }
  | { kind: 'group'; groupId: string }
  | { kind: 'favorite' | 'recent' | 'hide'; ref: ModelRef; enabled: boolean }

export function emptyPreferences(): Preferences {
  return { version: 1, enhanced: false, favorites: [], recent: [], hidden: [] }
}

export function modelKey(ref: ModelRef): string {
  return JSON.stringify([ref.routeId, ref.modelId])
}
