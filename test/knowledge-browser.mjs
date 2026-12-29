import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, realpathSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { initFolder } from '../server/project-folder.js'
import { defaults } from '../server/schema.js'

const dir = realpathSync(mkdtempSync(join(tmpdir(), 'td-matrix-')))
const project = !!process.env.TINYDEPT_TEST_REPO
const port = 32000 + Math.floor(Math.random() * 15000)
const url = 'http://127.0.0.1:' + port
const web = join(dir, 'web'),
  service = join(dir, 'service')
const git = (...args) => execFileSync('git', args)
const api = async (path, body, method = body ? 'POST' : 'GET') => {
  const res = await fetch(url + '/api/' + path, {
    method,
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', 'X-Foundry': '1' },
  })
  if (!res.ok) throw Error(await res.text())
  return res.json()
}
let child, browser, p
try {
  for (const path of [web, service]) {
    if (path === web && process.env.TINYDEPT_TEST_REPO) {
      git('clone', '-q', '--no-local', '--', resolve(process.env.TINYDEPT_TEST_REPO), path)
      git('-C', path, 'remote', 'remove', 'origin')
      continue
    }
    git('init', '-q', '-b', 'main', path)
    writeFileSync(join(path, 'contract.md'), 'Contract version 7')
    symlinkSync('contract.md', join(path, 'private-link'))
    git('-C', path, 'add', '.')
    git(
      '-C',
      path,
      '-c',
      'user.name=Fixture',
      '-c',
      'user.email=t@example.invalid',
      'commit',
      '-qm',
      'Init',
    )
  }
  if (project) initFolder(web)
  child = spawn(process.execPath, ['server/index.js'], {
    env: {
      ...process.env,
      HOME: dir,
      FOUNDRY_PROJECT: project ? web : '',
      FOUNDRY_HOME: project ? join(web, '.tinydept', '.local') : join(dir, 'state'),
      PORT: String(port),
      FOUNDRY_CODEX: resolve('test/library-agent.mjs'),
      FOUNDRY_UPDATE_CHECK: '0',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await once(child.stdout, 'data', { signal: AbortSignal.timeout(10000) })
  const { id } = project
    ? await api('project/setup', { name: 'Relay', template: 'minimal', cli: 'codex', delivery: 'patch' })
    : await api('factories', { name: 'Relay', repo: web, template: 'minimal' })
  const config = defaults('codex', 'minimal')
  config.agents = ['Frontend', 'Backend', 'Inspect'].map((stage, i) => ({
    ...config.agents[0],
    name: ['Pixel', 'Forge', 'Lens'][i],
    stage,
    enabled: true,
    write: i !== 2,
    parallel: i === 1,
    gate: i === 2,
  }))
  await api(id + '/config', { name: 'Relay', config, version: 0 }, 'PUT')
  browser = await chromium.launch({
    channel:
      process.env.CHROME_CHANNEL || (existsSync(chromium.executablePath()) ? undefined : 'chrome'),
  })
  p = await browser.newPage({ viewport: { width: 1280, height: 1050 } })
  p.setDefaultTimeout(6000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const click = (name) => p.getByRole('button', { name, exact: true }).last().click()
  const label = (name) => p.getByLabel(name, { exact: true })
  await p.goto(url + '/knowledge')
  await click('Add repository')
  await label('Alias').fill('api')
  await label('Git checkout on this host').fill(service)
  await click('Add to matrix')
  assert.equal(await label('Frontend access to api').inputValue(), '')
  assert.equal(await label('Inspect access to api').locator('option').count(), 2)
  await label('Frontend access to api').selectOption('read')
  await label('Backend access to primary').selectOption('')
  await label('Backend access to api').selectOption('write')
  await label('Inspect access to api').selectOption('read')
  for (const title of ['IDs', 'Contract']) {
    await click('Add source')
    if (title === 'Contract') {
      await label('Source').selectOption('api')
      await p.getByLabel(/Path from the repo root/).fill('contract.md')
    } else await label('Note').fill('Keep IDs stable')
    await label('Title').fill(title)
    await click('Backend')
    await click('Add source')
  }
  await click('Save knowledge')
  await p.getByText('Saved · Version 1').waitFor()
  await p.reload()
  await label('Backend access to api').waitFor()
  assert.equal(await label('Backend access to api').inputValue(), 'write')
  for (const width of [1280, 390]) {
    await p.setViewportSize({ width, height: 1050 })
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    if (process.env.TINYDEPT_SHOTS)
      await p.screenshot({ path: join(process.env.TINYDEPT_SHOTS, width + '.png'), fullPage: true })
  }
  await p.setViewportSize({ width: 1280, height: 950 })
  await click('Runs')
  await click('New run')
  await p.getByRole('dialog').locator('textarea').fill('Cross repo')
  await click('Create run')
  let r
  for (let i = 0; i < 250; i++) {
    r = (await api(id)).runs[0]
    if (r && !['Queued', 'Running'].includes(r.status)) break
    await wait(120)
  }
  assert.equal(r?.status, 'Waiting', r?.error)
  await p.goto(url + '/runs/' + r.id)
  for (const [alias, text] of [
    ['primary', 'web.txt'],
    ['api', 'api.txt'],
  ]) {
    await click('Review changes · ' + alias)
    const review = p.locator('.changeReview').filter({ hasText: 'Hide changes · ' + alias })
    await review.getByText(text, { exact: false }).first().waitFor({ state: 'attached' })
    const [file] = await Promise.all([
      p.waitForEvent('download'),
      review.getByText('Download patch').click(),
    ])
    assert.equal(file.suggestedFilename(), 'tinydept-1-' + alias + '.patch')
  }
  await p.getByText(/Repositories & knowledge/).click()
  await p.locator('.libSnapshot').getByText('Contract', { exact: true }).click()
  await p.getByText('Contract version 7', { exact: true }).waitFor()
  const detail = await api(id + '/runs/' + r.id)
  if (project) assert(detail.worktree.startsWith(dir + '/'))
  assert(detail.repositories[0].worktree.startsWith(dir + '/'))
  assert(!existsSync(join(web, 'web.txt')) && !existsSync(join(service, 'api.txt')))
  assert.deepEqual(errors, [])
  console.log(
    'Saved stage grants and notes, ran parallel editors, reviewed both patches at the gate and confirmed pinned knowledge.',
  )
} catch (e) {
  if (p) console.error((await p.locator('body').innerText()).slice(-2000))
  throw e
} finally {
  await browser?.close()
  if (child && child.exitCode === null) {
    const exit = once(child, 'exit')
    child.kill()
    await exit
  }
  rmSync(dir, { recursive: true, force: true })
}
