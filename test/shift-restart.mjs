import { initFolder } from '../server/project.js'
// Optional committed Relay snapshot. Never run agents against the input checkout.
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { realpathSync, mkdtempSync, rmSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'
const home = mkdtempSync(join(realpathSync(tmpdir()), 'td-shift-restart-'))
const repo = join(home, 'board')
const port = String(34500 + Math.floor(Math.random() * 10000))
const git = (...args) => execFileSync('git', args, { cwd: home, encoding: 'utf8' }).trim()
let runner
async function boot() {
  runner = spawn(process.execPath, [process.env.TD_TEST_SERVER || 'server/index.js'], {
    env: {
      HOME: home,
      PATH: process.env.PATH,
      FOUNDRY_PROJECT: repo,
      FOUNDRY_HOME: join(repo, '.tinydept/.local'),
      PORT: port,
      FOUNDRY_UPDATE_CHECK: '0',
      FOUNDRY_CODEX: resolve('test/fake-codex'),
      FOUNDRY_CLAUDE: resolve('test/fake-claude'),
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await once(runner.stdout, 'data', { signal: AbortSignal.timeout(15000) })
}
async function stop() {
  if (runner && runner.exitCode === null && !runner.signalCode) {
    const done = once(runner, 'exit')
    runner.kill()
    await done
  }
}
async function api(path, data) {
  const res = await fetch('http://127.0.0.1:' + port + '/api/' + path, {
    method: data ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'X-Foundry': '1' },
    body: JSON.stringify(data),
  })
  assert.equal(res.status, 200, await res.clone().text())
  return res.json()
}
try {
  if (process.env.TD_RELAY_FIXTURE) {
    git(
      'clone',
      '-q',
      '--no-local',
      '--no-tags',
      '--single-branch',
      resolve(process.env.TD_RELAY_FIXTURE),
      repo,
    )
    git('-C', repo, 'remote', 'remove', 'origin')
  } else {
    git('init', '-q', '-b', 'main', repo)
    git(
      '-C',
      repo,
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.invalid',
      'commit',
      '-qm',
      'Test',
      '--allow-empty',
    )
  }
  const head = git('-C', repo, 'rev-parse', 'HEAD')
  initFolder(repo)
  await boot()
  const { id } = await api('project/setup', {
    name: 'Review',
    cli: 'codex',
    template: 'loop',
    spec: false,
    review: true,
    delivery: 'patch',
    tools: false,
  })
  await api(id + '/rules', {
    kind: 'approval',
    text: 'Confirm keyboard scope',
    source: 'manual',
    stage: 'Triage',
    version: 0,
    archived: false,
  })
  const afterSetup = git('-C', repo, 'status', '--porcelain', '--untracked-files=no')
  assert.ok(
    !afterSetup || afterSetup.split('\n').every((line) => / \.(?:factory|tinydept)\//.test(line)),
    afterSetup,
  )
  const shift = (action, rest = {}) => api(id + '/shifts', { action, ...rest })
  const plan = await shift('plan', {
    plan: {
      goal: 'Review arrow key navigation',
      mode: 'coordinate',
      cli: 'rules',
      zone: 'UTC',
      deadline: Date.now() + 600000,
      slots: 2,
    },
    tasks: ['Keep focus on Next', 'Keep focus on Previous', 'Update payment details'],
  })
  assert.equal((await api(id)).runs.length, 0)
  assert.equal(plan.assessment.items.filter((i) => i.protected).length, 1)
  await shift('start', { id: plan.id })
  await shift('pause', { id: plan.id })
  await stop()
  await boot()
  const paused = await api(id)
  assert.equal(paused.shifts[0].status, 'paused')
  assert.ok(paused.runs.every((r) => r.shiftHold || r.status === 'Waiting'))
  await shift('resume', { id: plan.id })
  let result
  for (let n = 0; n < 150; n++) {
    result = await api(id)
    if (result.shifts[0].status === 'ended') break
    await delay(200)
  }
  assert.equal(result.shifts[0].status, 'ended')
  const paths = new Set()
  for (const row of result.runs) {
    const r = await api(id + '/runs/' + row.id)
    assert.equal(r.rules[0].source, 'manual')
    assert.ok(r.config.agents[r.step].gate)
    assert.equal(r.config.agents[r.step].stage, 'Triage')
    if (row.number === 3) {
      assert.ok(r.shiftHold)
      assert.equal(r.status, 'Queued')
      assert.equal(r.history.length, 0)
    } else {
      assert.equal(r.status, 'Waiting')
      assert.equal(r.base, head)
      assert.equal(git('-C', r.worktree, 'rev-parse', 'HEAD'), head)
      paths.add(r.worktree)
    }
  }
  assert.equal(paths.size, 2)
  assert.equal(git('-C', repo, 'status', '--porcelain', '--untracked-files=no'), afterSetup)
  assert.equal(git('-C', repo, 'rev-parse', 'HEAD'), head)
  console.log(
    'Verified',
    head.slice(0, 9),
    '· restart, two worktrees stopped at manual Triage and protected task never started',
  )
} finally {
  await stop()
  rmSync(home, { recursive: true, force: true })
}
