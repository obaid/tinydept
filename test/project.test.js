import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import test from 'node:test'
import { strict as assert } from 'node:assert'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import {
  cpSync,
  mkdtempSync,
  realpathSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  symlinkSync,
  rmSync,
  rmdirSync,
} from 'node:fs'
import { parse } from 'yaml'
import { initFolder } from '../server/project.js'

test('only tinydept is packed and the MCP instructions target the current release', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'tinydept-package-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const { version } = JSON.parse(readFileSync('package.json'))
  const archive = 'tinydept-' + version + '.tgz'
  execFileSync(process.execPath, ['scripts/pack.mjs', dir])
  assert.deepEqual(readdirSync(dir), [archive])
  const pkg = JSON.parse(execFileSync('tar', ['-xOf', join(dir, archive), 'package/package.json']))
  assert.equal(pkg.name, 'tinydept')
  assert.equal(pkg.private, undefined)
  assert.equal(pkg.version, version)
  assert.deepEqual(pkg.bin, { tinydept: 'bin/tinydept.js' })
  assert.equal(pkg.exports['./cli'], './' + pkg.bin.tinydept)
  for (const path of ['docs/setup.md', 'docs/reference/README.md', 'src/controls.jsx'])
    assert.ok(readFileSync(path, 'utf8').includes(pkg.name + '@' + pkg.version), path)
})

test('the retired source launcher stays private and pinned to its final release', () => {
  const compat = JSON.parse(readFileSync('compat/package.json'))
  assert.equal(compat.name, 'dev-factory')
  assert.equal(compat.private, true)
  assert.equal(compat.version, '0.3.3')
  assert.equal(compat.dependencies.tinydept, compat.version)
})

test('folder setup protects private state from redirects and tracking', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'df-protect-'))
  t.after(() => rmSync(root, { force: true, recursive: true }))
  symlinkSync(root, join(root, '.factory'))
  assert.throws(() => initFolder(root), /regular/)
  rmSync(join(root, '.factory'))
  execFileSync('git', ['init', '-q'], { cwd: root })
  initFolder(root)
  writeFileSync(join(root, '.tinydept/.local/secret'), 'test')
  execFileSync('git', ['add', '-f', '.tinydept/.local/secret'], { cwd: root })
  assert.throws(() => initFolder(root), /tracking/)
})

