import type { ApplyArgs, DiffResult, ModelFieldName, Price, Protocol, Provenance, SourceRef } from './rpc.ts'

export type CatalogAccess = 'binding' | 'go-public' | 'go-account'
export type Rule = 'auto' | 'confirm' | 'ignore'
export interface Policy {
  mode: 'manual' | 'maintain' | 'subscribe' | 'follow'
  additions?: 'notify' | 'add'
  vendor?: string
  family?: string
  capability?: 'image' | 'reasoning'
  fields?: Partial<Record<ModelFieldName | 'price' | 'shrink' | 'missing', Rule>>
}

export interface ModelRef { routeId: string; modelId: string; canonicalId?: string }
export interface Ignore {
  kind: 'change' | 'model' | 'vendor' | 'family'
  value: string
  routeId: string
}

export interface GroupView {
  groupId: string
  /** Changes when the account grant is renewed. Omitted if the grant no longer validates. */
  scopeId?: string
  name: string
  confirmed: boolean
  go: boolean
  members: {
    routeId: string
    configured: boolean
    source?: SourceRef
    api?: string
    models: (ModelRef & { name?: string })[]
    readOnly?: 'detached' | 'adapter' | 'catalog' | 'configuration' | 'unbound'
  }[]
  policy: Policy
  access: CatalogAccess
  ignores: Ignore[]
  lastSuccess?: string
  nextAttempt?: string
}

export interface GroupsView {
  revision: number
  llmRevision: number
  enabled: boolean
  intervalHours: number
  migrated: boolean
  groups: GroupView[]
  suggestions: string[][]
  legacy: { routeId: string; snapshot: boolean; prices: boolean }[]
}

export interface CatalogModel extends ModelRef {
  name?: string
  vendor?: string
  /** Verified vendor used by subscription and ignore rules, before display mappings. */
  subscriptionVendor?: string
  tools?: boolean
  /** Older saved catalogs lack this evidence until their next check. */
  eligibility?: 'eligible' | 'tools-unknown' | 'tools-unsupported' | 'non-chat' | 'endpoint-unknown' | 'protocol-unverified'
  reasoningEfforts?: string[]
  family?: string
  version?: string
  releaseDate?: string
  api?: Protocol
  input?: string[]
  reasoning?: boolean
  provenance: Partial<Record<ModelFieldName, Provenance>>
  quote?: Price
  quoteStatus: 'quoted' | 'free' | 'unknown' | 'missing'
  unit: 'USD/1M'
  configured: boolean
  /** Computed from the current group's rules, including per-change ignores. */
  ignored?: boolean
  firstSeen?: string
  deleted: boolean
  pending: boolean
}
export interface CatalogIssue {
  modelId: string
  /** An unverified transport is read-only for this ID. Other reasons block the route. */
  reason: 'source-conflict' | 'incomplete' | 'protocol-unverified'
  detail?: 'duplicate-id' | 'invalid-metadata' | 'unknown-api' | 'sdk-mismatch' | 'url-mismatch' |
    'protocol-switch' | 'template-mismatch' | 'missing-endpoint'
}
export interface CatalogInfo {
  sourceScope: string
  provider: string
  endpoint: string
  access: CatalogAccess
  source: SourceRef
  attemptedAt: string
  validatedAt?: string
  fetchedAt?: string
  writtenAt?: string
  online: boolean
  complete: boolean
  reason?: string
  issues?: CatalogIssue[]
}
export interface CatalogView extends CatalogInfo { models: CatalogModel[] }
export interface HistoryEntry {
  batchId: string
  origin: 'ui' | 'tool' | 'background' | 'undo'
  createdAt: string
  writtenAt?: string
  undoOf?: string
  items: (ModelRef & {
    field: ModelFieldName | 'add' | 'remove'
    status: 'pending' | 'applied' | 'failed' | 'conflict' | 'undone'
  })[]
}
export interface BatchResult {
  batchId?: string
  revision: number
  results: { route: string; changed: number; skipped: number; errorCode?: string }[]
}
export interface UndoPreview {
  token: string
  items: (ModelRef & {
    field: HistoryEntry['items'][number]['field']
    reason?: 'changed' | 'locked' | 'later' | 'readOnly' | 'default' | 'last' | 'inactive'
  })[]
}
export interface CredentialsPreview {
  revision: number
  llmRevision: number
  references: { ref: string; routes: string[] }[]
}
type Version = { revision: number; llmRevision: number }
/** M5 screens send both versions. Existing M4 callers may omit both. */
export type ReviewedVersion = Partial<Version>
type Edit = Version & { groupId: string }
export interface UpdateMethods {
  'groups.list': { args: Record<string, never>; result: GroupsView }
  'groups.migrate': { args: Version & { confirm: true }; result: GroupsView }
  'groups.save': { args: Version & { groupId?: string; name: string; routes?: string[]; confirm?: true }; result: GroupsView }
  'groups.map': { args: Edit & ModelRef; result: GroupsView }
  'groups.authorize': { args: Edit & { access: CatalogAccess; confirm: true }; result: GroupsView }
  'groups.policy': { args: Edit & { policy: Policy }; result: GroupsView }
  'groups.ignore': { args: Edit & { rule: Ignore; restore?: boolean }; result: GroupsView }
  'sync.configure': { args: Version & { enabled: boolean; intervalHours?: number }; result: GroupsView }
  'catalog.list': { args: ReviewedVersion & { route: string }; result: CatalogView | null }
  'catalog.public': { args: ReviewedVersion & { groupId: string }; result: (CatalogView & { routeId: string })[] }
  'updates.pending': { args: Record<string, never>; result: DiffResult }
  'updates.confirmPrices': { args: { planId: string }; result: { changed: number } }
  'updates.apply': { args: { plans: ApplyArgs[] }; result: BatchResult }
  'updates.history': { args: Record<string, never>; result: HistoryEntry[] }
  'updates.previewUndo': { args: { batchId: string }; result: UndoPreview }
  'updates.undo': { args: { batchId: string; token?: string }; result: BatchResult }
  'credentials.preview': { args: { groupId: string }; result: CredentialsPreview }
  'credentials.replace': {
    args: Edit & { references: CredentialsPreview['references']; value: string; confirm: boolean }
    result: { ref: string; status: 'success' | 'failed' | 'unattempted' }[]
  }
}
