import { volume } from '../server/isolation.js'
const docker = process.env.FOUNDRY_TEST_DOCKER === '1'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { mkdtempSync, rmSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { connection, defaults, config } from '../server/schema.js'
import { connectMcp } from '../server/connections.js'

test('legacy blueprints and variable stage validation', () => {
  const old = defaults('codex', 'standard')
  for (const a of old.agents) {
    delete a.stage
    delete a.write
    delete a.optional
  }
  assert.deepEqual(config.parse(old), defaults('codex', 'standard'))
  for (const agents of [
    [],
    [defaults('codex', 'standard').agents[1]],
    [defaults('codex', 'standard').agents[0], defaults('codex', 'standard').agents[0]],
  ]) {
    assert.throws(() => config.parse({ ...defaults('codex', 'standard'), agents }))
  }
  assert.throws(() =>
    config.parse({
      ...defaults('codex', 'standard'),
      skills: [{ name: 'unused', instructions: 'test', stages: ['Missing'] }],
    }),
  )
  for (const url of [
    'file:///tmp/server',
    'https://token@example.org',
    'http://example.org',
    'https://example.org/?token=a',
  ]) {
    assert.throws(() => connection.parse({ name: 'Test', endpoint: { type: 'http', url } }))
  }
})
test('streamable HTTP tool discovery and authenticated call', async () => {
  const http = createServer(async (req, res) => {
    if (req.headers.authorization !== 'Bearer test-only' || req.method !== 'POST') {
      res.writeHead(405).end()
      return
    }
    let raw = ''
    for await (const data of req) raw += data
    const msg = JSON.parse(raw)
    if (!('id' in msg)) {
      res.writeHead(202).end()
      return
    }
    const result =
      msg.method === 'initialize'
        ? {
            protocolVersion: msg.params.protocolVersion,
            capabilities: { tools: {} },
            serverInfo: { name: 'local', version: '1' },
          }
        : msg.method === 'tools/list'
          ? { tools: [{ name: 'context', inputSchema: { type: 'object' } }] }
          : { content: [{ type: 'text', text: msg.params.arguments.value + ' test-only' }] }
    res
      .writeHead(200, { 'content-type': 'application/json' })
      .end(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result }))
  })
  http.listen(0, '127.0.0.1')
  await once(http, 'listening')
  process.env.FOUNDRY_MCP_LOCAL = 'test-only'
  try {
    const row = {
      secretRef: 'FOUNDRY_MCP_LOCAL',
      endpoint: { type: 'http', url: 'http://127.0.0.1:' + http.address().port + '/mcp' },
    }
    assert.equal((await connectMcp('', row))[0].name, 'context')
    assert.equal(await connectMcp('', row, { tool: 'context', args: '{"value":"OK"}' }), 'OK [redacted]')
  } finally {
    http.close()
    delete process.env.FOUNDRY_MCP_LOCAL
  }
})
test('scoped access, member revocation, MCP approval, immutable stage history and isolated checkouts', async () => {
  const home = mkdtempSync(join(tmpdir(), 'workspace-'))
  const repo = join(home, 'test')
  const port = String(29000 + Math.floor(Math.random() * 9000))
  const base = 'http://127.0.0.1:' + port + '/api/'
  const key = randomBytes(32).toString('hex')
  let app, teamId
  async function start() {
    app = spawn(process.execPath, ['server/index.js'], {
      env: {
        ...process.env,
        PORT: port,
        FOUNDRY_WORKER_IMAGE: docker ? 'foundry-fixture:1' : 'foundry-absent:test',
        FOUNDRY_HOME: home,
        FOUNDRY_CODEX: resolve('test/fake-codex'),
        FOUNDRY_CLAUDE: resolve('test/fake-claude'),
        FOUNDRY_MCP_TEST: 'fixture-secret',
      },
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    await once(app.stdout, 'data', { signal: AbortSignal.timeout(6000) })
  }
  async function stop() {
    if (app.exitCode === null && !app.signalCode) {
      app.kill()
      await once(app, 'exit')
    }
  }
  function session(cookie = '') {
    return async (path, body, method = body ? 'POST' : 'GET', status = 200) => {
      const result = await fetch(base + path, {
        method,
        headers: { 'X-Foundry': '1', 'Content-Type': 'application/json', cookie },
        body: body && JSON.stringify(body),
      })
      const raw = await result.text()
      assert.equal(result.status, status, path + ' ' + raw.slice(0, 160))
      if (!result.ok) return
      return result.headers.get('content-type')?.includes('json') ? JSON.parse(raw) : raw
    }
  }
  async function login(token) {
    const res = await fetch(base + 'login', {
      method: 'POST',
      headers: { 'X-Foundry': '1', authorization: 'Bearer ' + token },
    })
    assert.equal(res.status, 200)
    return session(res.headers.get('set-cookie').split(';')[0])
  }
  try {
    execFileSync('git', ['init', '-q', '-b', 'main', repo])
    execFileSync('git', [
      '-C',
      repo,
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.invalid',
      'commit',
      '--allow-empty',
      '-qm',
      'test',
    ])
    await start()
    const local = session()
    assert.equal((await local('factories')).list.length, 0)
    await local('releases/update', { version: '99.10.0' }, 'POST', 403)
    await local('secure', { token: key })
    await local('factories', null, 'GET', 401)
    let owner = await login(key)
    await owner('releases/update', { version: '99.10.0' }, 'POST', 403)
    const secret = (await owner('factories', { template: 'standard', repo, name: 'Personal' })).id
    const w = await owner('workspaces', { name: 'Support' })
    teamId = w.id
    assert.equal(w.isolated, true)
    const id = (
      await owner('factories', { template: 'standard', name: 'Support', workspace: w.id, repo })
    ).id
    const path = 'workspaces/' + w.id
    const { token } = await owner(path + '/members', { name: 'Team lead', role: 'admin' })
    const member = await login(token)
    const reviewer = await owner(path + '/members', { name: 'Reviewer', role: 'operator' })
    const viewer = await owner(path + '/members', { name: 'Reader', role: 'viewer' })
    const reviewerId = (await owner(path)).members.find((m) => m.name === 'Reviewer').id
    const readerId = (await owner(path)).members.find((m) => m.name === 'Reader').id
    const operator = await login(reviewer.token)
    const reader = await login(viewer.token)
    assert.equal((await owner('portfolio')).length, 2)
    assert.deepEqual(
      (await operator('portfolio')).map((f) => f.id),
      [id],
    )
    await member(id + '/environments/mola-cloud', null, 'GET', 403)
    const machines = await owner(id)
    machines.config.agents[0].verificationEnvironment = 'mola-cloud'
    await owner(id + '/config', machines, 'PUT', 400)
    machines.authorizeMachines = ['mola-cloud']
    await member(id + '/config', machines, 'PUT', 400)
    await owner(id + '/config', machines, 'PUT')
    const authorized = await owner(id)
    assert.deepEqual(authorized.verificationAccess, ['mola-cloud'])
    assert.equal((await owner(secret)).verificationAccess, undefined)
    delete authorized.config.agents[0].verificationEnvironment
    await owner(id + '/config', authorized, 'PUT')
    assert.deepEqual((await owner(id)).verificationAccess, [])
    await member(id + '/reviewers', null, 'GET', 403)
    await member(id + '/rules', {}, 'POST', 403)
    for (const other of [member, operator, reader]) await other(id + '/knowledge', {}, 'POST', 403)
    await owner(secret + '/reviewer', { reviewer: reviewerId, expected: 0 }, 'POST', 400)
    await owner(id + '/reviewer', { reviewer: readerId, expected: 0 }, 'POST', 400)
    await member(id + '/reviewer', { reviewer: reviewerId, expected: 0 }, 'POST', 403)
    await owner(id + '/reviewer', { reviewer: reviewerId, expected: 0 })
    await owner(id + '/reviewer', { reviewer: 'team', expected: 0 }, 'POST', 400)
    await member(path + '/sign-ins', { provider: 'claude' }, 'POST', 403)
    const attempt = await owner(path + '/sign-ins', { provider: 'codex' })
    await member(path + '/sign-ins/' + attempt.id, null, 'GET', 403)
    await owner('workspaces/default/sign-ins/' + attempt.id, null, 'GET', 404)
    await owner(path + '/sign-ins/' + attempt.id, null, 'DELETE', 204)
    const users = await member('factories')
    assert.deepEqual(
      users.list.map((x) => x.id),
      [id],
    )
    assert.deepEqual(
      users.workspaces.map((x) => x.id),
      [w.id],
    )
    for (const suffix of [
      '',
      '/activity',
      '/runs/unknown',
      '/runs/no/patch',
      '/models/codex',
      '/models/claude',
    ])
      await member(secret + suffix, null, 'GET', 404)
    await member(secret + '/runs', { prompt: 'test' }, 'POST', 404)
    await member('factories', { template: 'standard', name: 'Other', repo }, 'POST', 403)
    await member(
      'factories',
      { template: 'standard', name: 'Other', repo: '/tmp', workspace: w.id },
      'POST',
      403,
    )
    await member('workspaces/default', null, 'GET', 404)
    await member('workspaces', { name: 'Extra' }, 'POST', 403)
    const conn = await member(path + '/servers', {
      name: 'Context',
      secretRef: 'FOUNDRY_MCP_TEST',
      endpoint: { type: 'stdio', command: '/usr/local/bin/node', args: ['/opt/fixture/docker-mcp.mjs'] },
    })
    const route = path + '/servers/' + conn.id
    await member(route + '/tools', {}, 'POST', 400)
    await member(route + '/approve', {}, 'POST', 403)
    await owner(route + '/approve', {})
    if (!docker) {
      assert.equal(users.runners.codex.ready, false)
      await member(route + '/tools', {}, 'POST', 400)
      const trial = await member(id + '/runs', { prompt: 'must never fall back' })
      for (let i = 0; i < 100; i++) {
        const r = await member(id + '/runs/' + trial.id)
        if (r.status === 'Failed') {
          assert.match(r.error, /Docker worker unavailable/)
          assert.equal(r.history.length, 0)
          break
        }
        assert.ok(i < 99)
        await wait(100)
      }
      await owner(path + '/members/' + (await owner(path)).members[0].id, null, 'DELETE')
      await member('factories', null, 'GET', 401)
      return
    }
    assert.equal((await member(route + '/tools', {}))[0].name, 'project_context')
    const f = await member(id)
    const c = f.config
    const read = c.agents[0],
      write = c.agents[2]
    c.agents = [
      { ...write, stage: 'Draft' },
      { ...read, stage: 'Notes', optional: true },
      { ...write, stage: 'Polish' },
      { ...read, stage: 'Verify', gate: true },
      { ...read, stage: 'Audit', parallel: true },
    ]
    c.tools = [{ name: 'changes', mode: 'agent', stages: ['Verify'] }]
    c.skills = [{ name: 'Style check', instructions: 'Respect formatting', stages: ['Draft'] }]
    c.mcp = [
      { serverId: conn.id, tool: 'project_context', args: '{"project":"Kite"}', stages: ['Draft'] },
      { serverId: conn.id, tool: 'project_context', mode: 'agent', stages: ['Verify'] },
    ]
    await owner(secret + '/config', f, 'PUT', 400)
    await member(id + '/config', f, 'PUT')
    const run = await member(id + '/runs', { prompt: 'workspace test', skipSpec: true })
    const url = id + '/runs/' + run.id
    async function until(path, status) {
      for (let i = 0; i < 600; i++) {
        const r = await member(path)
        if (r.status === 'Failed') assert.fail(r.error)
        if (r.status === status) return r
        await wait(100)
      }
      assert.fail('Waiting for ' + status)
    }
    const r = await until(url, 'Waiting')
    assert.deepEqual(
      r.history.map((h) => h.step),
      [0, 2, 3, 4],
    )
    assert.equal(r.scores.length, 1)
    const containers = r.activity.filter((e) => e.kind === 'docker' && e.phase === 'ready')
    assert.equal(containers.length, 5)
    assert.equal(new Set(containers.map((e) => e.docker.containerId)).size, 5)
    assert.equal(r.activity.filter((e) => e.kind === 'docker' && e.phase === 'ended').length, 5)
    assert.ok(containers.every((e) => e.docker.network === 'none' && e.docker.readOnlyRoot))
    assert.equal(
      r.activity.filter((e) => e.mode === 'agent' && e.text.startsWith('Completed')).length,
      3,
    )
    assert.ok(r.activity.some((e) => e.text === 'Completed · Context · project_context'))
    assert.doesNotMatch(JSON.stringify(r), /fixture-secret/)
    assert.match(await member(url + '/patch'), /Success/)
    assert.equal(r.reviewRouting.allowed, false)
    assert.equal((await operator(url)).reviewRouting.allowed, true)
    assert.equal((await operator('portfolio'))[0].decisions, 1)
    assert.equal((await member('portfolio'))[0].decisions, 0)
    assert.equal((await member('portfolio'))[0].team, 1)
    await member(url, { action: 'approve', expected: r.updated }, 'POST', 403)
    await reader(url, { action: 'approve', expected: r.updated }, 'POST', 403)
    await member(url, { action: 'retry', feedback: 'no', expected: r.updated }, 'POST', 403)
    await operator(url, { action: 'retry', feedback: 'fix output', expected: r.updated })
    const again = await until(url, 'Waiting')
    assert.deepEqual(
      again.history.filter((h) => !h.user).map((h) => h.step),
      [0, 2, 3, 4, 2, 3, 4],
    )
    await owner(id + '/reviewer', { run: run.id, reviewer: 'owner', expected: r.updated }, 'POST', 400)
    await owner(id + '/reviewer', { run: run.id, reviewer: 'owner', expected: again.updated })
    await operator(url, { action: 'approve', expected: again.updated }, 'POST', 403)
    const assigned = await owner(url)
    await owner(id + '/reviewer', { run: run.id, reviewer: reviewerId, expected: assigned.updated })
    const final = await operator(url)
    await operator(url, { action: 'approve', expected: again.updated }, 'POST', 400)
    await operator(url, { action: 'approve', expected: final.updated })
    assert.equal((await member(url)).history.at(-1).reviewer, reviewerId)
    await operator(url, { action: 'publish' }, 'POST', 403)
    await owner(path + '/members/' + reviewerId, null, 'DELETE')
    await operator('factories', null, 'GET', 401)
    assert.equal((await member(id)).reviewRouting.fallback, true)
    assert.equal((await member(id)).reviewRouting.allowed, false)
    assert.equal((await owner(id)).reviewRouting.allowed, true)
    assert.equal((await member(url)).status, 'Completed')
    const edited = await member(id)
    edited.config.agents = [{ ...read, stage: 'Assess' }]
    edited.config.mcp = []
    edited.config.tools = []
    edited.config.skills = []
    await member(id + '/config', edited, 'PUT')
    const trial = await member(id + '/runs', { prompt: 'report only' })
    const report = await until(id + '/runs/' + trial.id, 'Completed')
    assert.equal(report.history.length, 1)
    assert.equal(!!report.hasPatch, false)
    assert.equal((await member(id)).runs.find((x) => x.id === run.id).stage, 'Verify')
    await stop()
    const db = new DatabaseSync(join(home, 'foundry.sqlite'))
    db.prepare('INSERT INTO factories VALUES(?,?)').run('old', JSON.stringify({ id: 'old', demo: true }))
    db.close()
    await start()
    owner = await login(key)
    assert.equal((await owner('factories')).list.length, 2)
    const againMember = await login(token)
    assert.equal((await againMember(url)).config.agents[3].stage, 'Verify')
    const memberId = (await owner(path)).members[0].id
    await owner(path + '/members/' + memberId, null, 'DELETE')
    await againMember('factories', null, 'GET', 401)
  } finally {
    await stop()
    if (docker) {
      const prev = process.env.FOUNDRY_HOME
      process.env.FOUNDRY_HOME = home
      for (const id of ['default', teamId])
        for (const cli of ['claude', 'codex'])
          if (id) execFileSync('docker', ['volume', 'rm', '-f', volume(id, cli)], { stdio: 'ignore' })
      if (prev) process.env.FOUNDRY_HOME = prev
      else delete process.env.FOUNDRY_HOME
    }
    rmSync(home, { recursive: true, force: true })
  }
})
