import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as wait } from 'node:timers/promises'
import { createHmac } from 'node:crypto'
import { eventFor } from '../server/hooks.js'

const work = mkdtempSync(join(tmpdir(), 'foundry-test-'))
const repo = join(work, 'source')
const bare = join(work, 'remote.git')
const port = String(20000 + Math.floor(Math.random() * 20000))
const base = 'http://127.0.0.1:' + port + '/api/'
let server, fid
const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim()
async function start() {
  server = spawn(process.execPath, ['server/index.js'], {
    env: {
      ...process.env,
      PORT: port,
      PATH: join(work, 'bin') + ':' + process.env.PATH,
      GIT_CONFIG_GLOBAL: join(work, 'gitconfig'),
      GIT_ALLOW_PROTOCOL: 'file',
      FOUNDRY_HOME: join(work, 'state'),
      FOUNDRY_CODEX: resolve('test/fake-codex'),
      FOUNDRY_CLAUDE: resolve('test/fake-claude'),
      ANTHROPIC_API_KEY: 'fixture',
      OPENAI_API_KEY: 'fixture',
      CODEX_API_KEY: 'fixture',
      ANTHROPIC_AUTH_TOKEN: 'fixture',
      CLAUDE_CODE_OAUTH_TOKEN: 'fixture',
      FOUNDRY_HOOK_TEST: 'secret',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await once(server.stdout, 'data', { signal: AbortSignal.timeout(5000) })
}
async function stop() {
  if (server.exitCode === null && !server.signalCode) {
    server.kill()
    await once(server, 'exit')
  }
}
async function api(p, b, method = b ? 'POST' : 'GET', status = 200, headers = {}) {
  const res = await fetch(base + p, {
    method,
    headers: { 'X-Foundry': '1', 'Content-Type': 'application/json', ...headers },
    body: b && JSON.stringify(b),
  })
  const text = await res.text()
  assert.equal(res.status, status, text.slice(0, 400))
  return res.headers.get('Content-Type')?.includes('json') ? JSON.parse(text) : text
}
async function until(path, status) {
  for (let i = 0; i < 120; i++) {
    const r = await api(path)
    if (r.status === status) return r
    if (r.status === 'Failed') assert.fail(r.error)
    await wait(100)
  }
  assert.fail('Timed out waiting for ' + status)
}
before(async () => {
  execFileSync('git', ['init', '-q', '-b', 'main', repo])
  function commit() {
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qam', 'initial')
  }
  writeFileSync(join(repo, 'file.txt'), 'original')
  writeFileSync(join(repo, '.env'), 'TEST_VALUE=fixture')
  git('add', '.')
  git('add', '-f', '.env')
  commit()
  execFileSync('git', ['init', '--bare', '-q', bare])
  mkdirSync(join(work, 'bin'))
  writeFileSync(join(work, 'bin', 'gh'), readFileSync(resolve('test/fake-github.cjs')), { mode: 0o700 })
  const conf = join(work, 'gitconfig')
  for (const [k, v] of [
    ['url.file://' + bare + '.insteadOf', 'https://github.com/example/project.git'],
    ['user.name', 'Test'],
    ['user.email', 'test@example.invalid'],
  ])
    git('config', '--file', conf, k, v)
  git('remote', 'add', 'origin', 'https://github.com/example/project.git')
  await start()
  fid = (await api('factories', { template: 'standard', name: 'Test', repo })).id
})
after(async () => {
  await stop()
  rmSync(work, { recursive: true, force: true })
})
test('rejects cross-origin requests, stale settings, invalid pipeline and missing repositories', async () => {
  await api('factories', null, 'GET', 403, { Origin: 'https://example.org' })
  await api('factories', { repo: '/not/a/repo', name: 'Invalid' }, 'POST', 400)
  const f = await api(fid)
  f.config.inputPrice = 1
  await api(fid + '/config', f, 'PUT')
  await api(fid + '/config', f, 'PUT', 400)
  f.config.agents.pop()
  await api(fid + '/config', f, 'PUT', 400)
})
test('Git pipeline gates, persisted approvals, revisions, patch isolation, scoring, replay pinned to original commit', async () => {
  const path = fid + '/runs/'
  const body = { prompt: 'write result', requestId: crypto.randomUUID() }
  const { id } = await api(fid + '/runs', body)
  assert.equal((await api(fid + '/runs', body)).id, id)
  const url = path + id
  let r = await until(url, 'Waiting')
  assert.equal(r.step, 1)
  assert.equal(r.base, git('rev-parse', 'HEAD'))
  await stop()
  await start()
  assert.equal((await api(url)).status, 'Waiting')
  await api(url, { action: 'approve' })
  await api(url, { action: 'approve' }, 'POST', 400)
  r = await until(url, 'Waiting')
  assert.equal(r.step, 3)
  await api(url, { action: 'approve', expected: 1 }, 'POST', 400)
  assert.match(await api(url + '/patch'), /\+Success/)
  await api(url, { action: 'retry', feedback: 'fix output' })
  await until(url, 'Waiting')
  assert.match(await api(url + '/patch'), /\+Updated/)
  await api(url, { action: 'approve' })
  r = await until(url, 'Completed')
  assert.equal(r.scores[0].score, 91)
  assert.ok(r.cost > 0 && r.tokens > 0)
  await api(url, { action: 'publish' })
  assert.equal((await api(url)).pr, 'https://github.com/example/project/pull/1')
  assert.equal(git('--git-dir=' + bare, 'show', 'tinydept/' + id + ':result.txt'), 'Updated')
  await api(url, { action: 'publish' }, 'POST', 400)
  assert.ok(!existsSync(join(repo, 'result.txt')))
  assert.equal(git('status', '--porcelain'), '')
  writeFileSync(join(repo, 'file.txt'), 'changed')
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qam', 'change')
  const replay = await api(fid + '/runs', { benchmark: { runId: id, model: 'test-model' } })
  const result = await until(path + replay.id, 'Completed')
  assert.equal(result.base, r.base)
  assert.notEqual(git('rev-parse', 'HEAD'), result.base)
  assert.equal(result.config.agents[2].model, 'test-model')
  await api(path + replay.id, { action: 'publish' }, 'POST', 400)
})
test('handles failures, cancellation and restart recovery', async () => {
  const path = fid + '/runs/'
  const { id } = await api(fid + '/runs', { prompt: 'fail once' })
  await until(path + id, 'Failed')
  await api(path + id, { action: 'retry', feedback: 'retry now' })
  await until(path + id, 'Waiting')
  await api(path + id, { action: 'cancel' })
  await until(path + id, 'Cancelled')
  const run = await api(fid + '/runs', { prompt: 'long task' })
  await until(path + run.id, 'Running')
  await api(path + run.id, { action: 'cancel' })
  await until(path + run.id, 'Cancelled')
})
test('GitHub intake rejects tampering, deduplicates signed deliveries and requires manual approval', async () => {
  const automation = await api(fid + '/automations', {
    name: 'Issues',
    kind: 'GitHub',
    secretRef: 'FOUNDRY_HOOK_TEST',
    scope: 'org/main',
    prompt: '',
    hours: 1,
    enabled: true,
  })
  const payload = { repository: { full_name: 'org/main' }, action: 'opened', issue: { title: 'Build' } }
  const send = (b, status = 200) =>
    api('hooks/' + automation.id, b, 'POST', status, {
      'x-github-event': 'issues',
      'x-hub-signature-256':
        'sha256=' + createHmac('sha256', 'secret').update(JSON.stringify(payload)).digest('hex'),
    })
  await send({ ...payload, action: 'closed' }, 403)
  const { id } = await send(payload)
  assert.equal((await send(payload)).id, id)
  const path = fid + '/runs/' + id
  const r = await api(path)
  assert.ok(r.intake && r.status === 'Waiting' && !r.base)
  await api(path, { action: 'approve' })
  assert.equal((await until(path, 'Waiting')).step, 1)
  await api(path, { action: 'cancel' })
})
test('signed GitHub delivery only admits matching opened or newly labeled open issues once', async () => {
  const automation = await api(fid + '/automations', {
    name: 'Selected issues',
    kind: 'GitHub',
    secretRef: 'FOUNDRY_HOOK_TEST',
    scope: 'org/main',
    githubLabels: ['factory', 'Help Wanted'],
    prompt: '',
    hours: 1,
    enabled: true,
  })
  const send = (action, labels, status, name, state = 'open') => {
    const b = {
      repository: { full_name: 'org/main' },
      action,
      label: { name },
      issue: { number: 73, title: 'Filter issues', state, labels: labels.map((name) => ({ name })) },
    }
    return api('hooks/' + automation.id, b, 'POST', status, {
      'x-github-event': 'issues',
      'x-hub-signature-256':
        'sha256=' + createHmac('sha256', 'secret').update(JSON.stringify(b)).digest('hex'),
    })
  }
  await send('opened', ['factory-test'], 204)
  await send('labeled', ['factory', 'other'], 204, 'other')
  await send('labeled', ['factory'], 204, 'factory', 'closed')
  await send('unlabeled', ['factory'], 204, 'help wanted')
  const { id } = await send('labeled', ['help wanted'], 200, 'help wanted')
  assert.equal((await send('opened', ['FACTORY'], 200)).id, id)
  const path = fid + '/runs/' + id
  assert.equal((await api(path)).status, 'Waiting')
  await api(path, { action: 'cancel' })
})
test('Slack and Linear verify payloads, timestamps and scopes', () => {
  process.env.FOUNDRY_HOOK_TEST = 'secret'
  for (const kind of ['Slack', 'Linear']) {
    const a = { kind, scope: 'scope', secretRef: 'FOUNDRY_HOOK_TEST' }
    const slack = kind === 'Slack'
    const body = slack
      ? { event: { type: 'app_mention', channel: 'scope', text: 'Do it' } }
      : {
          type: 'Issue',
          action: 'create',
          data: { teamId: 'scope', title: 'Do it' },
          webhookTimestamp: Date.now(),
        }
    const rawBody = Buffer.from(JSON.stringify(body))
    const t = Math.floor(Date.now() / 1000)
    const signature = createHmac('sha256', 'secret')
      .update(slack ? 'v0:' + t + ':' : '')
      .update(rawBody)
      .digest('hex')
    const headers = slack
      ? { 'x-slack-signature': 'v0=' + signature, 'x-slack-request-timestamp': String(t) }
      : { 'linear-signature': signature }
    const req = { headers, body, rawBody }
    assert.equal(eventFor(a, req).prompt.trim(), 'Do it')
    assert.deepEqual(eventFor({ ...a, scope: 'other' }, req), {})
    if (slack) headers['x-slack-request-timestamp'] = '1'
    else body.webhookTimestamp = 1
    assert.equal(eventFor(a, req), null)
  }
})
test('interrupted active work fails closed on restart and idle polls are small', async () => {
  const { id } = await api(fid + '/runs', { prompt: 'long task' })
  await until(fid + '/runs/' + id, 'Running')
  await stop()
  await start()
  const r = await api(fid + '/runs/' + id)
  assert.equal(r.status, 'Failed')
  assert.match(r.error, /interrupted/)
  const f = await api(fid)
  assert.deepEqual(await api(fid + '?revision=' + f.revision), { unchanged: true })
})
test('CLI selection, mixed pipeline, scoped environment, error reporting and provider-specific usage', async () => {
  const runners = await api('runners')
  assert.equal(runners.codex.account, 'ChatGPT')
  assert.equal(runners.claude.account, 'Claude Max')
  assert.doesNotMatch(JSON.stringify(runners), /private@example/)
  const { id } = await api('factories', { template: 'standard', name: 'Mixed', repo, cli: 'claude' })
  const f = await api(id)
  assert.ok([...f.config.agents, ...f.config.scorers].every((a) => a.cli === 'claude'))
  for (const a of f.config.agents) a.gate = false
  f.config.agents[1].cli = 'codex'
  f.config.agents[1].model = 'codex-model'
  f.config.agents[2].model = 'sonnet'
  await api(id + '/config', f, 'PUT')
  const path = id + '/runs'
  const r = await api(path, { prompt: 'Mixed workflow' })
  const done = await until(path + '/' + r.id, 'Completed')
  assert.deepEqual(
    done.history.map((h) => h.cli),
    ['claude', 'codex', 'claude', 'claude', 'claude'],
  )
  assert.equal(done.history[2].tokens, 535)
  assert.equal(done.history[2].cost, 0.0123)
  assert.equal(done.history[1].cost, null)
  assert.ok(done.costPartial)
  assert.equal(done.usage.length, 5 + done.scores.length)
  assert.equal(done.usage.at(-1).kind, 'Scorer')
  assert.equal(done.usage.find((c) => c.cli === 'codex').source, 'unpriced')
  assert.equal(
    done.cost,
    done.usage.reduce((n, c) => n + (c.cost || 0), 0),
  )
  const summary = (await api(id)).runs[0]
  assert.equal(summary.usage, undefined)
  assert.equal(summary.costPartial, true)
  assert.equal(done.history[2].model, 'claude-fixture')
  assert.equal(done.scores[0].score, 94)
  assert.equal(done.scores[0].account, 'Claude Max')
  assert.match(await api(path + '/' + r.id + '/patch'), /\+Claude edited/)
  const overridden = await api(path, { prompt: 'Override', cli: 'codex' })
  const final = await until(path + '/' + overridden.id, 'Completed')
  assert.ok(final.history.every((h) => h.cli === 'codex'))
  assert.equal(final.config.agents[1].model, 'codex-model')
  assert.equal(final.config.agents[2].model, '')
  assert.equal((await api(id)).config.agents[2].model, 'sonnet')
  const failed = await api(path, { prompt: 'fail claude' })
  assert.match((await until(path + '/' + failed.id, 'Failed')).error, /Rate limit/)
  await api(path, { prompt: 'Bad cli', cli: 'other' }, 'POST', 400)
})

test('atomic batches, project skills, MCP, credential proof and activity', async () => {
  const { id } = await api('factories', { template: 'standard', name: 'Web', repo, cli: 'claude' })
  const f = await api(id)
  for (const a of f.config.agents) {
    a.gate = false
    a.enabled = ['Implement', 'Ship'].includes(a.stage)
  }
  f.config.team = 'Accessibility'
  f.config.tools = [
    { name: 'checkout', stages: ['Implement'] },
    { name: 'changes', stages: ['Ship'] },
    { name: 'whitespace', stages: ['Ship'] },
  ]
  f.config.skills = [{ name: 'UI rules', instructions: 'Apply UI rules.', stages: ['Implement'] }]
  await api(id + '/config', f, 'PUT')
  const path = id + '/runs'
  const data = { tasks: ['one', 'two'], requestId: crypto.randomUUID() }
  await api(path, { ...data, tasks: ['one', ' '] }, 'POST', 400)
  assert.equal((await api(id)).runs.length, 0)
  const result = await api(path, data)
  assert.deepEqual(await api(path, data), result)
  for (const rid of result.ids) {
    const r = await until(path + '/' + rid, 'Completed')
    const log = await api(id + '/activity?run=' + rid)
    assert.ok(log.every((e) => e.id === rid && e.team === 'Accessibility'))
    assert.equal(log.filter((e) => e.kind === 'auth' && e.apiKeySource === 'none').length, 3)
    assert.equal(log.filter((e) => e.kind === 'skill').length, 1)
    assert.ok(
      log
        .filter((e) => ['skill', 'mcp'].includes(e.kind))
        .every((e) => e.agent === r.config.agents[e.step].name),
    )
    assert.equal(log.filter((e) => e.kind === 'mcp').length, 3)
    assert.ok(log.some((e) => e.kind === 'mcp' && e.text.includes('result.txt')))
    assert.equal(r.config.team, 'Accessibility')
    assert.equal(existsSync(join(work, 'state', 'jobs', rid, 'repo', '.env')), false)
    assert.ok(!(await api(path + '/' + rid + '/patch')).includes('.env'))
  }
  // Reproduce two same-millisecond runs persisted in ascending number order.
  await stop()
  const db = new DatabaseSync(join(work, 'state', 'foundry.sqlite'))
  try {
    const update = db.prepare("UPDATE runs SET data=json_set(data, '$.created', ?) WHERE factory=?")
    update.run(Date.now(), id)
    db.prepare('INSERT OR REPLACE INTO runs SELECT * FROM runs WHERE id=?').run(result.ids[1])
  } finally {
    db.close()
    await start()
  }
  assert.deepEqual(
    (await api(id)).runs.map((r) => r.number),
    [2, 1],
  )
  const bad = await api(path, { prompt: 'unexpected key' })
  const r = await until(path + '/' + bad.id, 'Failed')
  assert.match(r.error, /API key source/)
  assert.equal(r.hasPatch, false)
})

test('parallel editors overlap, join before approval, preserve attribution and retry as a group', async () => {
  const { id } = await api('factories', { template: 'standard', name: 'Concurrent', repo })
  const f = await api(id)
  const writer = f.config.agents[2],
    read = f.config.agents[0]
  f.config.agents = [
    { ...writer, stage: 'Draft' },
    { ...writer, stage: 'Polish', parallel: true, gate: true },
    { ...read, stage: 'Check' },
  ]
  f.config.scorers = []
  f.config.inputPrice = 1
  await api(id + '/config', f, 'PUT')
  const launch = async (prompt) => id + '/runs/' + (await api(id + '/runs', { prompt })).id
  const path = await launch('parallel writers')
  const r = await until(path, 'Waiting')
  assert.deepEqual(
    r.history.map((h) => h.step),
    [0, 1],
  )
  assert.equal(r.tokens, 1300)
  assert.equal(r.usage.length, 2)
  assert.deepEqual(r.usage.map((c) => c.step).sort(), [0, 1])
  assert.ok(r.history.every((h) => h.tokens === 650 && h.cost === 0.0005))
  assert.equal(r.cost, 0.001)
  const [one, two] = r.history.map((h) => JSON.parse(h.text))
  assert.ok(Math.max(one.start, two.start) < Math.min(one.end, two.end))
  assert.notEqual(one.path, two.path)
  assert.ok(!existsSync(one.path) && !existsSync(two.path))
  const patch = await api(path + '/patch')
  assert.match(patch, /Draft.txt/)
  assert.match(patch, /Polish.txt/)
  assert.deepEqual((await api(id)).runs[0].stages, ['Draft', 'Polish'])
  await api(path, { action: 'retry', feedback: 'fix output' })
  const again = await until(path, 'Waiting')
  assert.deepEqual(
    again.history.filter((h) => !h.user).map((h) => h.step),
    [0, 1, 0, 1],
  )
  await api(path, { action: 'approve' })
  const done = await until(path, 'Completed')
  assert.equal(done.history.at(-1).step, 2)
  const conflict = await launch('parallel conflict')
  const failed = await until(conflict, 'Failed')
  assert.match(failed.error, /Cannot combine/)
  assert.equal(failed.hasPatch, false)
  assert.equal(existsSync(join(work, 'state', 'jobs', failed.id, 'repo', 'collision.txt')), false)
  const cancel = await launch('long task')
  await until(cancel, 'Running')
  await api(cancel, { action: 'cancel' })
  const stopped = await until(cancel, 'Cancelled')
  assert.equal(stopped.hasPatch, false)
  assert.equal(stopped.history.length, 0)
})

test('default loop pauses twice, records groups, preserves evidence and keeps workspace templates independent', async () => {
  const { id } = await api('factories', { name: 'Default web loop', repo })
  const f = await api(id)
  assert.deepEqual(
    f.config.agents.map((a) => a.stage),
    ['Triage', 'Spec', 'Implement', 'Verify', 'Accessibility', 'Ship'],
  )
  assert.equal(f.config.agents[4].parallel, true)
  const run = await api(id + '/runs', { prompt: 'write result' })
  const path = id + '/runs/' + run.id
  let r = await until(path, 'Waiting')
  assert.equal(r.step, 1)
  await api(path, { action: 'outcome', result: 'Local verification', feedback: 'too soon' }, 'POST', 400)
  await api(path, { action: 'approve', expected: r.updated })
  r = await until(path, 'Waiting')
  assert.equal(r.step, 3)
  assert.deepEqual((await api(id)).runs[0].agentNames, ['Lens', 'Echo'])
  assert.deepEqual(
    r.history.filter((h) => !h.user).map((h) => h.step),
    [0, 1, 2, 3, 4],
  )
  await api(path, { action: 'approve', expected: r.updated })
  r = await until(path, 'Completed')
  assert.deepEqual(
    r.actions.map((a) => a.group),
    ['Spec', 'Verify + Accessibility'],
  )
  assert.equal(r.history.at(-1).step, 5)
  await api(path, {
    action: 'outcome',
    expected: r.updated,
    result: 'Local verification',
    feedback: 'Checked the patch',
  })
  const activity = await api(id + '/activity')
  assert.equal(activity.find((e) => e.kind === 'outcome').note, 'Checked the patch')
  assert.deepEqual(
    activity.filter((e) => e.kind === 'action').map((e) => e.stage),
    ['Verify', 'Spec'],
  )
  const team = await api('workspaces', { name: 'Separate team' })
  const { starters } = await api('factories')
  assert.deepEqual(starters[0].groups[3], ['Verify', 'Accessibility'])
  assert.equal(starters[0].gates, 2)
  await api(id + '/loops', { name: 'Factory loop', version: 0 }, 'POST', 400)
  const save = await api(id + '/loops', { name: 'Support', version: 0 })
  await api(id + '/loops', { name: 'Support', version: 0 }, 'POST', 400)
  await api('workspaces/' + team.id + '/default-loop', { template: save.id }, 'PUT', 400)
  await api(
    'factories',
    { name: 'Wrong team', repo, workspace: team.id, template: save.id },
    'POST',
    400,
  )
  await api('workspaces/default/default-loop', { template: save.id }, 'PUT')
  await api('workspaces/default/loops/' + save.id, null, 'DELETE', 400)
  f.config.agents[0].name = 'New owner'
  await api(id + '/config', f, 'PUT')
  await stop()
  await start()
  const fresh = await api('factories')
  assert.equal(fresh.workspaces.find((w) => w.id === team.id).loops.length, 0)
  assert.equal(fresh.workspaces.find((w) => w.id === 'default').defaultLoop, save.id)
  const clone = await api('factories', { repo, name: 'New support project' })
  assert.deepEqual((await api(clone.id)).config, (await api(path)).config)
  await api('workspaces/default/default-loop', { template: 'loop' }, 'PUT')
  await api('workspaces/default/loops/' + save.id, null, 'DELETE')
  assert.equal((await api(clone.id)).config.agents[0].name, 'Scout')
})

test('Ship opens a draft after owner opt-in, binds approval to the revision, and separates deployment from merge', async () => {
  const { id } = await api('factories', { name: 'Delivery', repo })
  const run = await api(id + '/runs', { prompt: 'write result' })
  const path = id + '/runs/' + run.id
  let r = await until(path, 'Waiting')
  await api(path, { action: 'approve', expected: r.updated, shipDraft: true }, 'POST', 400)
  await api(path, { action: 'approve', expected: r.updated })
  r = await until(path, 'Waiting')
  await api(
    path,
    { action: 'approve', expected: r.updated, shipDraft: true, evidenceId: 'stale' },
    'POST',
    400,
  )
  await api(path, {
    action: 'approve',
    expected: r.updated,
    shipDraft: true,
    description: 'Reviewed at the gate',
    evidenceId: null,
  })
  r = await until(path, 'Completed')
  for (let i = 0; i < 80 && r.shipping; i++) {
    await wait(100)
    r = await api(path)
  }
  assert.equal(r.pull?.draft, true, r.shipError)
  assert.ok(r.publishCommit && r.pull.matches)
  assert.equal(r.pull.head, r.publishCommit)
  const step = async (action, extra = {}, status = 200) => {
    await api(
      path,
      {
        action,
        expected: r.updated,
        head: r.pull.head,
        base: r.pull.base,
        merge: r.pull.merge,
        ...extra,
      },
      'POST',
      status,
    )
    r = await api(path)
  }
  await step('merge-pr', {}, 400)
  await step('confirm-release', { evidence: 'too early' }, 400)
  const outcome = { result: 'Improved after release', feedback: 'accepted' }
  await step('outcome', outcome, 400)
  await step('approve-pr', { head: 'fake' }, 400)
  await step('approve-pr')
  assert.equal(r.approval.head, r.publishCommit)
  assert.equal(r.pull.draft, false)
  assert.equal(r.pull.state, 'OPEN')
  const file = join(work, 'pull.json')
  const change = (patch) =>
    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file)), ...patch }))
  change({ headRefOid: 'd'.repeat(40) })
  await step('merge-pr', {}, 400)
  assert.equal(r.approval, undefined)
  assert.equal(r.pull.matches, false)
  change({ headRefOid: r.publishCommit })
  await step('sync-pr')
  await step('approve-pr')
  change({ statusCheckRollup: [{ name: 'Build', status: 'IN_PROGRESS' }] })
  await step('merge-pr', {}, 400)
  change({ statusCheckRollup: [{ name: 'Build', conclusion: 'FAILURE' }] })
  await step('merge-pr', {}, 400)
  change({ statusCheckRollup: [{ name: 'Build', conclusion: 'SUCCESS' }] })
  await step('merge-pr')
  assert.equal(r.pull.state, 'MERGED')
  assert.equal(r.release, undefined)
  await step('outcome', outcome, 400)
  writeFileSync(join(work, 'deployed'), 'yes')
  await step('sync-pr')
  assert.equal(r.release.commit, r.pull.merge)
  await step('outcome', outcome)
  assert.equal(r.activity.at(-1).release, r.pull.merge)
  assert.equal(r.activity.at(-1).note, 'accepted')
})

