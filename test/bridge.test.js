import test from 'node:test'
import assert from 'node:assert/strict'
import { stageBridge } from '../server/bridge.js'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { config, defaults } from '../server/schema.js'
import { groups, revise, move } from '../server/stages.js'

test('live tool allowlist, revocation, events and stage shutdown', async () => {
  const home = await mkdtemp(join(tmpdir(), 'bridge-'))
  const row = {
    id: 'test',
    type: 'server',
    workspace: 'default',
    approved: true,
    name: 'Test',
    endpoint: { type: 'stdio', command: process.execPath, args: [resolve('test/mcp.mjs')] },
  }
  const db = { resources: new Map([[row.id, row]]) }
  const logs = []
  const ctrl = new AbortController()
  const params = {
    home,
    db,
    workspace: 'default',
    signal: ctrl.signal,
    log: (e) => logs.push(e),
    bindings: [{ serverId: row.id, tool: 'project_context' }],
  }
  const client = new Client({ name: 'test', version: '1' })
  let bridge
  try {
    await assert.rejects(stageBridge({ ...params, workspace: 'other' }), /unavailable/)
    bridge = await stageBridge(params)
    await client.connect(new StreamableHTTPClientTransport(new URL(bridge.url)))
    const { tools } = await client.listTools()
    assert.equal(tools.length, 1)
    assert.ok(tools[0].inputSchema.properties.project)
    const call = (name) => client.callTool({ name, arguments: { project: 'confidential-input' } })
    assert.ok((await call('unassigned')).isError)
    assert.equal((await call(tools[0].name)).content[0].text.trim(), 'Context for confidential-input')
    db.resources.delete(row.id)
    assert.ok((await call(tools[0].name)).isError)
    assert.deepEqual(
      logs.map((e) => e.split(' ')[0]),
      ['Started', 'Completed', 'Started', 'Failed'],
    )
    assert.doesNotMatch(JSON.stringify(logs), /confidential-input/)
    ctrl.abort()
    await assert.rejects(fetch(bridge.url, { method: 'POST' }))
  } finally {
    await client.close()
    bridge?.close()
    await rm(home, { force: true, recursive: true })
  }
})
test('parallel dependencies survive optional and disabled steps, with bounded width', () => {
  const c = defaults('codex', 'standard')
  const r = { config: c, step: -1, skipSpec: true }
  c.agents[2].parallel = true
  c.agents[3].enabled = false
  c.agents[4].parallel = true
  assert.deepEqual(groups(r), [[0], [2], [4]])
  move(r)
  move(r)
  move(r)
  assert.equal(r.step, 4)
  revise(r)
  assert.equal(r.step, 2)
  c.agents[0].parallel = true
  assert.throws(() => config.parse(c))
  c.agents.forEach((a, i) => (a.parallel = i > 0))
  assert.throws(() => config.parse(c))
})
