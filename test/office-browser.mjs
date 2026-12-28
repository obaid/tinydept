import { chromium } from 'playwright'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
const work = mkdtempSync(join(tmpdir(), 'foundry-browser-'))
const port = 30000 + Math.floor(Math.random() * 20000)
// Hold the two parallel reviews independently so the test observes the
// intermediate state without assuming a particular scheduler speed.
const codex = join(work, 'codex.mjs')
writeFileSync(
  codex,
  `#!/usr/bin/env node
import {existsSync,readFileSync} from 'node:fs'
import {execFileSync,spawnSync} from 'node:child_process'
import {setTimeout as sleep} from 'node:timers/promises'
const args = process.argv.slice(2)
const input = args.includes('exec') ? readFileSync(0, 'utf8') : ''
const stage = input.match(/Current stage: (Verify|Accessibility)[.]/)?.[1]
if(stage){
  const command = stage==='Verify' ? ['diff','--check'] : ['status','--short']
  console.log(JSON.stringify({type:'item.started',item:{type:'command_execution',command:'git '+command.join(' ')}}))
  execFileSync('git',command)
  for(let i=0;i<600 && !existsSync(` +
    JSON.stringify(join(work, 'finish-')) +
    `+stage);i++)await sleep(100)
}
const result=spawnSync(` +
    JSON.stringify(resolve('test/fake-codex')) +
    `,args,{stdio:['pipe','inherit','inherit'],input})
process.exit(result.status??1)
`,
  { mode: 0o755 },
)
const server = spawn(process.execPath, ['server/index.js'], {
  env: {
    ...process.env,
    PORT: String(port),
    FOUNDRY_WORKER_IMAGE: 'foundry-absent:test',
    FOUNDRY_HOME: work,
    FOUNDRY_CODEX: codex,
    FOUNDRY_CLAUDE: resolve('test/fake-claude'),
  },
  stdio: ['ignore', 'pipe', 'inherit'],
})
let browser
try {
  await once(server.stdout, 'data', { signal: AbortSignal.timeout(5000) })
  browser = await chromium.launch({
    channel:
      process.env.CHROME_CHANNEL || (existsSync(chromium.executablePath()) ? undefined : 'chrome'),
  })
  const capture = process.env.OFFICE_CAPTURE
  const size = { width: 1280, height: 990 }
  const context = await browser.newContext({
    viewport: size,
    recordVideo: capture ? { dir: capture, size } : undefined,
  })
  const pause = async (ms) => {
    if (capture) await new Promise((resolve) => setTimeout(resolve, ms))
  }
  const started = Date.now()
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  const repo = join(work, 'test-repo')
  execFileSync('git', ['init', '-q', '-b', 'main', repo])
  execFileSync(
    'git',
    [
      '-c',
      'user.name=Fixture',
      '-c',
      'user.email=t@example.invalid',
      'commit',
      '--allow-empty',
      '-qm',
      'Initial',
    ],
    { cwd: repo },
  )

  const base = 'http://127.0.0.1:' + port
  async function api(path, body, method = body ? 'POST' : 'GET') {
    const response = await fetch(base + '/api/' + path, {
      method,
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', 'X-Foundry': '1' },
    })
    if (!response.ok) throw Error(await response.text())
    return response.json()
  }
  const { id } = await api('factories', { name: 'Relay', repo, cli: 'codex', template: 'loop' })
  const f = await api(id)
  for (const agent of f.config.agents) agent.gate = agent.stage === 'Verify'
  await api(id + '/config', { name: f.name, version: f.version, config: f.config }, 'PUT')
  await page.goto(base + '/overview')
  await page.locator('.deskButton').first().waitFor()
  assert.equal(await page.locator('.deskButton').count(), 6)
  assert.equal(await page.locator('.deskButton[data-busy=true]').count(), 0)
  const desk = (name) => page.locator('.deskButton').filter({ hasText: name })
  const waitForState = (name, status) => desk(name).filter({ hasText: status }).waitFor()
  await desk('Scout').click()
  await page.getByText('No assignments yet.', { exact: false }).waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.deskDetails').waitFor({ state: 'hidden' })
  await pause(600)
  const first = await api(id + '/runs', { prompt: 'Keep keyboard focus after clearing filters' })
  const second = await api(id + '/runs', { prompt: 'Show the vote count on each request' })
  await waitForState('Lens', 'Working · 2 runs')
  await waitForState('Echo', 'Working · 2 runs')
  await page
    .locator('.table')
    .getByText(/Keep keyboard focus after clearing filters/)
    .first()
    .waitFor()
  await page.getByRole('button', { name: 'Work board', exact: true }).click()
  assert.match(page.url(), /view=board/)
  assert.equal(await page.locator('.workBoard article').count(), 2)
  assert.ok(
    await page
      .locator('.boardTask, .dayRun')
      .evaluateAll((items) =>
        items.every(
          (el) => getComputedStyle(el).whiteSpace === 'normal' && el.scrollWidth <= el.clientWidth + 1,
        ),
      ),
  )
  const card = page.locator('.workBoard article').filter({ hasText: 'Keep keyboard focus' })
  assert.equal(await card.locator('.boardChips button').count(), 2)
  await card.getByRole('button', { name: /Lens/ }).click()
  await page
    .locator('.deskScreen')
    .getByText(/git diff --check/)
    .waitFor()
  assert.equal(await page.getByText('Watch live', { exact: true }).count(), 0)
  await card.getByRole('button', { name: /Echo/ }).click()
  await page
    .locator('.deskScreen')
    .getByText(/git status --short/)
    .waitFor()
  await page.getByRole('button', { name: 'Floor', exact: true }).click()
  await pause(1400)
  await desk('Lens').click()
  const pick = (n) =>
    page
      .locator('.deskAssignments button')
      .filter({ hasText: '#' + n + ' ' })
      .click()
  await pick(1)
  await page
    .locator('.deskTask')
    .getByText(/Keep keyboard focus/)
    .waitFor()
  await page
    .locator('.deskLog')
    .getByText(/git diff --check/)
    .waitFor()
  assert(!/git status/.test(await page.locator('.deskLog').innerText()))
  await page.locator('.teamOffice').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  if (capture) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await pause(1200)
    await page.screenshot({ path: join(capture, 'office.png') })
    await page.emulateMedia({ colorScheme: 'dark' })
    await pause(1300)
    await page.screenshot({ path: join(capture, 'night.png') })
  }
  await pick(2)
  await page
    .locator('.deskTask')
    .getByText(/Show the vote/)
    .waitFor()
  await pause(1600)
  await desk('Echo').click()
  await page
    .locator('.deskLog')
    .getByText(/git status --short/)
    .waitFor()
  assert(!/git diff/.test(await page.locator('.deskLog').innerText()))
  await pause(1700)
  await page.emulateMedia({ colorScheme: 'light' })
  await page.locator('.teamOffice').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await pause(1000)
  writeFileSync(join(work, 'finish-Verify'), '')
  await waitForState('Lens', 'Idle')
  await waitForState('Echo', 'Working')
  assert.equal(await page.locator('.deskButton[data-busy=true]').count(), 1)
  await pause(1850)
  writeFileSync(join(work, 'finish-Accessibility'), '')
  await waitForState('Echo', 'Approval · 2 runs')
  await waitForState('Lens', 'Approval · 2 runs')
  await pick(2)
  await pause(1800)
  await page.locator('.deskTask button').click()
  await page.waitForURL(
    (url) => url.pathname === '/runs/' + second.id && url.searchParams.get('factory') === id,
  )
  await page.locator('.fullRun').waitFor()
  if (capture) console.log('Full run reached after', (Date.now() - started) / 1000, 'seconds')
  assert.notEqual(first.id, second.id)
  await pause(2500)
  await page.goBack()
  await waitForState('Echo', 'Approval · 2 runs')
  await desk('Echo').click()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: 'light' })
  await desk('Echo').scrollIntoViewIfNeeded()
  if (capture) await page.screenshot({ path: join(capture, 'mobile.png') })
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.setViewportSize(size)

  const next = await api(id)
  next.config.agents.find((a) => a.name === 'Echo').name = 'Robin'
  await api(id + '/config', { version: next.version, name: next.name, config: next.config }, 'PUT')
  await waitForState('Robin', 'Idle')
  await page.getByRole('button', { name: 'Next floor' }).click()
  await waitForState('Echo', 'Approval · 2 runs')
  await desk('Echo').click()
  await page
    .locator('.deskIdentity')
    .getByText(/Earlier blueprint/)
    .waitFor()
  await page.getByRole('button', { name: 'Team office', exact: true }).click()
  await page.locator('.deskButton').first().waitFor({ state: 'hidden' })
  assert.deepEqual(errors, [])
  await context.close()
  console.log(
    'Office passed: concurrent worktrees, live per-agent events, independent parallel completion, gates, mobile and run navigation.',
  )
} catch (e) {
  const page = browser?.contexts()[0]?.pages()[0]
  if (page) console.error((await page.locator('body').innerText()).slice(-900))
  throw e
} finally {
  await browser?.close()
  server.kill()
  if (!server.signalCode && server.exitCode == null) await once(server, 'exit')
  rmSync(work, { recursive: true, force: true })
}