test('read-only discussion preserves decisions, rejects stale posts, and survives restarts', async () => {
  const { id } = await api('factories', { name: 'Follow-ups', template: 'standard', repo, cli: 'codex' })
  const base = id + '/runs'
  const url = base + '/' + (await api(base, { prompt: 'inbox fixture' })).id
  const original = await until(url, 'Waiting')
  const first = {
    action: 'ask',
    step: original.step,
    expected: original.updated,
    turn: 0,
    question: 'Compare options',
  }
  async function done() {
    for (let i = 0; i < 100; i++) {
      const r = await api(url)
      if (!r.asking) return r
      await wait(100)
    }
    assert.fail('follow-up did not finish')
  }
  for (const override of [{ step: 0 }, { question: ' ' }, { expected: 1 }, { turn: 1 }])
    await api(url, { ...first, ...override }, 'POST', 400)
  await api(url, first)
  await api(url, first, 'POST', 400)
  const r = await done()
  assert.match(r.discussion[0].reply, /Safer change/)
  assert.equal(r.tokens, original.tokens + 70)
  assert.equal(r.usage.at(-1).kind, 'Discussion')
  assert.equal(r.usage.at(-1).tokens, 70)
  assert.equal(r.updated, original.updated)
  assert.deepEqual(r.questions, original.questions)
  assert.deepEqual(r.history, original.history)
  assert.equal((await api(id)).runs[0].discussion, undefined)
  await stop()
  await start()
  await api(url, first, 'POST', 400)
  await api(url, { ...first, turn: 1, question: 'What about that?' })
  assert.match((await done()).discussion[1].reply, /earlier question/)
  await api(url, { ...first, turn: 2, question: 'fail please' })
  assert.ok((await done()).discussion[2].error)
  await api(url, { ...first, turn: 3, question: 'simulate interruption' })
  await api(url, { action: 'answer', answers: ['a', 'b'], expected: r.updated }, 'POST', 400)
  await api(url, { ...first, action: 'stop-asking', turn: 4 })
  const paused = await done()
  assert.equal(paused.status, 'Waiting')
  assert.deepEqual(paused.questions, original.questions)
  await api(url, { action: 'answer', answers: ['a', 'b'], expected: r.updated })
  const gate = await until(url, 'Waiting')
  assert.equal(gate.questions.length, 0)
  await api(url, { ...first, expected: gate.updated, turn: 4, question: 'Can I review this?' })
  const review = await done()
  assert.equal(review.status, 'Waiting')
  assert.ok(review.discussion[4].reply)
  assert.ok(!review.history.some((h) => h.approvedGroup))
  await api(url, { action: 'cancel' })
  await api(url, { ...first, expected: (await api(url)).updated, turn: 5 }, 'POST', 400)
})
test('questions survive restart, hold the queue and resume without approving', async () => {
  const { id } = await api('factories', { name: 'Inbox', template: 'standard', repo, cli: 'codex' })
  const f = await api(id)
  f.config.maxConcurrentRuns = 1
  f.config.holdForReview = true
  await api(id + '/config', f, 'PUT')
  const base = id + '/runs'
  const { ids } = await api(base, {
    tasks: ['inbox fixture', 'next task'],
    requestId: crypto.randomUUID(),
  })
  const [first, second] = ids.map((v) => base + '/' + v)
  const asked = await until(first, 'Waiting')
  assert.equal(asked.questions.length, 2)
  assert.equal(asked.questions[0].step, 1)
  await stop()
  await start()
  await wait(1200)
  assert.equal((await api(second)).status, 'Queued')
  assert.equal(
    (await api(id)).runs.find((r) => r.id === ids[0]).questions[0].agent,
    asked.config.agents[1].name,
  )
  for (const action of ['approve', 'retry'])
    await api(first, { action, expected: asked.updated }, 'POST', 400)
  for (const answers of [[], ['A'], ['A', ' ']])
    await api(first, { action: 'answer', answers, expected: asked.updated }, 'POST', 400)
  const response = { action: 'answer', answers: ['Copy only', 'Keep heading'], expected: asked.updated }
  await api(first, { ...response, expected: 0 }, 'POST', 400)
  await api(first, response)
  await api(first, response, 'POST', 400)
  const revised = await until(first, 'Waiting')
  assert.equal(revised.step, 1)
  assert.deepEqual(revised.questions, [])
  assert.equal(revised.history.filter((h) => h.approvedGroup).length, 0)
  assert.equal(revised.history.find((h) => h.decisions).decisions[1].answer, 'Keep heading')
  assert.equal((await api(second)).status, 'Queued')
  const events = await api(id + '/activity?run=' + ids[0])
  assert.equal(events.filter((e) => e.kind === 'question').length, 2)
  assert.equal(events.filter((e) => e.kind === 'answer').length, 1)
  await api(first, { action: 'cancel' })
  await until(second, 'Waiting')
  await api(second, { action: 'cancel' })
})
test('per-factory concurrency and release of slots during review are configurable', async () => {
  const { id } = await api('factories', { name: 'Queue', template: 'standard', repo, cli: 'codex' })
  const f = await api(id)
  f.config.maxConcurrentRuns = 1
  await api(id + '/config', f, 'PUT')
  const base = id + '/runs'
  const { ids } = await api(base, {
    tasks: ['first gate', 'long task', 'long task B'],
    requestId: crypto.randomUUID(),
  })
  const [first, second, third] = ids.map((v) => base + '/' + v)
  await until(first, 'Waiting')
  await until(second, 'Running')
  assert.equal((await api(third)).status, 'Queued')
  const latest = await api(id)
  latest.config.maxConcurrentRuns = 2
  await api(id + '/config', latest, 'PUT')
  await until(third, 'Running')
  assert.equal((await api(second)).status, 'Running')
  for (const path of [first, second, third]) await api(path, { action: 'cancel' })
})

