import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { replaceFile } from '../src/host/replace-file.ts'

vi.mock('node:fs/promises', async importOriginal => {
  const fs = await importOriginal<typeof import('node:fs/promises')>()
  return { ...fs, rename: vi.fn(fs.rename) }
})

const renameFile = vi.mocked(rename)
const dirs: string[] = []
async function fixture() {
  const dir = await mkdtemp(join(tmpdir(), 'dmh-replace-'))
  dirs.push(dir)
  const path = join(dir, 'state.json')
  const temp = path + '.tmp'
  await writeFile(path, 'old')
  await writeFile(temp, 'new')
  return { path, temp }
}
afterEach(async () => {
  renameFile.mockReset()
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true, maxRetries: 3 })
})

describe('atomic replacement under contention', () => {
  it.each(['EPERM', 'EACCES', 'EBUSY'])('retries the same Windows rename on %s', async code => {
    const { path, temp } = await fixture()
    renameFile.mockRejectedValueOnce({ code })
    await replaceFile(temp, path, 'win32')
    expect(renameFile.mock.calls).toEqual([[temp, path], [temp, path]])
    expect(await readFile(path, 'utf8')).toBe('new')
  })

  it.each([
    ['win32', 'EPERM', 5],
    ['linux', 'EPERM', 1],
    ['win32', 'ENOENT', 1],
    ['darwin', 'EBUSY', 1],
  ] as const)('leaves the previous file readable on %s / %s', async (platform, code, attempts) => {
    const { path, temp } = await fixture()
    const error = Object.assign(new Error('rename failed'), { code })
    renameFile.mockRejectedValue(error)
    await expect(replaceFile(temp, path, platform)).rejects.toBe(error)
    expect(renameFile).toHaveBeenCalledTimes(attempts)
    expect(await readFile(path, 'utf8')).toBe('old')
  })
})
