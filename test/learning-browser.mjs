// Real browser, factory, worktrees and runner. Provider calls use an offline fixture.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium } from 'playwright'

const root = mkdtempSync(join(tmpdir(), 'td-learning-'))
const repo = join(root, 'project')
const port = String(20000 + Math.floor(Math.random() * 20000))
const url = 'http://127.0.0.1:' + port
let server, browser, p
async function api(path, data) {
  const res = await fetch(url + '/api/' + path, {
    method: data ? 'POST' : 'GET',
    headers: { 'X-Foundry': '1', 'Content-Type': 'application/json' },
    body: data && JSON.stringify(data),
  })
  if (!res.ok) throw Error(await res.text())
  return res.json()
}
async function paused(path) {
  for (let i = 0; i < 180; i++) {
    const r = await api(path)
    if (r.status === 'Waiting') return r
    if (r.status === 'Failed') assert.fail(r.error)
    await wait(100)
  }
  assert.fail('Run did not pause')
}
try {
  execFileSync('git', ['init', '-q', '-b', 'main', repo])
  execFileSync(
    'git',
    [
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.invalid',
      'commit',
      '-qm',
      'initial',
      '--allow-empty',
    ],
    { cwd: repo },
  )
  server = spawn(process.execPath, ['server/index.js'], {
    env: {
      HOME: root,
      PATH: process.env.PATH,
      FOUNDRY_HOME: join(root, 'data'),
      PORT: port,
      FOUNDRY_UPDATE_CHECK: '0',
      FOUNDRY_CODEX: resolve('test/fake-codex'),
      FOUNDRY_CLAUDE: resolve('test/fake-claude'),
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await once(server.stdout, 'data', { signal: AbortSignal.timeout(10000) })
  const { id } = await api('factories', {
    name: 'Review test',
    template: 'standard',
    cli: 'codex',
    repo,
  })
  const create = async (prompt) => id + '/runs/' + (await api(id + '/runs', { prompt })).id
  const first = await create('Tighten keyboard navigation')
  const spec = await paused(first)
  const feedback = 'Verify who has focus at both ends'
  await api(first, { action: 'retry', expected: spec.updated, feedback })
  await paused(first)
  const model = await api(id + '/learning')
  assert.equal(model.suggestions.length, 1)
  assert.equal(model.suggestions[0].text, feedback)
  assert.equal(model.suggestions[0].refs[0].run, spec.id)

  browser = await chromium.launch({
    channel:
      process.env.CHROME_CHANNEL || (existsSync(chromium.executablePath()) ? undefined : 'chrome'),
  })
  p = await browser.newPage({ viewport: { width: 1280, height: 940 } })
  p.setDefaultTimeout(6000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const section = p.locator('.behavior')
  const click = (name) => section.getByRole('button', { name, exact: true }).click()
  const label = (name) => section.getByLabel(name, { exact: true })
  const show = (name) => section.getByText(name, { exact: true }).click()
  const openReview = async () => {
    await show('Review suggestions · 1')
    await click('Review suggestion')
  }
  await p.goto(url + '/knowledge')
  await openReview()
  await label('What should change?').selectOption('ticket')
  await click('Use original wording')
  await section.getByRole('button', { name: /Run #1/ }).click()
  await p.getByRole('dialog').waitFor()
  await p.keyboard.press('Escape')
  await p.getByRole('dialog').waitFor({ state: 'hidden' })
  await click('Review in New run')
  assert.equal(await p.getByRole('dialog').locator('textarea').inputValue(), feedback)
  await p.keyboard.press('Escape')
  assert.equal((await api(id)).runs.length, 1)

  await label('What should change?').selectOption('check')
  await label('Check name').fill('Queue focus')
  await label('Entry point').fill('Open a three item queue.')
  await label('Expected behavior').fill('Focus stays in the queue.')
  await section.getByRole('textbox', { name: 'Verification steps' }).fill('Naming convention fixture')
  await label('Required evidence').fill('Report document.activeElement.')
  await click('Spec')
  for (const width of [1280, 390]) {
    await p.setViewportSize({ width, height: 944 })
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    if (process.env.TINYDEPT_SHOTS)
      await section.screenshot({ path: join(process.env.TINYDEPT_SHOTS, 'learning-' + width + '.png') })
  }
  await click('Approve check')
  await show('v1 · Spec')
  const [skill] = await Promise.all([p.waitForEvent('download'), click('Download skill')])
  const markdown = readFileSync(await skill.path(), 'utf8')
  assert.match(markdown, /Focus stays in the queue/)
  assert(!markdown.includes(feedback) && !markdown.includes(spec.id))
  await click('Edit check')
  await section
    .getByRole('textbox', { name: 'Verification steps' })
    .fill('Naming convention fixture revision')
  await click('Approve check')
  await section.getByText('v2 · Spec').waitFor()
  assert.equal((await api(first)).learned, undefined)
  // The fake CLI exits nonzero if the check leaks into Triage or is missing from Spec.
  const second = await create('scoped memory fixture')
  const rerun = await paused(second)
  assert.equal(rerun.step, 1)
  assert.equal(rerun.learned[0].version, 2)
  assert.equal(rerun.learned[0].origin, undefined)
  const list = await api(id)
  assert.equal(list.learning, undefined)
  assert.equal(list.runs[0].learned, undefined)
  await p.setViewportSize({ width: 1280, height: 950 })
  await p.goto(url + '/runs/' + rerun.id)
  await p.getByText('Behavior checks · 1').click()
  await p.locator('.libSnapshot').getByText('Queue focus · v2 · Spec').click()
  await p.getByText('Naming convention fixture revision', { exact: true }).waitFor()
  await p.goto(url + '/knowledge')
  await show('v2 · Spec')
  await show('Version history')
  await click('Review version 1')
  assert.equal(
    await section.getByRole('textbox', { name: 'Verification steps' }).inputValue(),
    'Naming convention fixture',
  )
  await click('Approve check')
  await show('v3 · Spec')
  await click('Archive check')
  await section.getByText('v4 · Archived · Spec').waitFor()
  assert.equal((await api(second)).learned[0].version, 2)
  assert.equal((await api(id + '/learning')).suggestions.length, 0)
  assert.deepEqual(errors, [])
  console.log('Correction → reviewed check → scoped prompt → pinned run → restore → archive passed.')
} catch (error) {
  if (p) console.error((await p.locator('body').innerText()).slice(-1200))
  throw error
} finally {
  await browser?.close()
  if (server && server.exitCode === null && !server.signalCode) {
    const end = once(server, 'exit')
    server.kill()
    await end
  }
  rmSync(root, { force: true, recursive: true })
}
