import test from 'node:test'
import { strict as assert } from 'node:assert'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import {
  mkdtempSync,
  realpathSync,
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  symlinkSync,
  rmSync,
  rmdirSync,
} from 'node:fs'
import { parse } from 'yaml'
import { initFolder } from '../server/project.js'

test('folder setup protects private state from redirects and tracking', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'df-protect-'))
  t.after(() => rmSync(root, { force: true, recursive: true }))
  symlinkSync(root, join(root, '.factory'))
  assert.throws(() => initFolder(root), /regular/)
  rmSync(join(root, '.factory'))
  execFileSync('git', ['init', '-q'], { cwd: root })
  initFolder(root)
  writeFileSync(join(root, '.factory/.local/secret'), 'test')
  execFileSync('git', ['add', '-f', '.factory/.local/secret'], { cwd: root })
  assert.throws(() => initFolder(root), /tracking/)
})

test('folder CLI starts once, preserves human files, runs in worktrees and reopens', async (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'df-project-')))
  const root = join(base, 'source')
  mkdirSync(root)
  const entry = resolve('bin/dev-factory.js')
  const opts = {
    cwd: root,
    env: {
      ...process.env,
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
  const git = (...args) => execFileSync('git', args, opts).trim()
  const cli = (...args) => execFileSync(process.execPath, [entry, ...args], opts)
  const local = join(root, '.factory/.local/instance.json')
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
  const start = async () => {
    child = spawn(process.execPath, [entry, '--no-open'], {
      ...opts,
      stdio: ['ignore', 'ignore', 'inherit'],
    })
    for (let i = 0; i < 160 && !existsSync(local) && child.exitCode == null; i++) await sleep(100)
    url = 'http://127.0.0.1:' + JSON.parse(readFileSync(local)).port
  }
  const api = async (path, body) => {
    const res = await fetch(url + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      body: body && JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', 'X-Foundry': '1' },
    })
    const data = await res.json()
    assert.equal(res.status, 200, JSON.stringify(data).slice(0, 150))
    return data
  }
  writeFileSync(join(root, 'human.txt'), 'keep')
  assert.match(cli('doctor'), /fixture-user/)
  assert.ok(!existsSync(join(root, '.factory')))
  await start()
  assert.match(cli('--no-open'), /Already running/)
  const { id } = await api('project/setup', {
    name: 'Local',
    initialize: true,
    cli: 'codex',
    template: 'standard',
    spec: false,
    review: false,
    delivery: 'patch',
  })
  assert.equal(git('ls-files'), '')
  assert.equal(git('check-ignore', '.factory/.local/instance.json'), '.factory/.local/instance.json')
  assert.equal(parse(readFileSync(join(root, '.factory/factory.yaml'), 'utf8')).name, 'Local')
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
  await stop()
  await start()
  assert.equal((await api('factories')).project.configured, true)
  assert.match(cli('status'), /#1 Completed/)
})
