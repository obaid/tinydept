import test from 'node:test'
import assert from 'node:assert/strict'
import { localListener } from '../server/local-listener.js'

test('simultaneous local projects keep independent loopback sockets during setup', async (t) => {
  const first = await localListener(0)
  t.after(() => first.server.close())
  const others = await Promise.all([localListener(first.port), localListener(first.port)])
  for (const other of others) t.after(() => other.server.close())
  const sockets = [first, ...others]
  assert.equal(new Set(sockets.map((s) => s.port)).size, 3)
  for (const listener of sockets) {
    assert.equal(listener.server.address().address, '127.0.0.1')
    const url = 'http://127.0.0.1:' + listener.port
    assert.equal((await fetch(url)).status, 503)
    listener.serve((_req, res) => res.end(String(listener.port)))
    assert.equal(await (await fetch(url)).text(), String(listener.port))
  }
})