test('default queue keeps two runs working while questions and approvals wait', async () => {
  const { id } = await api('factories', { name: 'Concurrent inbox', repo, cli: 'codex' })
  const f = await api(id)
  assert.equal(f.config.maxConcurrentRuns, 2)
  assert.equal(f.config.holdForReview, false)
  const base = id + '/runs'
  const { ids } = await api(base, {
    tasks: ['inbox fixture', 'first approval', 'long task A', 'long task B', 'last task'],
    requestId: crypto.randomUUID(),
  })
  const paths = ids.map((rid) => base + '/' + rid)
  try {
    const [question, approval, one, two, next] = paths
    assert.equal((await until(question, 'Waiting')).questions.length, 2)
    assert.equal((await until(approval, 'Waiting')).questions.length, 0)
    await until(one, 'Running')
    await until(two, 'Running')
    await wait(1100)
    assert.deepEqual(
      (await api(id)).runs.sort((a, b) => a.number - b.number).map((r) => r.status),
      ['Waiting', 'Waiting', 'Running', 'Running', 'Queued'],
    )
    await api(one, { action: 'cancel' })
    await until(next, 'Waiting')
    assert.equal((await api(two)).status, 'Running')
    assert.equal((await api(question)).questions.length, 2)
  } finally {
    for (const path of paths)
      if (['Waiting', 'Queued', 'Running'].includes((await api(path)).status))
        await api(path, { action: 'cancel' })
  }
})

