import { chromium } from 'playwright'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
const work = mkdtempSync(join(tmpdir(), 'foundry-browser-'))
const port = 30000 + Math.floor(Math.random() * 20000)
const server = spawn(process.execPath, ['server/index.js'], {
  env: {
    ...process.env,
    PORT: String(port),
    FOUNDRY_WORKER_IMAGE: 'foundry-absent:test',
    FOUNDRY_HOME: work,
    FOUNDRY_CODEX: resolve('test/fake-codex'),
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
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  const button = (name) => page.getByRole('button', { name, exact: true })
  const click = (name) => button(name).click()
  const dialog = page.getByRole('dialog')
  const wait = (text) => dialog.getByText(text, { exact: true }).first().waitFor({ timeout: 15000 })
  await page.goto('http://127.0.0.1:' + port)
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
  await click('New factory')
  await dialog.getByLabel('Starting pipeline').selectOption('standard')
  await dialog.getByLabel('Factory name').fill('CLI check')
  await dialog.getByLabel('Local Git repository').fill(repo)
  await dialog.getByLabel('Coding CLI').selectOption('claude')
  await click('Create factory')
  await click('New run')
  await dialog.getByLabel('Coding CLI').selectOption('codex')
  await dialog.locator('textarea').fill('inbox fixture')
  await click('Start run')
  await wait('Needs answers')
  assert.equal(await button('Approve').count(), 0)
  await click('Close')
  await page.locator('.nav').filter({ hasText: 'Inbox' }).click()
  await click('Copy only')
  assert.ok(await button('Send answers').isDisabled())
  await page.getByText('1 of 2 replies ready').waitFor()
  await page.getByRole('button', { name: /^Failures/ }).click()
  await page.getByRole('button', { name: /^All/ }).click()
  const scope = page.getByLabel('Answer to Which scope?')
  assert.equal(await scope.inputValue(), 'Copy only')
  await click('New run')
  await dialog.getByLabel('Coding CLI').selectOption('codex')
  await dialog.locator('textarea').fill('inbox fixture two')
  await click('Start run')
  await wait('Needs answers')
  await click('Close')
  const threads = page.getByRole('navigation', { name: 'Run threads' })
  await threads.getByText('inbox fixture two').waitFor()
  assert.equal(await scope.inputValue(), 'Copy only')
  await page.screenshot({path:'list.png'})
  await threads.getByText('inbox fixture two').click()
  assert.equal(await scope.inputValue(), '')
  await click('Redesign')
  await page.setViewportSize({ width: 390, height: 844 })
  const picker = page.getByLabel('Run thread', { exact: true })
  const second = await picker.inputValue()
  const first = await picker
    .locator('option')
    .evaluateAll((items, id) => items.find((o) => o.value !== id).value, second)
  await picker.selectOption(first)
  assert.equal(await scope.inputValue(), 'Copy only')
  await picker.selectOption(second)
  assert.equal(await scope.inputValue(), 'Redesign')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await click('Open run')
  await click('Cancel run')
  await wait('Cancelled')
  await click('Close')
  assert.equal(await scope.inputValue(), 'Copy only')
  console.log('Verified isolated inbox drafts across filters, incoming threads and mobile selection')
  await page.getByLabel('Answer to What stays?').fill('Keep the original heading')
  await page.setViewportSize({ width: 390, height: 844 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.setViewportSize({ width: 1280, height: 900 })
  await click('Send answers')
  await button('Review').waitFor({ timeout: 15000 })
  const history = page.getByRole('region', { name: 'Earlier messages' })
  await history.getByText('Copy only', { exact: true }).waitFor()
  await history.getByText('Keep the original heading', { exact: true }).waitFor()
  await page.screenshot({path:'answers.png'})
  await click('Review')
  await wait('Spec approval')
  await wait('Keep the original heading')
  await click('Cancel run')
  await wait('Cancelled')
  await click('Close')
  await page.getByRole('button', { name: /^Answered/ }).click()
  await page.getByText('inbox fixture', { exact: true }).waitFor()
  await history.getByText('Keep the original heading', { exact: true }).waitFor()
  assert.deepEqual(
    errors.filter((x) => !x.includes('401')),
    [],
  )

  console.log('Verified all mobile pages')
} catch (e) {
  const p = browser?.contexts()[0]?.pages()[0]
  console.error(
    (await p?.locator('body').innerText())?.slice(-520).replace(/[a-f0-9]{64}/g, '[redacted]'),
  )
  throw e
} finally {
  await browser?.close()
  server.kill()
  if (!server.signalCode && server.exitCode == null) await once(server, 'exit')
  rmSync(work, { recursive: true, force: true })
}
