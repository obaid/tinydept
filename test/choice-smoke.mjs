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

  await page.route('**/api/factories*',async route=>{
   const res=await route.fetch()
   const json=await res.json()
   if(json.runners) Object.assign(json.runners.claude,{ready:false,account:null,message:'Account login required'})
   await route.fulfill({response:res,json})
  })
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

  await click('New run')
  await dialog.locator('textarea').fill('Provider choice test')
  const cj=dialog.getByRole('radio',{name:/^Claude Code/})
  const cx=dialog.getByRole('radio',{name:/^Codex ChatGPT Default/})
  assert.ok(await cx.isChecked())
  assert.ok(await button('Start run').isEnabled())
  await cj.check()
  assert.ok(await button('Start run').isDisabled())
  await click('Check sign-ins')
  await click('Back to task')
  assert.equal(await dialog.locator('textarea').inputValue(),'Provider choice test')
  await cx.check()
  assert.ok(await button('Start run').isEnabled())
  console.log('Signed-out choice blocks only its own runs and preserves draft after sign-in settings')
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
