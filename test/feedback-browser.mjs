// End-to-end handoff with a real run, isolated checkout and simulated Codex.
// Optionally create the paused review with a previously installed Tiny Dept.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium } from 'playwright'

const root = mkdtempSync(join(tmpdir(), 'td-feedback-'))
const repo = join(root, 'project')
const port = String(20000 + Math.floor(Math.random() * 20000))
const url = 'http://127.0.0.1:' + port
let server, browser, page
async function start(entry = 'server/index.js') {
  server = spawn(process.execPath, [entry], {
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
}
async function stop() {
  if (!server || server.exitCode !== null || server.signalCode) return
  const done = once(server, 'exit')
  server.kill()
  await done
}
async function api(path, data, method = data ? 'POST' : 'GET', status = 200) {
  const res = await fetch(url + '/api/' + path, {
    method,
    headers: { 'X-Foundry': '1', 'Content-Type': 'application/json' },
    body: data && JSON.stringify(data),
  })
  const body = await res.text()
  assert.equal(res.status, status, body.slice(0, 240))
  return res.headers.get('content-type').includes('json') ? JSON.parse(body) : body
}
async function paused(path) {
  for (let i = 0; i < 200; i++) {
    const r = await api(path)
    if (r.status === 'Waiting' && !r.asking) return r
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
  await start(process.env.TINYDEPT_PREVIOUS_SERVER)
  const { id } = await api('factories', {
    name: 'Review test',
    template: 'standard',
    cli: 'codex',
    repo,
  })
  const factory = await api(id)
  factory.config.agents[3].stage = 'Verify'
  await api(id + '/config', factory, 'PUT')
  const create = async (prompt) => (await api(id + '/runs', { prompt })).id
  const first = id + '/runs/' + (await create('Baseline'))
  await paused(first)
  await api(first, { action: 'cancel' })
  const rid = await create('Give the homepage hero a distinctive layout')
  const path = id + '/runs/' + rid
  const spec = await paused(path)
  assert.equal(spec.step, 1)
  await api(path, { action: 'approve', expected: spec.updated })
  const original = await paused(path)
  assert.equal(original.number, 2)
  assert.equal(original.step, 3)
  const ask = { action: 'ask', expected: original.updated, step: 3 }
  await api(path, { ...ask, turn: 0, question: 'How could we make the design more distinctive?' })
  await paused(path)
  await api(path, { ...ask, turn: 1, question: 'Draft feedback for the next design pass.' })
  const before = await paused(path)
  assert.equal(before.updated, original.updated)
  const answer = before.discussion[1].reply
  assert.ok(answer)
  await stop()
  await start(process.env.TINYDEPT_CURRENT_SERVER)
  browser = await chromium.launch({
    channel:
      process.env.CHROME_CHANNEL || (existsSync(chromium.executablePath()) ? undefined : 'chrome'),
  })
  page = await browser.newPage({ viewport: { width: 1300, height: 900 } })
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const thread = url + '/inbox?factory=' + id + '&thread=' + rid
  await page.goto(thread)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const editor = page.getByRole('region', { name: 'Review change request' })
  const field = editor.getByRole('textbox', { name: 'Feedback for Patch' })
  const send = button('Send back to Patch')
  await button('Review feedback').last().click()
  assert.equal(await field.inputValue(), answer)
  assert.equal((await api(path)).status, 'Waiting')
  await field.fill('  ')
  assert(await send.isDisabled())
  await field.fill('x'.repeat(8001))
  assert(await send.isDisabled())
  await button('Cancel').click()
  assert.equal((await api(path)).updated, before.updated)
  await button('Request changes').click()
  assert.equal(await field.inputValue(), '')
  await button('Cancel').click()
  await button('Review feedback').last().click()
  const feedback = 'Use a new composition, preserve keyboard focus and fix output'
  await field.fill(feedback)
  await button('Review').click()
  const drawer = page.getByRole('dialog')
  await drawer.getByRole('button', { name: 'Continue editing feedback' }).click()
  assert.equal(await drawer.getByLabel('Feedback for Patch').inputValue(), feedback)
  assert.equal(await drawer.getByRole('button', { name: 'Approve', exact: true }).count(), 0)
  await drawer.getByRole('link', { name: 'Full page' }).click()
  await page.locator('.fullRun .feedbackEditor').waitFor()
  assert.equal(await field.inputValue(), feedback)
  await page.goBack()
  await page.locator('.inboxItem').waitFor()
  assert.equal(await field.inputValue(), feedback)
  await page.setViewportSize({ width: 390, height: 844 })
  await send.scrollIntoViewIfNeeded()
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  assert(await editor.evaluate((el) => el.scrollWidth <= el.clientWidth))
  const payload = {
    action: 'retry',
    expected: original.updated,
    feedback,
    handoff: { from: 1, count: 2 },
  }
  await api(path, { ...payload, handoff: { from: 0, count: 1 } }, 'POST', 400)
  await api(path, { ...payload, handoff: { from: 3, count: 2 } }, 'POST', 400)
  assert.equal((await api(path)).updated, before.updated)
  await send.click()
  await editor.waitFor({ state: 'hidden' })
  const revised = await paused(path)
  assert.equal(revised.worktree, before.worktree)
  assert.equal(revised.step, 3)
  assert.equal(revised.discussion[1].reply, answer)
  const changes = revised.history.slice(before.history.length)
  assert.equal(changes[0].text, feedback)
  assert.equal(changes[0].feedbackTurn, 1)
  assert.deepEqual(
    changes.map((h) => h.step),
    [2, 2, 3],
  )
  assert.match(await api(path + '/patch'), /\+Updated/)
  await api(path, payload, 'POST', 400)
  await page.goto(thread)
  await button('Request changes').waitFor()
  await page.locator('.earlierThread summary').click()
  await page.getByText(/Feedback for Patch from Lens/).waitFor()
  assert.equal(await button('Review feedback').count(), 0)
  await button('Request changes').click()
  await field.fill('Redesign based on the earlier discussion')
  await send.click()
  await editor.waitFor({ state: 'hidden' })
  const manual = await paused(path)
  assert.equal(manual.step, 2)
  assert.equal(manual.history.at(-2).text, 'Redesign based on the earlier discussion')
  await page.goto(thread)
  const input = page.getByLabel('Answer to What did Lens recommend for the hero?')
  await input.fill('x'.repeat(1990))
  await button('Use earlier feedback').click()
  assert.equal(await button('Review feedback').count(), 0)
  const picker = page.getByLabel('Earlier reply', { exact: true })
  assert.equal(await picker.locator('option').count(), 2)
  await picker.selectOption('1')
  await page.locator('.reuseFeedback table').waitFor()
  await picker.selectOption('0')
  await button('Append Lens’s reply').click()
  assert.equal(await input.inputValue(), 'x'.repeat(1990) + '\n\n' + answer)
  assert(await button('Send answers').isDisabled())
  await input.fill('')
  await button('Use earlier feedback').click()
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await button('Use Lens’s reply').click()
  assert.equal(await input.inputValue(), answer)
  const edited = answer + '\nTest tablet layouts too'
  await input.fill(edited)
  assert.equal((await api(path)).updated, manual.updated)
  await button('Send answers').click()
  await input.waitFor({ state: 'hidden' })
  const result = await paused(path)
  assert.equal(result.worktree, before.worktree)
  assert.equal(result.step, 3)
  assert.equal(result.history.at(-3).decisions[0].answer, edited)
  assert.equal(result.actions.filter((a) => a.action === 'approve').length, 1)
  assert.deepEqual(errors, [])
  console.log(
    'Run #2 passed: existing Lens replies, mobile edit, stale and duplicate rejection, manual rework, reuse of earlier feedback in answers, return to Verify.',
  )
} finally {
  await browser?.close()
  await stop()
  rmSync(root, { recursive: true, force: true })
}
