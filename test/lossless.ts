import { expect } from 'vitest'

// Check the actual tool value before serialization can silently drop keys.
// No runtime or test dependency on an installed DSH.
export function expectLossless(value: unknown) {
  const visit = (v: unknown, path: string) => {
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return
    if (typeof v === 'number' && Number.isFinite(v) && !Object.is(v, -0)) return
    if (typeof v !== 'object') throw new Error('not lossless JSON at ' + path)
    if (Array.isArray(v)) {
      expect(Reflect.ownKeys(v)).toHaveLength(v.length + 1)
      for (let i = 0; i < v.length; i++) visit(v[i], path + '[' + i + ']')
    } else {
      expect(Object.prototype.toString.call(v)).toBe('[object Object]')
      expect(Reflect.ownKeys(v)).toEqual(Object.keys(v))
      for (const [key, item] of Object.entries(v)) visit(item, path + '.' + key)
    }
  }
  visit(value, '$')
  expect(JSON.parse(JSON.stringify(value))).toStrictEqual(value)
}
