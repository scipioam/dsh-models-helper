import { afterEach, describe, expect, it, vi } from 'vitest'
import type { HelperApi } from '../src/client/api.ts'
import { loadPrices, priceTableSnapshot, resetPrices } from '../src/client/prices.ts'
import { loadStatus, resetStatus, statusSnapshot } from '../src/client/ui.tsx'
import type { RpcResult } from '../src/shared/rpc.ts'

function pending() {
  let resolve!: (result: RpcResult<unknown>) => void
  const promise = new Promise<RpcResult<unknown>>(yes => { resolve = yes })
  return { resolve, promise }
}
const response = (route: string) => ({ ok: true as const, value: { routes: [{ id: route, route }] } })

afterEach(() => { resetPrices(); resetStatus() })

describe.each([
  { method: 'prices.list', load: loadPrices, route: () => priceTableSnapshot().table?.routes[0]?.route },
  { method: 'helper.status', load: loadStatus, route: () => statusSnapshot().status?.routes[0]?.id },
])('$method post-write refresh', ({ method, load, route }) => {
  it('starts a fresh read immediately and discards the old response even if it resolves last', async () => {
    const old = pending(), fresh = pending()
    const call = vi.fn().mockReturnValueOnce(old.promise).mockReturnValueOnce(fresh.promise)
    const api = { call } as HelperApi
    const first = load(api)
    const duplicate = load(api)
    expect(call).toHaveBeenCalledTimes(1)
    const force = load(api, true)
    const follower = load(api)
    expect(call.mock.calls).toEqual([[method, {}], [method, {}]])
    fresh.resolve(response('new'))
    await Promise.all([force, follower])
    expect(route()).toBe('new')
    old.resolve(response('old'))
    await Promise.all([first, duplicate])
    expect(route()).toBe('new')
  })

  it('does not publish an obsolete result or release a newer in-flight read', async () => {
    const old = pending(), fresh = pending()
    const call = vi.fn().mockReturnValueOnce(old.promise).mockReturnValueOnce(fresh.promise)
    const api = { call } as HelperApi
    const first = load(api)
    const force = load(api, true)
    old.resolve(response('old'))
    await first
    expect(route()).toBeUndefined()
    const joined = load(api)
    expect(call).toHaveBeenCalledTimes(2)
    fresh.resolve(response('fresh'))
    await Promise.all([force, joined])
    expect(route()).toBe('fresh')
  })
})
