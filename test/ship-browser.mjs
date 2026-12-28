import { chromium } from 'playwright'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, writeFileSync, readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
const work = mkdtempSync(join(tmpdir(), 'foundry-browser-'))
const port = 30000 + Math.floor(Math.random() * 20000)
const bare = join(work, 'remote.git')
const conf = join(work, 'gitconfig')
execFileSync('git', ['init', '--bare', '-q', bare])
mkdirSync(join(work, 'bin'))
writeFileSync(join(work, 'bin', 'gh'), readFileSync(resolve('test/fake-github.cjs')), { mode: 0o700 })
for (const [k, v] of [
  ['url.file://' + bare + '.insteadOf', 'https://github.com/example/project.git'],
  ['user.name', 'Test'],
  ['user.email', 'test@example.invalid'],
])
  execFileSync('git', ['config', '--file', conf, k, v])
const server = spawn(process.execPath, ['server/index.js'], {
  env: {
    ...process.env,
    PORT: String(port),
    PATH: join(work, 'bin') + ':' + process.env.PATH,
    GIT_CONFIG_GLOBAL: conf,
    GIT_ALLOW_PROTOCOL: 'file',
    GH_HOST: 'localhost',
    GH_TOKEN: 'fixture',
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
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 })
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
  execFileSync('git', ['remote', 'add', 'origin', 'https://github.com/example/project.git'], {
    cwd: repo,
  })
  page.on('dialog', async (d) => d.accept())
  const take = async (key, el) => {
    if (el) await el.scrollIntoViewIfNeeded()
    if (!process.env.SHIP_CAPTURE) return
    await page.waitForTimeout(400)
    await page.screenshot({ path: join(process.env.SHIP_CAPTURE, key + '.png') })
  }
  await click('New factory')
  await dialog.getByLabel('Factory name').fill('Local delivery test')
  await dialog.getByLabel('Local Git repository').fill(repo)
  await click('Create factory')
  await click('New run')
  await dialog.locator('textarea').fill('Verify the release flow in a test repository')
  await click('Create run')
  await wait('Spec approval')
  await click('Approve')
  await wait('Verify + Accessibility approval')
  await take('opt-in', button('Approve and create draft PR'))
  await click('Close')
  await click('New run')
  await dialog.locator('textarea').fill('Follow-up that needs the first PR')
  await click('Add blocker')
  await dialog.getByLabel('Wait for run', { exact: true }).selectOption('1')
  await dialog.getByLabel('Blocker reason').fill('Requires the first patch')
  await dialog.getByLabel('Release condition').selectOption('merged')
  await click('Set blocker')
  await click('Create run')
  await wait('Blocked')
  await click('Close')
  await page.locator('.nav').filter({ hasText: 'Inbox' }).click()
  await page.getByRole('button', { name: /^For you\s*1/ }).waitFor()
  await page
    .locator('.decision')
    .getByText(/#2 · Follow-up/)
    .waitFor()
  await page.getByRole('button', { name: /^All\s*2/ }).click()
  await page.getByRole('button', { name: /Run #2 .*Follow-up that needs/ }).click()
  await click('Review blocking run')
  await wait('Run #2 needs this PR to merge')
  const draft = button('Approve and create draft PR')
  assert.match(await draft.getAttribute('class'), /\bprimary\b/)
  assert.doesNotMatch(await button('Approve without PR').getAttribute('class'), /\bprimary\b/)
  await draft.click()
  await wait('Approve and mark ready')
  await click('Close')
  await page.getByRole('button', { name: /Run #1 .*Verify the release flow/ }).click()
  await click('Review PR #1')
  await wait('Awaiting your approval')
  await take('approve', button('Approve and mark ready'))
  await click('Approve and mark ready')
  await wait('Approved in Tiny Dept.')
  await take('merge', button('Squash and merge'))
  await click('Squash and merge')
  await wait('Awaiting deployment')
  await dialog.getByLabel('Deployment evidence').fill('Local test deployment · verified example build')
  await take('deployment', button('Confirm production release'))
  await click('Confirm production release')
  await wait('Released')
  await take('released', button('Refresh GitHub'))
  await dialog.getByText('Outcome and follow-up', { exact: true }).click()
  await dialog.getByLabel('Outcome', { exact: true }).selectOption('Regression')
  await dialog
    .getByLabel('Evidence')
    .fill('Test scenario · the play control loses keyboard focus after playback.')
  await take('feedback', button('Record outcome'))
  await click('Record outcome')
  await wait('Draft follow-up task')
  await take('follow', button('Draft follow-up task'))
  await click('Draft follow-up task')
  assert.match(
    await dialog.locator('textarea').inputValue(),
    /example\/project\/pull\/1\nReleased a{40}\nRegression · Test scenario/,
  )
  await take('draft')
  assert.deepEqual(errors, [])
  console.log('Passed isolated dashboard delivery, approval, merge, release evidence and follow-up')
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
