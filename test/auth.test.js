import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { issueKey, protect } from '../server/auth.js'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
test('per-user session cookies, role restrictions, invalid keys and logout', async () => {
  const home = mkdtempSync(join(tmpdir(), 'foundry-auth-'))
  const users = ['admin', 'operator', 'viewer'].map((role) => issueKey(role, role))
  const file = join(home, 'accounts.json')
  writeFileSync(file, JSON.stringify(users.map((u) => u.record)))
  const app = express()
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const port = server.address().port
  process.env.FOUNDRY_ACCOUNTS = file
  try {
    protect(app, port)
    app.use((req, res) => res.json(req.actor))
    async function request(path, method = 'GET', headers = {}) {
      return fetch('http://127.0.0.1:' + port + '/api/' + path, {
        method,
        headers: { 'x-foundry': '1', ...headers },
      })
    }
    assert.equal((await request('factories')).status, 401)
    assert.equal((await request('login', 'POST', { authorization: 'Bearer bad' })).status, 401)
    for (const { token, record } of users) {
      const res = await request('login', 'POST', { authorization: 'Bearer ' + token })
      assert.equal(res.status, 200)
      assert.match(res.headers.get('set-cookie'), /HttpOnly/)
      const headers = { cookie: res.headers.get('set-cookie').split(';')[0] }
      assert.equal((await (await request('factories', 'GET', headers)).json()).role, record.role)
      assert.equal(
        (await request('demo/config', 'PUT', headers)).status,
        record.role === 'admin' ? 200 : 403,
      )
      assert.equal(
        (await request('demo/runs', 'POST', headers)).status,
        record.role === 'viewer' ? 403 : 200,
      )
      await request('logout', 'POST', headers)
      assert.equal((await request('factories', 'GET', headers)).status, 401)
    }
  } finally {
    server.close()
    delete process.env.FOUNDRY_ACCOUNTS
    rmSync(home, { recursive: true, force: true })
  }
})
