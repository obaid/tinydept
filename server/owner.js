import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { z } from 'zod'

const derive = promisify(scrypt)
const hex = (bytes) => randomBytes(bytes).toString('hex')
const minute = 60_000
export const passphraseRecord = z.object({
  algorithm: z.literal('scrypt-v1'),
  salt: z.string().regex(/^[a-f0-9]{32}$/),
  hash: z.string().regex(/^[a-f0-9]{64}$/),
})

// Keep costly work off the event loop and bound memory across concurrent logins.
let running = 0
async function keyFor(value, salt) {
  if (running >= 2) throw Error('Busy')
  running++
  try {
    return await derive(value.normalize('NFC'), Buffer.from(salt, 'hex'), 32, {
      N: 65536,
      r: 8,
      p: 2,
      maxmem: 96 * 1024 * 1024,
    })
  } finally {
    running--
  }
}

export async function matchesPassphrase(value, record) {
  const computed = await keyFor(value, record.salt)
  return timingSafeEqual(computed, Buffer.from(record.hash, 'hex'))
}

export async function newPassphrase(value) {
  if (typeof value !== 'string') return
  const normalized = value.normalize('NFC')
  if ([...normalized.trim()].length < 15 || [...normalized].length > 128) return
  const salt = hex(16)
  const hash = (await keyFor(value, salt)).toString('hex')
  return { algorithm: 'scrypt-v1', salt, hash }
}

// Only the private server socket can approve a displayed code. The browser
// must also hold an independent HttpOnly cookie that never goes to the CLI.
export function ownerPairing(firstSetup, now = Date.now) {
  const pending = new Map()
  let openUntil = firstSetup ? Infinity : 0
  let approved
  function clean() {
    for (const [id, item] of pending) if (item.expires <= now()) pending.delete(id)
    if (approved && !pending.has(approved)) approved = undefined
  }
  function close() {
    pending.clear()
    openUntil = 0
    approved = undefined
  }
  function open() {
    close()
    openUntil = now() + 10 * minute
  }
  function status(id) {
    clean()
    const item = pending.get(id)
    if (item) return { ...item, approved: approved === id }
    return { available: !approved && now() < openUntil }
  }
  function request() {
    clean()
    if (approved || now() >= openUntil || pending.size >= 32) return
    const id = hex(32)
    const code = hex(5).toUpperCase()
    if ([...pending.values()].some((p) => p.code === code)) return
    pending.set(id, { code, expires: Math.min(now() + 10 * minute, openUntil) })
    return id
  }
  function approve(code) {
    clean()
    if (approved) return false
    for (const [id, item] of pending) {
      if (item.code !== code) continue
      approved = id
      pending.clear()
      pending.set(id, { expires: now() + 10 * minute })
      return true
    }
    return false
  }
  return { open, close, request, status, approve }
}