test('human and triage blockers persist, prevent cycles and never skip an approval', async () => {
  const { id } = await api('factories', { name: 'Prerequisites', repo, cli: 'codex' })
  const base = id + '/runs'
  const launch = async (prompt, blockers) => base + '/' + (await api(base, { prompt, blockers })).id
  const first = await launch('service contract')
  const triage = await launch('requires service')
  const last = await launch('needs two runs', [
    { run: 1, reason: 'Needs first' },
    { run: 2, reason: 'Needs second' },
  ])
  const other = await launch('independent task')
  const gate = await until(first, 'Waiting')
  const paused = await until(triage, 'Blocked')
  assert.equal(paused.blockers[0].source, 'triage')
  assert.equal(paused.blockers[0].reason, 'Needs the approved contract')
  assert.equal((await api(last)).base, undefined)
  await until(other, 'Waiting')
  await api(
    first,
    { action: 'block', expected: gate.updated, blockers: [{ run: 3, reason: 'would cycle' }] },
    'POST',
    400,
  )
  await api(
    first,
    { action: 'block', expected: gate.updated, blockers: [{ run: 1, reason: 'self' }] },
    'POST',
    400,
  )
  await api(
    first,
    { action: 'block', expected: gate.updated, blockers: [{ run: 9999, reason: 'unknown' }] },
    'POST',
    400,
  )
  await api(first, {
    action: 'block',
    expected: gate.updated,
    blockers: [{ run: 4, reason: 'Need a product decision' }],
  })
  await api(first, { action: 'approve' }, 'POST', 400)
  await stop()
  await start()
  const held = await api(first)
  assert.equal(held.status, 'Blocked')
  await api(other, { action: 'cancel' })
  await wait(1200)
  assert.equal((await api(first)).status, 'Blocked')
  await api(first, { action: 'unblock', expected: gate.updated, run: 4 }, 'POST', 400)
  await api(first, { action: 'unblock', expected: held.updated, run: 4 })
  assert.equal((await api(first)).status, 'Waiting')
  await api(first, { action: 'approve' })
  await until(first, 'Waiting')
  await api(first, { action: 'approve' })
  await until(first, 'Completed')
  for (let i = 0; i < 35 && (await api(last)).blockers.length === 2; i++) await wait(100)
  assert.deepEqual(
    (await api(last)).blockers.map((b) => b.run),
    [2],
  )
  assert.equal((await api(triage)).status, 'Blocked')
  git(
    '-c',
    'user.name=Test',
    '-c',
    'user.email=test@example.invalid',
    'commit',
    '--allow-empty',
    '-qm',
    'contract merged',
  )
  await api(triage, { action: 'unblock', expected: paused.updated, run: 1 })
  const resumed = await until(triage, 'Waiting')
  assert.equal(resumed.base, git('rev-parse', 'HEAD'))
  assert.notEqual(paused.base, resumed.base)
  assert.equal(resumed.step, 1)
  await api(triage, { action: 'approve' })
  await until(triage, 'Waiting')
  await api(triage, { action: 'approve' })
  await until(triage, 'Completed')
  const released = await until(last, 'Waiting')
  assert.equal(released.blockers.length, 0)
  assert.ok(
    released.activity.some((a) => a.kind === 'dependency' && a.text.includes('All blockers cleared')),
  )
  await api(last, { action: 'cancel' })
})