test('folder CLI starts once, preserves human files, runs in worktrees and reopens', async (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'df-project-')))
  const root = join(base, 'source')
  mkdirSync(root)
  // Exercise the same hidden parent directory as an npx installation.
  const pkg = join(base, '.npm/_npx/test/node_modules/tinydept')
  mkdirSync(pkg, { recursive: true })
  for (const name of ['bin', 'server', 'package.json'])
    cpSync(resolve(name), join(pkg, name), { recursive: true })
  for (const name of ['src', 'dist', 'node_modules']) symlinkSync(resolve(name), join(pkg, name), 'dir')
  const entry = join(pkg, 'bin/foundry.js')
  const opts = {
    cwd: root,
    env: {
      ...process.env,
      FOUNDRY_UPDATE_CHECK: '0',
      PATH: base + ':' + process.env.PATH,
      FOUNDRY_CODEX: resolve('test/fake-codex'),
      FOUNDRY_CLAUDE: resolve('test/fake-claude'),
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_AUTHOR_NAME: 'Test',
      GIT_AUTHOR_EMAIL: 'test@example.invalid',
      GIT_COMMITTER_NAME: 'Test',
      GIT_COMMITTER_EMAIL: 'test@example.invalid',
    },
    encoding: 'utf8',
  }
  writeFileSync(join(base, 'gh'), '#!/bin/sh\necho fixture-user\n', { mode: 0o700 })
  const opener = join(base, process.platform === 'darwin' ? 'open' : 'xdg-open')
  const capture = opener + '.url'
  writeFileSync(opener, '#!/bin/sh\necho "$1" > "$0.url"\n', { mode: 0o700 })
  const git = (...args) => execFileSync('git', args, opts).trim()
  const cliAt = (cwd, ...args) =>
    execFileSync(process.execPath, [entry, ...args], { ...opts, cwd, timeout: 20000 })
  const cli = (...args) => cliAt(root, ...args)
  const local = join(root, '.tinydept/.local/instance.json')
  let child, url
  const stop = async () => {
    if (child && child.exitCode === null && !child.signalCode) {
      child.kill()
      await once(child, 'exit')
    }
  }
  t.after(async () => {
    await stop()
    if (existsSync(join(root, '.git')))
      for (const line of git('worktree', 'list', '--porcelain').split('\n')) {
        if (!line.startsWith('worktree ')) continue
        const dir = line.slice(9)
        if (dir !== root && dir.includes('/.codex/worktrees/factory-') && dir.endsWith('/source')) {
          git('worktree', 'remove', '--force', dir)
          rmdirSync(resolve(dir, '..'))
        }
      }
    rmSync(base, { recursive: true, force: true })
  })
  const start = async (cwd = root) => {
    child = spawn(process.execPath, [entry, '--no-open'], {
      ...opts,
      cwd,
      stdio: ['ignore', 'ignore', 'inherit'],
    })
    for (let i = 0; i < 160 && child.exitCode == null; i++) {
      if (existsSync(local)) {
        const instance = JSON.parse(readFileSync(local))
        if (instance.pid === child.pid) {
          url = 'http://127.0.0.1:' + instance.port
          return
        }
      }
      await sleep(100)
    }
    assert.fail('Dashboard did not start in the main checkout')
  }
  const api = async (path, body) => {
    const res = await fetch(url + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      body: body && JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', 'X-Foundry': '1' },
    })
    const data = res.headers.get('content-type')?.includes('application/json')
      ? await res.json()
      : await res.text()
    assert.equal(res.status, 200, JSON.stringify(data).slice(0, 150))
    return data
  }
  writeFileSync(join(root, 'human.txt'), 'keep')
  const legacy = join(root, 'node_modules/dev-factory')
  mkdirSync(join(root, 'node_modules'))
  symlinkSync(resolve('.'), legacy, 'dir')
  assert.doesNotMatch(cli('doctor'), /old dev-factory link/)
  rmSync(legacy)
  mkdirSync(join(base, 'old'))
  writeFileSync(
    join(base, 'old/package.json'),
    '{"name":"tinydept","bin":{"tinydept":"bin/tinydept.js"}}',
  )
  symlinkSync(join(base, 'old'), legacy, 'dir')
  const diagnostic = cli('doctor')
  assert.match(diagnostic, /fixture-user/)
  assert.match(diagnostic, /old dev-factory link.*npx tinydept@latest/)
  assert.ok(!existsSync(join(root, 'node_modules/.bin/tinydept')))
  rmSync(legacy)
  rmdirSync(join(root, 'node_modules'))
  assert.ok(!existsSync(join(root, '.factory')))
  assert.ok(!existsSync(join(root, '.tinydept')))
  await start()
  const index = readFileSync(join(pkg, 'dist/index.html'), 'utf8')
  for (const path of ['/', '/overview', '/runs/abc', '/inbox?filter=Approvals', '/docs/setup']) {
    const response = await fetch(url + path)
    assert.equal(response.status, 200, path)
    assert.equal(await response.text(), index, path)
  }
  const unknown = await fetch(url + '/api/missing/route', { headers: { 'X-Foundry': '1' } })
  assert.equal(unknown.status, 404)
  assert.match(unknown.headers.get('content-type'), /application\/json/)
  const running = JSON.parse(readFileSync(join(pkg, 'package.json')))
  assert.equal((await api('project/identity')).version, running.version)
  assert.ok((await api('factories')).release.disabled)
  assert.match(cli('--no-open'), /Already running/)
  // Simulate an upgraded launcher on disk. The running server must retain its boot version.
  writeFileSync(join(pkg, 'package.json'), JSON.stringify({ ...running, version: '99.0.0' }))
  const warning = cli('--no-open')
  assert.ok(warning.includes('Tiny Dept. v' + running.version + ' · Launcher v99.0.0'))
  assert.match(warning, /older instance/)
  assert.equal(JSON.parse(readFileSync(local)).pid, child.pid)
  writeFileSync(join(pkg, 'package.json'), JSON.stringify(running))
  const { id } = await api('project/setup', {
    name: 'Local',
    initialize: true,
    cli: 'codex',
    template: 'standard',
    spec: false,
    review: false,
    delivery: 'patch',
  })
  assert.ok(!existsSync(join(root, '.factory')))
  assert.equal(git('ls-files'), '')
  assert.equal(git('check-ignore', '.tinydept/.local/instance.json'), '.tinydept/.local/instance.json')
  assert.equal(parse(readFileSync(join(root, '.tinydept/factory.yaml'), 'utf8')).name, 'Local')
  git('add', '.tinydept/.gitignore', '.tinydept/factory.yaml')
  git('commit', '-qm', 'Share the blueprint')
  assert.match(cli('run', 'Make a change'), /Queued/)
  let run
  for (let i = 0; i < 160; i++) {
    run = (await api(id)).runs[0]
    if (!['Queued', 'Running'].includes(run.status)) break
    await sleep(150)
  }
  assert.equal(run.status, 'Completed', run.error)
  assert.ok(run.worktree.includes('/.codex/worktrees/factory-'))
  assert.equal(git('worktree', 'list').split('\n').length, 2)
  assert.equal(git('-C', run.worktree, 'diff', '--cached', '--name-only'), 'result.txt')
  assert.equal(readFileSync(join(root, 'human.txt'), 'utf8'), 'keep')
  assert.ok(!existsSync(join(root, 'result.txt')))
  assert.match(cli('worktrees'), /factory-/)
  assert.match(cli('logs', '1'), /Implement/)
  const nested = join(run.worktree, 'nested folder')
  mkdirSync(nested)
  const privateDir = join(run.worktree, '.tinydept/.local')
  assert.ok(cliAt(nested).includes('Already running · ' + url))
  for (let i = 0; i < 40 && !existsSync(capture); i++) await sleep(50)
  assert.equal(new URL(readFileSync(capture, 'utf8').trim()).href, new URL(url).href)
  assert.ok(!existsSync(privateDir))
  // Older launchers may have left an unfinished setup in the worktree.
  mkdirSync(privateDir)
  writeFileSync(join(privateDir, 'instance.json'), '{}')
  writeFileSync(join(privateDir, 'foundry.sqlite'), 'untouched')
  writeFileSync(join(run.worktree, '.tinydept/factory.yaml'), 'stale: worktree copy')
  assert.match(cliAt(nested, 'logs', '1'), /Implement/)
  assert.ok(cliAt(nested, 'doctor').includes('Tiny Dept. · ' + root + '\n'))
  const client = new Client({ name: 'test-client', version: '1' })
  await client.connect(
    new StdioClientTransport({ command: process.execPath, args: [entry, 'mcp'], cwd: nested }),
  )
  try {
    assert.equal(client.getServerVersion().name, 'tinydept')
    const list = await client.listTools()
    assert.ok(list.tools.some((t) => t.name === 'factory_create_run'))
    const request = {
      name: 'factory_create_run',
      arguments: {
        title: 'Test approval',
        task: 'Verify the full queue path.',
        reason: 'Exercise project MCP.',
      },
    }
    const proposed = JSON.parse((await client.callTool(request)).content[0].text)
    assert.equal(proposed.needsApproval, true)
    assert.equal(proposed.number, 2)
    assert.equal(JSON.parse((await client.callTool(request)).content[0].text).duplicate, true)
    assert.equal(
      (
        await client.callTool({
          name: 'factory_create_run',
          arguments: { ...request.arguments, cli: 'claude' },
        })
      ).isError,
      true,
    )
    const second = {
      ...request.arguments,
      title: 'Reject proposal',
      task: 'This follow-up must never run.',
    }
    await client.callTool({ name: 'factory_propose_improvement', arguments: second })
    const declined = (await api(id)).runs[0]
    await api(id + '/runs/' + declined.id, { action: 'cancel', expected: declined.updated })
  } finally {
    await client.close()
  }
  await stop()
  // A blueprint alone must not redirect a standalone worktree's factory.
  const parentLocal = join(root, '.tinydept/.local')
  renameSync(parentLocal, join(base, 'saved-local'))
  try {
    assert.ok(cliAt(nested, 'doctor').includes('Tiny Dept. · ' + run.worktree + '\n'))
  } finally {
    renameSync(join(base, 'saved-local'), parentLocal)
  }
  // Simulate an upgrade with a completed run, a pending MCP proposal and a
  // cancelled proposal. Launch from the linked checkout, not the main one.
  const old = join(root, '.factory')
  const current = join(root, '.tinydept')
  const yaml = readFileSync(join(current, 'factory.yaml'))
  renameSync(current, old)
  assert.match(cliAt(nested, 'doctor'), /\.factory \(moves to \.tinydept/)
  assert.ok(!existsSync(current))
  await start(nested)
  assert.equal(realpathSync(old), current)
  assert.deepEqual(readFileSync(join(current, 'factory.yaml')), yaml)
  assert.equal(git('check-ignore', '.tinydept/.local/foundry.sqlite'), '.tinydept/.local/foundry.sqlite')
  assert.match(cli('logs', '1'), /Implement/)
  assert.match(await api(id + '/runs/' + run.id + '/patch'), /result.txt/)
  assert.equal((await api('project/identity')).root, root)
  assert.equal((await api('factories')).project.configured, true)
  assert.equal((await api('factories')).list[0].id, id)
  assert.match(cli('status'), /#1 Completed/)
  assert.match(cliAt(nested, 'status'), /#1 Completed/)
  assert.equal(readFileSync(join(privateDir, 'foundry.sqlite'), 'utf8'), 'untouched')
  assert.equal(readFileSync(join(privateDir, 'instance.json'), 'utf8'), '{}')
  const afterRestart = (await api(id)).runs
  assert.equal(afterRestart.find((r) => r.number === 3).status, 'Cancelled')
  const pending = afterRestart.find((r) => r.number === 2)
  assert.equal(pending.status, 'Waiting')
  assert.equal(pending.worktree, undefined)
  assert.equal(pending.proposal.agent, 'External MCP client')
  const path = id + '/runs/' + pending.id
  await assert.rejects(api(path, { action: 'approve', expected: 0 }), /changed/)
  await api(path, { action: 'approve', expected: pending.updated })
  let childRun
  for (let i = 0; i < 130; i++) {
    childRun = await api(path)
    if (!['Queued', 'Running'].includes(childRun.status)) break
    await sleep(150)
  }
  assert.equal(childRun.status, 'Completed', childRun.error)
  assert.equal(childRun.history[0].approvedGroup, 'Intake')
  assert.ok(childRun.worktree && childRun.worktree !== run.worktree)
  assert.equal(git('-C', childRun.worktree, 'diff', '--cached', '--name-only'), 'result.txt')

  // Adding another factory must not replace the existing definition, migrate
  // its runs or change the default target of an unqualified CLI or MCP request.
  const file = join(root, '.tinydept/factory.yaml')
  const original = readFileSync(file, 'utf8')
  const add = { project: true, name: 'Inspection', template: 'minimal', cli: 'codex' }
  await assert.rejects(api('factories', { ...add, repo: base }), /checkout/)
  const second = await api('factories', add)
  const siblingFile = join(root, '.tinydept/factories', second.id + '.yaml')
  assert.equal(parse(readFileSync(siblingFile, 'utf8')).name, add.name)
  await assert.rejects(api('factories', { ...add, name: 'inspection' }), /unique/)
  const manage = (state, version, name = 'QA') => api(second.id + '/manage', { name, state, version })
  await manage('paused', 0)
  await assert.rejects(manage('active', 0), /changed/)
  await assert.rejects(api(second.id + '/runs', { prompt: 'Invalid when paused' }), /paused/)
  assert.equal(parse(readFileSync(siblingFile, 'utf8')).name, 'QA')
  assert.equal(readFileSync(file, 'utf8'), original)
  await manage('archived', 1)
  await stop()
  await start()
  assert.equal((await api(second.id)).factoryState, 'archived')
  assert.equal((await api('factories')).project.primaryId, id)
  await manage('active', 2)
  const target = new Client({ name: 'scoped-test', version: '1' })
  await target.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [entry, 'mcp', '--factory', second.id],
      cwd: root,
    }),
  )
  try {
    const result = await target.callTool({ name: 'factory_get_blueprint', arguments: {} })
    assert.equal(JSON.parse(result.content[0].text).name, 'QA')
  } finally {
    await target.close()
  }
  assert.match(cli('run', '--factory', 'QA', 'Read only report'), /factory=/)
  let report
  for (let attempt = 0; attempt < 140; attempt++) {
    report = (await api(second.id)).runs[0]
    if (!['Running', 'Queued'].includes(report.status)) break
    await sleep(100)
  }
  assert.equal(report.number, 1)
  assert.equal(report.status, 'Completed', report.error)
  assert.notEqual(report.worktree, run.worktree)
  assert.match(cli('status', '--factory', second.id), /Read only report/)
  assert.doesNotMatch(cli('status'), /Read only report/)
  assert.equal((await api(id)).runs.length, afterRestart.length)
  assert.equal(readFileSync(file, 'utf8'), original)
  writeFileSync(siblingFile, readFileSync(siblingFile, 'utf8') + '# updated externally\n')
  await assert.rejects(manage('active', 3, 'Changed'), /changed on disk/)
  await stop()
  renameSync(siblingFile, siblingFile + '.save')
  await start()
  assert.equal((await api(second.id)).factoryState, 'paused')
  assert.match((await api(second.id)).definitionError, /Restore/)
  assert.equal((await api(id)).runs.length, afterRestart.length)
  await assert.rejects(manage('active', 3), /Restore/)
  await stop()
  renameSync(siblingFile + '.save', siblingFile)
  await start()
  assert.equal((await api(second.id)).factoryState, 'paused')
  await manage('active', 3)
  assert.equal((await api(second.id)).runs[0].id, report.id)
})
