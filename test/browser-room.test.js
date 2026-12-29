import test from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { once } from 'node:events'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { WebSocket } from 'ws'
import { protect, issueKey } from '../server/auth.js'
import { installBrowserSockets } from '../server/browser-rfb.js'
import { BrowserRoom, roomAction } from '../server/browser-room.js'
import { previewRoutes } from '../server/preview-routes.js'
import { visible } from '../server/workspaces.js'

test('shared browser requires a live operator login, workspace access, exact origin and one-use ticket', async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'td-room-'))
  const file = join(home, 'accounts.json')
  const creds = [
    issueKey('Op', 'operator'),
    issueKey('Viewer', 'viewer'),
    issueKey('Other', 'operator', 'other'),
  ]
  writeFileSync(file, JSON.stringify(creds.map((c) => c.record)), { mode: 0o600 })
  const original = { ...process.env }
  process.env.FOUNDRY_ACCOUNTS = file
  process.env.TINYDEPT_SERVER_DIR = home
  delete process.env.FOUNDRY_ORIGIN
  const app = express()
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const port = server.address().port
  const base = 'http://127.0.0.1:' + port
  const run = { id: crypto.randomUUID() }
  const room = new BrowserRoom({
    run: run.id,
    name: 'Lens',
    signal: new AbortController().signal,
    log: () => {},
  })
  room.viewport = { width: 390, height: 844 }
  room.phase = 'working'
  t.after(() => {
    room.finish()
    server.close()
    for (const key of ['FOUNDRY_ACCOUNTS', 'TINYDEPT_SERVER_DIR', 'FOUNDRY_ORIGIN']) {
      if (original[key] === undefined) delete process.env[key]
      else process.env[key] = original[key]
    }
    rmSync(home, { recursive: true, force: true })
  })
  const authorize = protect(app, port)
  installBrowserSockets(server, authorize)
  app.use(express.json())
  app.param('fid', (req, res, next) => (visible(req.actor, 'default') ? next() : res.sendStatus(404)))
  app.param('rid', (req, res, next) => {
    req.r = run
    next()
  })
  previewRoutes(app, () => {})
  app.use((err, req, res, next) => res.status(400).json({ error: err.message }))
  const path = '/api/factory/runs/' + run.id + '/preview'
  const post = (cookie, body, route = path, headers = {}) =>
    fetch(base + route, {
      method: 'POST',
      headers: {
        cookie,
        origin: base,
        'X-Foundry': '1',
        'content-type': 'application/json',
        ...headers,
      },
      body: JSON.stringify({ room: room.id, ...body }),
    })
  const login = async (cred) =>
    (await post('', {}, '/api/login', { authorization: 'Bearer ' + cred.token })).headers
      .get('set-cookie')
      .split(';')[0]
  const [op, second, viewer, other] = await Promise.all([...creds.slice(0, 1), ...creds].map(login))
  for (const action of ['open', 'frame', 'close']) {
    const preview = { action, room: undefined, id: crypto.randomUUID() }
    assert.equal((await post('', preview)).status, 401)
    assert.equal((await post(viewer, preview)).status, 403)
    assert.equal((await post(other, preview)).status, 404)
    assert.equal((await post(op, preview, path, { origin: 'https://invalid.example' })).status, 403)
  }
  const connect = { action: 'connect' }
  assert.equal((await post('', connect)).status, 401)
  assert.equal((await post(viewer, connect)).status, 403)
  assert.equal((await post(other, connect)).status, 404)
  assert.equal((await post(op, connect, path, { origin: 'https://invalid.example' })).status, 403)
  assert.throws(() => roomAction({ id: 'different' }, { role: 'admin' }, { room: room.id, ...connect }))
  const { protocol, peer } = await (await post(op, connect)).json()
  const socket = (cookie, origin = base, proto = protocol) =>
    new WebSocket(base.replace('http:', 'ws:') + '/api/browser/watch', proto, {
      headers: { cookie, origin },
      handshakeTimeout: 2000,
    })
  const blocked = async (ws) => {
    await assert.rejects(once(ws, 'open'))
  }
  await Promise.all([
    blocked(socket('')),
    blocked(socket(second)),
    blocked(socket(viewer)),
    blocked(socket(op, 'https://invalid.example')),
    blocked(socket(op, base, 'tinydept.invalid')),
  ])
  const ws = socket(op)
  const [version] = await once(ws, 'message')
  assert.equal(version.toString(), 'RFB 003.008\n')
  await blocked(socket(op))
  ws.send(Buffer.concat([version, Buffer.from([1, 1])]))
  await once(ws, 'message')
  assert.equal((await post(second, { action: 'take', peer })).status, 400)
  assert.equal((await post(op, { action: 'take', peer })).status, 200)
  const gate = room.checkpoint(1, ['fit', 'fit'])
  assert.equal(room.phase, 'human')
  assert.equal((await post(second, { action: 'input', peer, text: 'wrong' })).status, 400)
  assert.equal((await post(op, {}, '/api/logout')).status, 200)
  const closed = once(ws, 'close')
  for (const p of room.peers) p.update()
  await closed
  await gate
  assert.equal(room.controller, null)
  assert.equal(room.peers.size, 0)
  assert.equal(room.phase, 'working')
  assert.equal((await post(op, connect)).status, 401)
})

test('a second peer cannot type, take control, end or return a session held by another tab', async () => {
  const run = { id: crypto.randomUUID() }
  const room = new BrowserRoom({
    run: run.id,
    name: 'Lens',
    guided: true,
    signal: new AbortController().signal,
    log: () => {},
  })
  const actor = { role: 'operator', name: 'Operator' }
  const peer = (id) => ({ id, actor, alive: () => true, socket: { close() {} } })
  const a = peer('a'),
    b = peer('b')
  room.peers.add(a)
  room.peers.add(b)
  const act = (peer, action) => roomAction(run, actor, { peer, action, room: room.id, text: 'test' })
  try {
    room.phase = 'working'
    act('a', 'take')
    const gate = room.checkpoint(1, ['fit', 'fit'])
    for (const action of ['take', 'input', 'return', 'end-session'])
      assert.throws(() => act('b', action))
    let events = 0
    room.perform = async () => {
      events++
    }
    room.input(b, { key: 'B', down: true })
    room.input(a, { key: 'A', down: true })
    await delay(10)
    assert.equal(events, 1)
    room.leave(a)
    await gate
    assert.equal(room.phase, 'working')
    assert.equal(room.assisted, true)
    assert.throws(() => act('a', 'input'))
  } finally {
    room.finish()
  }
})