test('parallel review follow-up selects the pinned Claude agent and preserves the staged patch', async () => {
  const { id } = await api('factories', {
    name: 'Parallel discussion',
    repo,
    template: 'loop',
    cli: 'codex',
  })
  const f = await api(id)
  f.config.agents[4].cli = 'claude'
  await api(id + '/config', f, 'PUT')
  const { id: rid } = await api(id + '/runs', { prompt: 'Check the page' })
  const path = id + '/runs/' + rid
  const spec = await until(path, 'Waiting')
  await api(path, { action: 'approve', expected: spec.updated })
  const gate = await until(path, 'Waiting')
  const diff = await api(path + '/patch')
  assert.equal(gate.step, 3)
  await api(path, {
    action: 'ask',
    step: 4,
    expected: gate.updated,
    turn: 0,
    question: 'What about keyboard navigation?',
  })
  let result
  for (let i = 0; i < 100; i++) {
    result = await api(path)
    if (!result.asking) break
    await wait(100)
  }
  assert.equal(result.discussion[0].cli, 'claude')
  assert.equal(result.discussion[0].account, 'Claude Max')
  assert.equal(result.discussion[0].step, 4)
  assert.equal(result.activity.findLast((a) => a.kind === 'auth').apiKeySource, 'none')
  assert.equal(result.status, 'Waiting')
  assert.deepEqual(result.history, gate.history)
  assert.equal(await api(path + '/patch'), diff)
  await api(path, { action: 'cancel' })
})

