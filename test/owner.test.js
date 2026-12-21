import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import express from 'express'
import { issueKey, protect } from '../server/auth.js'
import { controlRequest, listenControl, savePrivate } from '../server/deployment.js'
import { ownerPairing } from '../server/owner.js'

test('only the selected browser can finish before expiry, cancellation or restart', () => {
  let now = 0
  const flow = ownerPairing(true, () => now)
  const expired = flow.request()
  const code = flow.status(expired).code
  now += 600001
  assert.equal(flow.approve(code), false)
  const a = flow.request(),
    b = flow.request()
  assert.equal(flow.approve(flow.status(a).code), true)
  assert.equal(flow.status(a).approved, true)
  assert.equal(flow.status(b).approved, undefined)
  assert.equal(flow.request(), undefined)
  now += 600001
  assert.equal(flow.status(a).approved, undefined)
  const c = flow.request()
  assert.ok(flow.approve(flow.status(c).code))
  flow.close()
  assert.equal(flow.status(c).approved, undefined)
  assert.equal(flow.status().available, false)
  flow.open()
  assert.ok(flow.status().available)
  now += 600001
  assert.equal(flow.request(), undefined)
})

test('private SSH approval, owner changes, legacy sign-in and safe session replacement', async (t) => {
  const dir = mkdtempSync('/tmp/td-own-')
  const paths = { dir, socket: join(dir, 'cli.sock'), accounts: join(dir, 'accounts.json') }
  const owner = issueKey('Owner', 'admin')
  const member = issueKey('Team', 'admin', 'default')
  const user = { ...member.record, type: 'member', id: 'test' }
  const resources = new Map([['test', user]])
  const db = { resources, store: (obj) => resources.set(obj.id, obj), all: () => [user] }
  savePrivate(paths.accounts, [owner.record])
  const app = express()
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const port = server.address().port
  const root = 'http://127.0.0.1:' + port
  const config = { FOUNDRY_ACCOUNTS: paths.accounts, TINYDEPT_SERVER_DIR: dir, FOUNDRY_ORIGIN: '' }
  const before = { ...process.env }
  Object.assign(process.env, config)
  let sock
  t.after(() => {
    server.close()
    sock?.close()
    for (const key of Object.keys(config))
      if (before[key] === undefined) delete process.env[key]
      else process.env[key] = before[key]
    rmSync(dir, { recursive: true, force: true })
  })
  protect(app, port, db)
  app.get('/api/check', (req, res) => res.json(req.actor))
  sock = await listenControl(app, paths)
  const ssh = (action, code) => controlRequest(paths.socket, 'owner/authorize', { action, code })
  const api = (path, body, cookie = '', origin = root) =>
    fetch(root + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { origin, cookie, 'x-foundry': '1', 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    })
  const cookie = async (r, name = 'foundry_' + port) => {
    assert.equal(r.status, 200)
    const value = r.headers
      .getSetCookie()
      .find((v) => v.startsWith(name + '=') && !v.startsWith(name + '=;'))
    assert.match(value, /HttpOnly/)
    assert.match(value, /SameSite=Strict/)
    return value.split(';')[0]
  }
  const login = (credential) => api('login', { credential })
  const oldSession = await cookie(await login(owner.token))
  const team = await cookie(await login(member.token))
  assert.equal((await api('owner/request', {})).status, 409)
  await ssh('pair')
  const browser = await api('owner/request', {})
  const a = await cookie(browser, 'foundry_' + port + '_pair')
  const b = await cookie(await api('owner/request', {}), 'foundry_' + port + '_pair')
  const { code } = await browser.json()
  assert.match(code, /^[0-9A-F]{10}$/)
  assert.equal((await api('owner/authorize', { action: 'approve', code }, oldSession)).status, 403)
  const passphrase = ' åé ' + randomBytes(24).toString('hex') + ' '
  const claim = (id, phrase = passphrase) => api('owner/claim', { passphrase: phrase }, id)
  assert.equal((await claim(a)).status, 403)
  await assert.rejects(ssh('approve', 'no'))
  await ssh('approve', code)
  await assert.rejects(ssh('approve', code))
  assert.equal((await api('owner/claim', { passphrase }, a, 'https://other.invalid')).status, 403)
  assert.equal((await claim(b)).status, 403)
  assert.equal((await claim('')).status, 403)
  assert.equal((await claim(a, 'short')).status, 400)
  assert.equal((await claim(a, 'a'.repeat(129))).status, 400)
  assert.equal((await api('check', undefined, oldSession)).status, 200)
  const results = await Promise.all([claim(a), claim(a)])
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409])
  const accepted = results.find((r) => r.ok)
  assert.deepEqual(await accepted.json(), { ok: true })
  const active = await cookie(accepted)
  assert.equal((await claim(a)).status, 403)
  assert.equal((await api('check', undefined, oldSession)).status, 401)
  assert.equal((await login(owner.token)).status, 401)
  assert.equal((await login(passphrase.trim())).status, 401)
  assert.equal((await login(passphrase.normalize('NFD'))).status, 200)
  const record = readFileSync(paths.accounts, 'utf8')
  assert.equal(statSync(paths.accounts).mode & 0o777, 0o600)
  assert.ok(!record.includes(passphrase) && !record.includes(owner.record.digest))
  assert.equal(JSON.parse(record)[0].passphrase.algorithm, 'scrypt-v1')
  const change = (id, current) => api('owner/change', { current, passphrase: passphrase + '!' }, id)
  assert.equal((await change(team, passphrase)).status, 403)
  assert.equal((await change(active, 'wrong')).status, 403)
  assert.equal((await change(active, passphrase)).status, 200)
  assert.equal((await login(passphrase)).status, 401)
  assert.equal((await login(passphrase + '!')).status, 200)
  assert.equal((await api('check', undefined, team)).status, 200)
  assert.equal((await api('check', undefined, active)).status, 401)
  assert.equal((await api('owner/request', {})).status, 409)
})
