import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { readFileSync, rmSync } from 'node:fs'
import { privateFile, savePrivate } from './deployment.js'

// Linux services generally have no desktop keyring session. Keep encrypted
// integration data outside Git and SQLite, scoped to the service OS account.
// This protects partial exports, not a compromised host or full server backup.
export function serverVault(dir, id) {
  const file = join(dir, id + '.enc')
  const master = join(dir, 'credentials.key')
  function key() {
    if (!privateFile(dir, true) || !privateFile(master))
      throw Error('Restore the server credential key.')
    return readFileSync(master)
  }
  return {
    async put(value) {
      const iv = randomBytes(12)
      const cipher = createCipheriv('aes-256-gcm', key(), iv)
      cipher.setAAD(Buffer.from(id))
      const data = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()])
      savePrivate(file, {
        iv: iv.toString('base64'),
        tag: cipher.getAuthTag().toString('base64'),
        data: data.toString('base64'),
      })
    },
    async read() {
      if (!privateFile(file)) return {}
      try {
        const { iv, tag, data } = JSON.parse(readFileSync(file))
        const cipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'))
        cipher.setAAD(Buffer.from(id))
        cipher.setAuthTag(Buffer.from(tag, 'base64'))
        return JSON.parse(Buffer.concat([cipher.update(Buffer.from(data, 'base64')), cipher.final()]))
      } catch {
        throw Error('Restore this server’s credentials and key, or reconnect the integration.')
      }
    },
    async remove() {
      if (privateFile(file)) rmSync(file)
    },
  }
}