test('Triage waits for explicit scope before Spec, including when configured alongside Spec', async () => {
  const { id } = await api('factories', { name: 'Scope check', repo, cli: 'claude' })
  const f = await api(id)
  f.config.agents[1].parallel = true
  await api(id + '/config', f, 'PUT')
  const launch = async (prompt) => id + '/runs/' + (await api(id + '/runs', { prompt })).id
  const path = await launch('Update the hero landing page.')
  const paused = await until(path, 'Waiting')
  assert.equal(paused.step, 0)
  assert.equal(paused.questions.length, 2)
  assert.equal(paused.history.length, 1)
  assert.equal(paused.hasPatch, false)
  assert.ok(paused.activity.every((e) => e.step === 0))
  const inbox = (await api(id)).runs[0]
  assert.equal(inbox.questions[0].agent, 'Scout')
  assert.deepEqual(inbox.stages, ['Triage'])
  assert.deepEqual(inbox.agentNames, ['Scout'])
  const fresh = await api(id)
  fresh.config.agents[0].name = 'River'
  await api(id + '/config', fresh, 'PUT')
  assert.deepEqual((await api(id)).runs[0].agentNames, ['Scout'])
  await api(path, { action: 'approve', expected: paused.updated }, 'POST', 400)
  await api(path, {
    action: 'answer',
    answers: ['Visual redesign', 'Hero only'],
    expected: paused.updated,
  })
  const spec = await until(path, 'Waiting')
  assert.equal(spec.step, 1)
  assert.deepEqual(spec.questions, [])
  assert.equal(spec.history.at(-2).outcome, 'Visual redesign')
  assert.equal(spec.history.at(-1).text, 'Spec for a visual redesign')
  assert.equal(spec.history.filter((h) => h.approvedGroup).length, 0)
  await api(path, { action: 'cancel' })
  const fallback = await launch('Unconfirmed scope')
  const unknown = await until(fallback, 'Waiting')
  assert.equal(unknown.step, 0)
  assert.deepEqual((await api(id)).runs.find((r) => r.id === unknown.id).agentNames, ['River'])
  assert.match(unknown.questions[0].question, /outcome/)
  assert.equal(
    unknown.activity.filter((a) => a.text.includes('Triage validation · invalid JSON')).length,
    2,
  )
  await api(fallback, { action: 'cancel' })
  const repaired = await launch('Repair handoff')
  const fixed = await until(repaired, 'Waiting')
  assert.equal(fixed.step, 1)
  assert.equal(fixed.history[0].outcome, 'Repair handoff')
  assert.equal(
    fixed.activity.filter((a) => a.text.includes('Triage validation · outcome is not a quote')).length,
    1,
  )
  await api(repaired, { action: 'cancel' })
  const clear = await launch('Change the hero heading to “Answer every call” and keep the layout.')
  const ready = await until(clear, 'Waiting')
  assert.equal(ready.step, 1)
  assert.equal(ready.history[0].outcome, ready.prompt)
  assert.deepEqual(ready.questions, [])
  await api(clear, { action: 'cancel' })
})

