/**
 * Client-side local price table: one shared in-memory snapshot that every
 * estimate reads. Loading and refreshing are Host RPC calls (no network);
 * editing an override refreshes it so all visible estimates re-price at once.
 */
import { React } from './runtime.ts'
import type { HelperApi } from './api.ts'
import type { PricesResult, RpcFailure } from '../shared/rpc.ts'

export interface PriceTableState {
  status: 'idle' | 'loading' | 'ready' | 'error'
  table?: PricesResult
  error?: RpcFailure
}

let current: PriceTableState = { status: 'idle' }
const listeners = new Set<() => void>()
let inflight: Promise<void> | undefined
let generation = 0

export function resetPrices(api?: HelperApi) {
  generation++
  inflight = undefined
  publish({ status: 'idle' })
  if (api && listeners.size) void loadPrices(api)
}

function publish(next: PriceTableState): void {
  current = next
  for (const listener of listeners) listener()
}

export function priceTableSnapshot(): PriceTableState {
  return current
}

export function subscribePriceTable(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/**
 * Fetch the table once; `force` re-reads after an override write or a binding
 * change. Ordinary callers share the latest read. A post-write refresh must
 * supersede an older read, even when it has not finished yet.
 */
export async function loadPrices(api: HelperApi, force = false): Promise<void> {
  if (!force && inflight !== undefined) return inflight
  if (!force && (current.status === 'ready' || current.status === 'loading')) return
  const ticket = ++generation
  publish({ ...current, status: 'loading' })
  const work = inflight = (async () => {
    const result = await api.call('prices.list', {})
    if (ticket !== generation) return
    if (result.ok) publish({ status: 'ready', table: result.value })
    else publish({ status: 'error', error: result.error })
  })()
  try {
    await work
  } finally {
    if (inflight === work) inflight = undefined
  }
}

/** Write one override (`null` clears it) and refresh every estimate. */
export async function savePriceOverride(
  api: HelperApi,
  route: string,
  model: string,
  price: { input: number; output: number; cacheRead?: number; cacheWrite?: number } | null,
): Promise<{ ok: true } | { ok: false; error: RpcFailure }> {
  const result = await api.call('prices.setOverride', { route, model, price })
  if (!result.ok) return { ok: false, error: result.error }
  await loadPrices(api, true)
  return { ok: true }
}

/** Subscribe a component to the shared table and ensure it is loaded. */
export function usePriceTable(api: HelperApi): PriceTableState {
  const [snapshot, setSnapshot] = React.useState<PriceTableState>(current)
  React.useEffect(() => {
    setSnapshot(current)
    const unsubscribe = subscribePriceTable(() => setSnapshot(current))
    void loadPrices(api)
    return unsubscribe
  }, [api])
  return snapshot
}
