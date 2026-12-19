import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { chromium } from 'playwright'

// --live exercises the public registry and the actual npm CLI from an isolated
// copy with a lower version. CI uses a deterministic registry and npm fixture.
const live = process.argv.includes('--live')
const base = mkdtempSync(join(tmpdir(), 'foundry-upgrade-'))
const cwd = join(base, 'project')
const pkg = join(base, 'old')
const marker = join(cwd, '.factory/.local/instance.json')
const read = (path) => JSON.parse(readFileSync(path))
mkdirSync(cwd)
mkdirSync(pkg)
for (const entry of ['server', 'bin']) cpSync(entry, join(pkg, entry), { recursive: true })
for (const entry of ['src', 'dist', 'node_modules']) symlinkSync(resolve(entry), join(pkg, entry), 'dir')
writeFileSync(join(pkg, 'package.json'), JSON.stringify({ ...read('package.json'), version: '0.0.1' }))
const args = [join(pkg, 'bin/foundry.js'), '--no-open']
const mode = join(base, 'mode')
if (!live) {
  args.unshift('--import', resolve('test/release-fixture.mjs'))
  writeFileSync(
    join(base, 'npm'),
    '#!/bin/sh\nexec node "' + resolve('test/update-install.mjs') + '" "' + mode + '" "$@"\n',
    { mode: 0o700 },
  )
}
const child = spawn(process.execPath, args, {
  cwd,
  stdio: ['ignore', 'inherit', 'inherit'],
  env: {
    ...process.env,
    PATH: base + ':' + process.env.PATH,
    HOME: base,
    FOUNDRY_UPDATE_CHECK: '1',
    FOUNDRY_CLAUDE: resolve('test/fake-claude'),
    FOUNDRY_CODEX: resolve('test/fake-codex'),
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.invalid',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.invalid',
  },
})
let browser
try {
  for (let i = 0; i < 150 && !existsSync(marker); i++) await sleep(100)
  const { port, id: instance } = read(marker)
  const url = 'http://127.0.0.1:' + port
  async function api(path, body, status = 200) {
    const response = await fetch(url + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', 'X-Foundry': '1' },
      body: JSON.stringify(body),
    })
    const data = await response.json()
    assert.equal(response.status, status, data.error)
    return data
  }
  const { id } = await api('project/setup', {
    name: 'Update check',
    initialize: true,
    cli: 'codex',
    template: 'standard',
    spec: true,
    review: true,
    delivery: 'patch',
  })
  const yaml = join(cwd, '.factory/factory.yaml')
  const before = readFileSync(yaml, 'utf8')
  const proposal = await api('project/mcp', {
    instance,
    name: 'factory_create_run',
    args: {
      title: 'Test approval',
      task: 'Preserve this pending decision.',
      reason: 'Check update continuity.',
    },
  })
  assert(proposal.needsApproval)
  await api('factories')
  browser = await chromium.launch({
    channel: existsSync(chromium.executablePath()) ? undefined : 'chrome',
  })
  const page = await browser.newPage({ viewport: { width: 1024, height: 800 } })
  page.setDefaultTimeout(25000)
  await page.goto(url + '/runs')
  const button = (name) => page.getByRole('button', { name, exact: true })
  await page.getByRole('button', { name: /Update available/ }).click()
  const version = (await api('project/identity')).latest
  const restart = button('Update and restart')
  await restart.waitFor()
  await api('releases/update', { version: '22.33.44' }, 409)
  const crossOrigin = await fetch(url + '/api/releases/update', {
    method: 'POST',
    headers: { 'X-Foundry': '1', 'Content-Type': 'application/json', Origin: 'https://example.org' },
    body: JSON.stringify({ version }),
  })
  assert.equal(crossOrigin.status, 403)
  if (!live) {
    // Hold npm until another tab starts work. The late idle check must veto
    // the switch, and a second update must also be rejected while it runs.
    writeFileSync(mode, 'hold')
    await restart.click()
    await page.getByRole('progressbar').waitFor()
    const task = await api(id + '/runs', { prompt: 'long task' })
    for (let i = 0; i < 80 && !(await api('project/identity')).update.blocked; i++) await sleep(100)
    assert.match((await api('project/identity')).update.blocked, /run #2/)
    writeFileSync(mode, 'normal')
    await page.getByRole('alert').filter({ hasText: 'Wait for run #2' }).waitFor()
    assert.match((await api('releases/update', { version }, 409)).error, /run #2/)
    assert.equal((await api(id)).runs[0].status, 'Running')
    await api(id + '/runs/' + task.id, { action: 'cancel' })
    for (let i = 0; i < 80 && (await api('project/identity')).update.blocked; i++) await sleep(100)
    writeFileSync(mode, 'tamper')
    await restart.click()
    await page.getByText(/Couldn’t install the update/).waitFor()
    assert.equal((await api('project/identity')).version, '0.0.1')
    writeFileSync(mode, 'broken')
    await restart.click()
    await page.getByText(/restored the previous version/).waitFor()
    assert.equal((await api('project/identity')).version, '0.0.1')
    writeFileSync(mode, 'normal')
  }
  await restart.click()
  await page.getByRole('progressbar').waitFor()
  await api('releases/update', { version }, 409)
  await button('Tiny Dept. v' + version).waitFor({ timeout: live ? 165000 : 30000 })
  await page.getByRole('heading', { name: 'Runs', exact: true }).waitFor()
  assert.equal(new URL(page.url()).pathname, '/runs')
  const identity = await api('project/identity')
  assert.equal(identity.id, instance)
  assert.equal(identity.version, version)
  assert.equal(read(marker).pid, child.pid)
  assert.equal(readFileSync(yaml, 'utf8'), before)
  const runs = (await api(id)).runs
  assert.equal(runs.length, live ? 1 : 2)
  assert.equal(runs.find((r) => r.number === proposal.number).status, 'Waiting')
  if (!live) assert.equal(runs[0].status, 'Cancelled')
  console.log(
    'Passed update, automatic reload, preserved port, settings and waiting approval on v' + version,
  )
} finally {
  await browser?.close()
  if (child.exitCode === null && !child.signalCode) {
    child.kill('SIGINT')
    await once(child, 'exit')
  }
  assert(!existsSync(marker))
  rmSync(base, { recursive: true, force: true })
}