test('merged blockers verify the PR and fetch its target without moving local HEAD', async () => {
  const { id } = await api('factories', { name: 'Merge queue', repo, cli: 'codex' })
  const runs = id + '/runs'
  const path = runs + '/' + (await api(runs, { prompt: 'auth dependency' })).id
  const local = git('rev-parse', 'HEAD')
  const child =
    runs +
    '/' +
    (
      await api(runs, {
        prompt: 'voting child',
        blockers: [{ run: 1, until: 'confirmed', reason: 'needs auth' }],
      })
    ).id
  await api(child, { action: 'wait-merge', run: 1, expected: (await api(child)).updated })
  const prior = await api(child)
  const step = prior.config.agents.findIndex((a) => a.stage === 'Verify')
  const check = { path: '/', steps: 'click Sign in\nexact Vote\nreload', mobile: false, video: true }
  const change = { action: 'visual-check', expected: prior.updated, step, check }
  await api(child, { ...change, step: 99 }, 'POST', 400)
  await api(child, { ...change, check: { steps: 'run command' } }, 'POST', 400)
  await api(child, change)
  await api(child, change, 'POST', 400)
  const planned = await api(child)
  assert.equal(planned.status, 'Blocked')
  assert.deepEqual(planned.blockers, prior.blockers)
  assert.deepEqual(planned.config.agents[step].visual, check)
  assert.equal((await api(id)).config.agents[step].visual, undefined)
  assert.equal((await api(path)).config.agents[step].visual, undefined)
  await until(path, 'Waiting')
  await api(path, { action: 'approve' })
  await until(path, 'Waiting')
  await api(path, { action: 'approve' })
  await until(path, 'Completed')
  await api(path, { action: 'publish' })
  const parent = await api(path)
  const merge = parent.publishCommit
  const file = join(work, 'pull.json')
  const pull = JSON.parse(readFileSync(file))
  async function restartWith(data) {
    await stop()
    writeFileSync(file, JSON.stringify({ ...pull, ...data }))
    await start()
  }
  async function blocked(message) {
    for (let i = 0; i < 50; i++) {
      const r = await api(child)
      assert.equal(r.status, 'Blocked')
      if (r.mergeWait?.includes(message)) return
      await wait(100)
    }
    assert.fail((await api(child)).mergeWait)
  }
  await restartWith({})
  await blocked('awaiting merge')
  await restartWith({ state: 'CLOSED' })
  await blocked('closed without merging')
  const merged = { state: 'MERGED', isDraft: false, mergeCommit: { oid: merge } }
  await restartWith({ ...merged, headRefOid: '0'.repeat(40) })
  await blocked('no longer matches')
  git('--git-dir=' + bare, 'update-ref', 'refs/heads/main', local)
  await restartWith(merged)
  await blocked('verified fetch')
  git('--git-dir=' + bare, 'update-ref', 'refs/heads/main', merge)
  await restartWith(merged)
  const launched = await until(child, 'Waiting')
  assert.equal(launched.base, merge)
  assert.deepEqual(launched.config.agents[step].visual, check)
  await api(child, { ...change, expected: launched.updated }, 'POST', 400)
  assert.equal((await api(path)).pull.state, 'MERGED')
  assert.equal(launched.blockers.length, 0)
  assert.ok(launched.history.length)
  assert.equal(git('rev-parse', 'HEAD'), local)
  assert.equal(git('show', merge + ':result.txt'), 'Success')
  assert.ok(!existsSync(join(repo, 'result.txt')))
})

test(
  'isolated stage check, screenshot MCP, gated review, preview controls and failure evidence',
  { skip: !process.env.FOUNDRY_TEST_PREVIEW },
  async () => {
    const { id } = await api('factories', { name: 'Visual QA', repo, cli: 'codex' })
    const f = await api(id)
    const writer = f.config.agents.find((a) => a.write)
    const verify = f.config.agents.find((a) => a.stage === 'Verify')
    const program =
      "const fs=require('fs');require('http').createServer((q,s)=>s.writeHead(200,{'content-type':'text/html'}).end((fs.existsSync('.env')?'leak':fs.readFileSync('result.txt','utf8'))+'<input type=email><input type=password><h2 hidden>Go</h2><button onclick=this.innerText=123>Go</button>')).listen(+process.env.PORT,'127.0.0.1')"
    const command = 'node -e "' + program + '"'
    const visual = {
      path: '/',
      steps:
        'expect Success\nfill input[type=email] = {{testEmail}}\nfill input[type=password] = {{testPassword}}\nclick Go\nexact 123\nreload\nclick-css button\nexact 123',
      video: true,
    }
    f.config.preview = { command, port: 3520 }
    f.config.agents = [
      { ...writer, gate: false },
      { ...verify, gate: true, visual },
    ]
    f.config.tools = []
    f.config.skills = []
    await api(id + '/config', f, 'PUT')
    const path = id + '/runs/' + (await api(id + '/runs', { prompt: 'visual fixture' })).id
    let r
    for (let i = 0; i < 120; i++) {
      r = await api(path)
      if (['Waiting', 'Failed'].includes(r.status)) break
      await wait(1000)
    }
    assert.equal(r.status, 'Waiting', r.error)
    assert.ok(r.activity.some((e) => e.text.includes('Completed · Visual check')))
    assert.equal(r.evidence.length, 1)
    assert.equal(r.evidence[0].tree, r.previewTree)
    assert.ok(r.evidence[0].timings.app >= 0 && r.evidence[0].timings.browser > 0)
    const url = path + '/preview'
    for (const ext of ['png', 'webm']) {
      const res = await fetch(base + url + '/' + r.evidence[0].id + '.' + ext, {
        headers: { 'X-Foundry': '1' },
      })
      assert.equal(res.status, 200)
      assert.ok((await res.arrayBuffer()).byteLength > 100)
    }
    await api(url + '/' + crypto.randomUUID() + '.png', null, 'GET', 404)
    const expected = r.updated
    const live = await api(url, { action: 'start', expected })
    assert.match(live.url, /\.localhost:/)
    assert.equal((await fetch('http://127.0.0.1:' + new URL(live.url).port)).status, 403)
    await api(url, { action: 'stop' })
    await api(url, { action: 'capture', expected, check: { path: '//example.com' } }, 'POST', 400)
    await api(url, { action: 'capture', expected, check: { path: '/', steps: 'expect Missing' } })
    r = await api(path)
    assert.match(r.evidence.at(-1).error, /Step 1 failed/)
    assert.equal(r.evidence.at(-1).failure, 'check')
    assert.equal(r.updated, expected)
    assert.equal(r.status, 'Waiting')
  },
)

