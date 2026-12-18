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
  assert.equal(await dialog.getByLabel('Starting pipeline').inputValue(), 'loop')
  await dialog.getByLabel('Factory name').fill('Browser test')
  await dialog.getByLabel('Local Git repository').fill(repo)
  await click('Create factory')
  await click('Agents')
  await page.locator('.row').first().click()
  assert.ok(await dialog.getByLabel('Clarify unclear requests in Inbox').isChecked())
  await dialog.getByLabel('Coding CLI').selectOption('claude')
  await click('Save changes')
  await page.locator('.row').first().getByText('Claude Code').waitFor()
  await click('Runs')
  await click('New run')
  const advanced = dialog.getByText('Advanced options', { exact: true })
  assert.equal(await dialog.getByRole('radio').count(), 0)
  assert.ok(!(await dialog.getByText('Queue multiple tasks').isVisible()))
  assert.equal(await dialog.locator('.route').count(), 0)

  await dialog.locator('textarea').fill('Build navigation test')
  const received=page.waitForResponse(r=>r.url().endsWith('/runs') && r.request().method()==='POST')
  await click('Create run')
  const resp=await received
  assert.equal(resp.request().postDataJSON().cli,undefined)
  const {id}=await resp.json()
  await wait('Spec approval')
  const res=await page.request.get(resp.url()+'/'+id,{headers:{'X-Foundry':'1'}})
  const run=await res.json()
  assert.deepEqual(run.config.agents.slice(0,2).map(a=>a.cli),['claude','codex'])
  assert.deepEqual(run.history.slice(0,2).map(h=>h.cli),['claude','codex'])
  console.log('Default form omitted CLI override. Triage ran with Claude and Spec ran with Codex using fixture CLIs.')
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
