import { rename } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'

// rc.4 dsh-atomic-write treats all three as transient sharing failures on Windows.
const transient = new Set(['EPERM', 'EACCES', 'EBUSY'])

// On Windows, another reader can deny a replace for a few milliseconds.
// Retry only the same atomic rename. Never replay a mutation or unlink the
// last good file, and report persistent errors to the caller.
export async function replaceFile(temp: string, path: string, platform = process.platform) {
  for (let attempt = 0; ; attempt++) {
    try { await rename(temp, path); return }
    catch (error) {
      const code = (error as NodeJS.ErrnoException)?.code
      if (platform !== 'win32' || attempt >= 4 || !code || !transient.has(code)) throw error
      await delay(15 * (attempt + 1))
    }
  }
}