test('uploads stay scoped, survive a restart and reach both CLI bridges without entering Git', async () => {
  const { createCanvas } = await import('@napi-rs/canvas')
  const png = createCanvas(50, 50).toBuffer('image/png')
  const project = (await api('factories', { template: 'standard', name: 'Attachment test', repo })).id
  const path = project + '/runs'
  const headers = { 'X-Foundry': '1' }
  const upload = async (task, image = png) => {
    const body = new FormData()
    body.append('task', JSON.stringify(task))
    body.append('file', new Blob(['only within a reference']), 'brief.md')
    body.append('file', new Blob([image]), 'design.png')
    return fetch(base + path, { method: 'POST', headers, body })
  }
  const task = { prompt: 'reference fixture', cli: 'claude', requestId: crypto.randomUUID() }
  assert.equal((await upload(task, 'invalid')).status, 400)
  assert.equal((await api(project)).runs.length, 0)
  const { id } = await (await upload(task)).json()
  assert.ok(id)
  assert.equal((await (await upload(task)).json()).id, id)
  const url = path + '/' + id
  const r = await until(url, 'Waiting')
  assert.equal(r.references.length, 2)
  assert.ok(r.activity.some((e) => e.text.includes('Completed · Reference 2')))
  assert.ok(!JSON.stringify(r).includes('only within a reference'))
  await stop()
  await start()
  const ref = '/references/' + r.references[1].id
  const res = await fetch(base + url + ref, { headers })
  assert.match(res.headers.get('content-disposition'), /attachment/)
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), png)
  const { ids } = await (
    await upload({
      tasks: ['reference fixture a', 'reference fixture b'],
      requestId: crypto.randomUUID(),
    })
  ).json()
  assert.equal(ids.length, 2)
  for (const run of ids) {
    const child = await until(path + '/' + run, 'Waiting')
    assert.ok(child.activity.some((e) => e.text.includes('Completed · Reference 1')))
    await api(path + '/' + run + ref, null, 'GET', 404)
    await api(path + '/' + run, { action: 'cancel' })
  }
  await api(url, { action: 'approve' })
  await until(url, 'Waiting')
  assert.doesNotMatch(await api(url + '/patch'), /brief\.md|design\.png|only within a reference/)
  await api(url, { action: 'cancel' })
})

test('issue approval validates all blockers atomically and preserves pre-checkout video setup', async () => {
  const { id } = await api('factories', { name: 'Intake review', repo, cli: 'codex' })
  const hook = await api(id + '/automations', {
    name: 'Issues',
    kind: 'GitHub',
    secretRef: 'FOUNDRY_HOOK_TEST',
    scope: 'example/project',
    prompt: '',
    hours: 1,
    enabled: true,
  })
  const issue = async (number, body = '') => {
    const payload = {
      repository: { full_name: 'example/project' },
      action: 'opened',
      issue: { number, title: 'Request ' + number, body },
    }
    const created = await api('hooks/' + hook.id, payload, 'POST', 200, {
      'x-github-event': 'issues',
      'x-hub-signature-256':
        'sha256=' + createHmac('sha256', 'secret').update(JSON.stringify(payload)).digest('hex'),
    })
    return id + '/runs/' + created.id
  }
  const parent = await issue(82)
  await api(parent, { action: 'approve' })
  const path = await issue(83, 'Depends on #82')
  const initial = await api(path)
  const change = {
    action: 'visual-check',
    step: 0,
    check: { path: '/', steps: 'expect Start', video: true },
  }
  await api(path, { ...change, expected: initial.updated })
  const expected = (await api(path)).updated
  const blocker = { run: 1, until: 'merged', reason: 'Depends on #82' }
  const approve = { action: 'approve', expected, blockers: [blocker] }
  await api(path, { action: 'approve', expected }, 'POST', 400)
  await api(path, { ...approve, expected: initial.updated }, 'POST', 400)
  await api(path, { ...approve, blockers: [blocker, { ...blocker, run: 2 }] }, 'POST', 400)
  assert.equal((await api(path)).blockers, undefined)
  await api(path, approve)
  const waiting = await api(path)
  assert.equal(waiting.status, 'Blocked')
  assert.ok(waiting.blockedAt && !waiting.base && !waiting.worktree && !waiting.firstStarted)
  assert.equal(waiting.history[0].approvedGroup, 'Intake')
  assert.equal(waiting.blockers[0].until, 'merged')
  await api(path, { ...change, expected: waiting.updated, check: { ...change.check, mobile: true } })
  assert.equal((await api(path)).config.agents[0].visual.mobile, true)
  await api(path, { action: 'cancel' })
  await api(parent, { action: 'cancel' })
})

test('project rules are frozen at intake, stage scoped, audited and additive across restarts', async () => {
  const { id } = await api('factories', { template: 'standard', name: 'Memory', repo, cli: 'codex' })
  const f = await api(id)
  for (const a of f.config.agents) a.gate = false
  const settings = { config: f.config, name: f.name, version: f.version }
  await api(id + '/config', settings, 'PUT')
  const rules = id + '/rules'
  const note = {
    kind: 'memory',
    version: 0,
    text: 'Naming convention fixture',
    source: 'manual',
    stage: 'Spec',
    archived: false,
  }
  const saved = await api(rules, note)
  const gate = { ...note, kind: 'approval', text: 'Check the proposed scope' }
  const savedGate = await api(rules, gate)
  const run = await api(id + '/runs', { prompt: 'scoped memory fixture', skipSpec: true })
  const trace = id + '/runs/' + run.id
  const waiting = await until(trace, 'Waiting')
  assert.equal(waiting.config.agents[waiting.step].stage, 'Spec')
  assert.equal(waiting.rules.length, 2)
  await api(rules, { ...note, ...saved, text: 'A replacement' })
  await api(rules, { ...note, ...saved, text: 'Stale write' }, 'POST', 400)
  await api(rules, { ...gate, ...savedGate, archived: true })
  await stop()
  await start()
  assert.equal((await api(rules + '/' + saved.id)).history[0].text, note.text)
  assert.equal((await api(trace)).rules.find((x) => x.kind === 'memory').text, note.text)
  assert.equal((await api(trace)).status, 'Waiting')
  await api(trace, { action: 'approve', expected: waiting.updated })
  await until(trace, 'Completed')
  const updated = await api(id + '/runs', { prompt: 'Verify later snapshots' })
  const next = await until(id + '/runs/' + updated.id, 'Completed')
  assert.deepEqual(
    next.rules.map((x) => x.text),
    ['A replacement'],
  )
})
