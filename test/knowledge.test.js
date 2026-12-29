import test from 'node:test'
import { execFileSync, spawn } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  existsSync,
  symlinkSync,
  renameSync,
  rmSync,
} from 'node:fs'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { beforeShip, replayable } from '../src/delivery.js'
import { defaults } from '../server/schema.js'
import { captureKnowledge, permittedPath, reconcileKnowledge } from '../server/knowledge.js'

test('repository tools exclude private paths and traversal', () => {
  for (const path of [
    '../x',
    '.git/config',
    'a/.ENV.sample',
    '/etc/file',
    '.factory/secret',
    '.tinydept/keys',
    'bad\\path',
    './x',
    '',
  ])
    assert(!permittedPath(path), path)
  assert(permittedPath('docs/v1.2.md'))
})

test('grant removal survives stage reuse and does not rewrite a queued run', () => {
  const f = {
    knowledge: {
      managed: true,
      version: 1,
      repositories: [{ alias: 'api', path: '/api' }],
      grants: [{ stage: 'Build', repo: 'api', access: 'write' }],
      notes: [{ title: 'Code', text: 'Blue', stages: ['Build'] }],
    },
  }
  const config = { agents: [{ stage: 'Build', enabled: true, write: true }] }
  const run = { config }
  captureKnowledge(f, run)
  reconcileKnowledge(f, { agents: [{ stage: 'Build', write: false }] })
  reconcileKnowledge(f, config)
  assert.equal(f.knowledge.grants[0].access, 'read')
  reconcileKnowledge(f, { agents: [{ stage: 'Other' }] })
  reconcileKnowledge(f, config)
  assert.deepEqual(f.knowledge.grants, [])
  assert.deepEqual(f.knowledge.notes[0].stages, [])
  assert.equal(run.knowledge.grants[0].access, 'write')
  assert.equal(run.knowledge.notes[0].stages[0], 'Build')
  const next = { config }
  captureKnowledge(f, next)
  assert.deepEqual(next.repositories, [])
  assert.deepEqual(next.knowledge.notes, [])
})

test('factory grants, isolated parallel cross-repo edits, pinned knowledge, review and conflict rollback', async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'td-knowledge-'))
  const web = join(home, 'web'),
    service = join(home, 'service')
  const port = 24000 + Math.floor(Math.random() * 24000)
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
  for (const path of [web, service]) {
    mkdirSync(path)
    git(path, 'init', '-q', '-b', 'main')
    writeFileSync(join(path, 'README.md'), 'Read me')
    writeFileSync(join(path, 'contract.md'), 'Contract version 7')
    writeFileSync(join(path, '.env'), 'not shared')
    symlinkSync('README.md', join(path, 'private-link'))
    git(path, 'add', '.')
    git(
      path,
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.invalid',
      'commit',
      '-qm',
      'Initial',
    )
  }
  const start = async () => {
    const child = spawn(process.execPath, ['server/index.js'], {
      env: {
        ...process.env,
        HOME: home,
        FOUNDRY_HOME: join(home, 'state'),
        PORT: String(port),
        FOUNDRY_CODEX: resolve('test/library-agent.mjs'),
      },
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    await once(child.stdout, 'data', { signal: AbortSignal.timeout(15000) })
    return child
  }
  let child = await start()
  async function stop() {
    const exit = once(child, 'exit')
    child.kill()
    await exit
  }
  t.after(async () => {
    if (child.exitCode === null && !child.signalCode) await stop()
    rmSync(home, { recursive: true, force: true })
  })
  const api = async (path, body, method = body ? 'POST' : 'GET') => {
    const res = await fetch('http://127.0.0.1:' + port + '/api/' + path, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Foundry': '1' },
      body: JSON.stringify(body),
    })
    if (!res.ok) throw Error(await res.text())
    return res.headers.get('content-type').includes('json') ? res.json() : res.text()
  }
  const { id } = await api('factories', { name: 'Feature', repo: web, template: 'minimal' })
  const config = defaults('codex', 'minimal')
  const agent = config.agents[0]
  config.agents = ['Frontend', 'Backend', 'Inspect'].map((stage, i) => ({
    ...agent,
    name: stage,
    stage,
    enabled: true,
    write: i !== 2,
    parallel: i === 1,
    gate: i === 2,
  }))
  await api(id + '/config', { name: 'Feature', config, version: 0 }, 'PUT')
  const grants = [
    ['Frontend', 'primary', 'write'],
    ['Frontend', 'api', 'read'],
    ['Backend', 'api', 'write'],
    ['Inspect', 'api', 'read'],
    ['Inspect', 'primary', 'read'],
  ].map(([stage, repo, access]) => ({ stage, repo, access }))
  const data = {
    version: 0,
    configVersion: 1,
    repositories: [{ alias: 'api', path: service }],
    grants,
    notes: [
      { title: 'IDs', text: 'Keep IDs stable', stages: ['Backend'] },
      { title: 'Contract', repo: 'api', file: 'contract.md', stages: ['Backend'] },
    ],
  }
  const update = (body) => api(id + '/knowledge', body)
  await assert.rejects(
    update({ ...data, repositories: [{ alias: 'api', path: web }] }),
    /already connected/,
  )
  await assert.rejects(update({ ...data, grants: grants.slice(0, 2) }), /needs read access/)
  await assert.rejects(
    update({ ...data, grants: [...grants, { stage: 'Inspect', repo: 'api', access: 'write' }] }),
    /read-only/,
  )
  for (const file of ['missing.md', 'private-link', '.env'])
    await assert.rejects(update({ ...data, notes: [{ ...data.notes[1], file }] }), /committed|tracked/)
  await update(data)
  await assert.rejects(update(data), /changed/)
  const run = async (prompt, status) => {
    const path = id + '/runs/' + (await api(id + '/runs', { prompt })).id
    for (let i = 0; i < 300; i++) {
      const r = await api(path)
      if (!['Running', 'Queued'].includes(r.status)) {
        assert.equal(r.status, status, r.error)
        return { r, path }
      }
      await wait(100)
    }
    assert.fail('Run timed out')
  }
  const { r, path } = await run('Cross repo', 'Waiting')
  assert(r.linkedChanges && r.hasPatch)
  assert.match(await api(path + '/patch'), /app/)
  assert.match(await api(path + '/patch?repo=api'), /service/)
  await assert.rejects(api(path + '/patch?repo=unknown'), /No patch/)
  assert.equal(r.knowledge.notes[1].base, git(service, 'rev-parse', 'HEAD'))
  assert(!existsSync(join(web, 'web.txt')) && !existsSync(join(service, 'api.txt')))
  await update({
    ...data,
    version: 1,
    grants: grants.map((g) =>
      g.stage === 'Frontend' && g.repo === 'api' ? { ...g, access: 'write' } : g,
    ),
  })
  writeFileSync(join(service, 'contract.md'), 'Contract version 7 revised')
  git(
    service,
    '-c',
    'user.name=Test',
    '-c',
    'user.email=test@example.invalid',
    'commit',
    '-qam',
    'Refresh the contract',
  )
  await stop()
  child = await start()
  const pinned = await api(path)
  assert.equal(pinned.knowledge.version, 1)
  assert.equal(pinned.knowledge.notes[1].text, 'Contract version 7')
  assert(!beforeShip(pinned))
  assert(!replayable({ ...pinned, status: 'Completed' }))
  assert.match(await api(path + '/patch?repo=api'), /service/)
  await api(path, { action: 'approve' })
  await assert.rejects(api(path, { action: 'publish' }), /linked repositories/)
  const conflict = await run('Conflict', 'Failed')
  assert.match(conflict.r.error, /Cannot combine edits in api/)
  assert(!conflict.r.hasPatch && !conflict.r.linkedChanges)
  config.agents[0].enabled = false
  await api(id + '/config', { name: 'Feature', config, version: 1 }, 'PUT')
  const only = await run('API only', 'Waiting')
  assert(!only.r.hasPatch && only.r.linkedChanges)
  assert.equal(only.r.knowledge.notes[1].text, 'Contract version 7 revised')
  assert.match(await api(only.path + '/patch?repo=api'), /service/)
  assert.equal(git(web, 'status', '--porcelain'), '')
  assert.equal(git(service, 'status', '--porcelain'), '')
  renameSync(service, join(home, 'original-service'))
  symlinkSync(web, service)
  const redirected = await run('Do not follow redirected repositories', 'Failed')
  assert.match(redirected.r.error, /Repository root changed for api/)
  assert.equal(redirected.r.history.length, 0)
})
