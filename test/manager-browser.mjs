// Exercise the production dashboard and real scheduler without provider credentials.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright'

const root = mkdtempSync(join(tmpdir(), 'td-manager-'))
const repo = join(root, 'project')
const cli = join(root, 'codex.mjs')
const port = String(20000 + Math.floor(Math.random() * 20000))
const url = 'http://127.0.0.1:' + port
let server, browser, page
const errors = []
async function api(path, body) {
  const response = await fetch(url + '/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'X-Foundry': '1', 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  })
  assert.equal(response.status, 200, await response.clone().text())
  return response.json()
}
const button = (name) => page.getByRole('button', { name, exact: true })
const label = (name) => page.getByLabel(name)
const heading = (name) => page.getByRole('heading', { name, exact: true }).waitFor()
async function widths(name) {
  await page.evaluate(() => document.fonts.ready)
  for (const width of [320, 390, 1024, 1360]) {
    await page.setViewportSize({ width, height: 900 })
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth)
    assert.ok(scroll <= width, name + ' overflows ' + width + 'px by ' + (scroll - width) + 'px')
    if (process.env.MANAGER_SCREENSHOTS)
      await page.screenshot({
        path: join(process.env.MANAGER_SCREENSHOTS, name + '-' + width + '.png'),
        animations: 'disabled',
      })
  }
}
async function preview() {
  await button('Preview shift').click()
  await heading('Review your shift')
}
async function start() {
  await button('Start shift').click()
  await page.waitForURL(/\bshift=/)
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
  writeFileSync(
    cli,
    `#!/usr/bin/env node
import fs from 'node:fs'
if(process.argv.includes('--version'))process.exit(0)
if(process.argv.includes('login')){console.error('Logged in using ChatGPT');process.exit(0)}
if(process.argv.includes('models')){console.log(JSON.stringify({models:[{slug:'codex-planner',display_name:'Codex Planner',visibility:'list'}]}));process.exit(0)}
const prompt=fs.readFileSync(0,'utf8')
const task=prompt.match(/^Task: (.+)$/m)?.[1]
let result='Agent output'
if(prompt.includes('shift manager.')) {
  if(!process.argv.includes('read-only'))process.exit(8)
  const {runs}=JSON.parse(prompt.trim().split('\\n').at(-1))
  result={summary:'Resolve the open questions first.',priority:runs.filter(r=>r.state==='eligible').map(r=>r.id),proposals:[]}
} else if(prompt.includes('Current stage: Triage.')) {
  if(task==='Slow work') await new Promise(done=>setTimeout(done,6000))
  result={factoryTriage:{outcome:task,report:'Ready for spec.'}}
} else if(prompt.includes('Current stage: Spec.')&&!prompt.includes('Human decisions for this task:')){
  result={factoryQuestions:[{question:'Which browsers should we test?'}]}
}
const text=typeof result==='string'?result:JSON.stringify(result)
console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text}}))
console.log(JSON.stringify({type:'turn.completed',usage:{input_tokens:500,output_tokens:150}}))`,
    { mode: 0o700 },
  )
  server = spawn(process.execPath, ['server/index.js'], {
    env: {
      HOME: root,
      PATH: process.env.PATH,
      FOUNDRY_HOME: join(root, 'data'),
      PORT: port,
      FOUNDRY_UPDATE_CHECK: '0',
      FOUNDRY_CODEX: cli,
      FOUNDRY_CLAUDE: resolve('test/fake-claude'),
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await once(server.stdout, 'data', { signal: AbortSignal.timeout(10000) })
  const { id } = await api('factories', { name: 'Manager UI', template: 'standard', cli: 'codex', repo })
  browser = await chromium.launch({
    channel:
      process.env.CHROME_CHANNEL || (existsSync(chromium.executablePath()) ? undefined : 'chrome'),
  })
  page = await browser.newPage({ viewport: { width: 1360, height: 900 } })
  page.setDefaultTimeout(12000)
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', (response) => {
    if (response.status() >= 400 && response.url().endsWith('/shifts'))
      errors.push(response.url() + ' ' + response.status())
  })
  await page.goto(url + '/overview')
  await button('Manager').click()
  await heading('Plan a shift')
  assert.ok(await button('Preview shift').isDisabled())
  const goal = label(/What should be ready/)
  const tasks = label(/New tasks/)
  const provider = label('Manager provider')
  await goal.fill('Prepare both navigation fixes for review.')
  await tasks.fill('Keep focus on Back\nKeep focus on Next')
  await widths('plan')
  await preview()
  assert.equal((await api(id)).runs.length, 0)
  await widths('preview')
  await button('Edit plan').click()
  assert.equal(await tasks.inputValue(), 'Keep focus on Back\nKeep focus on Next')
  await preview()
  await start()
  await heading('Atlas · Handoff')
  const first = (await api(id)).shifts[0]
  assert.equal(first.callsUsed, 0)
  assert.equal(first.runs.length, 2)
  assert.equal(first.assessment.shared.length, 1)
  await page.reload()
  await heading('Which browsers should we test?')
  await widths('handoff')
  await label('Shared answer').fill('Safari and Firefox')
  assert.ok(await button('Send to 0 runs').isDisabled())
  await page.getByRole('checkbox', { name: /Keep focus on Back/ }).check()
  await button('Send to 1 run').click()
  await page.getByText(/applied an answer/).waitFor({ state: 'attached' })
  const current = await api(id)
  assert.equal(current.runs.find((r) => r.number === 1).answered, 1)
  assert.equal(current.runs.find((r) => r.number === 2).answered, 0)
  await button('Overview').click()
  await page.getByRole('button', { name: /Shift handoff/ }).click()
  await heading('Atlas · Handoff')
  await button('Plan a shift').click()
  await label('Appearance').selectOption('dark')
  await goal.fill('Read the remaining question and flag any decisions.')
  await page.getByRole('radio', { name: /Observe/ }).check()
  await page.getByRole('checkbox', { name: /Keep focus on Next/ }).check()
  await provider.selectOption('codex')
  await label('Manager model').selectOption('codex-planner')
  await preview()
  await start()
  await heading('Atlas · Handoff')
  await page.getByText('Resolve the open questions first.').first().waitFor()
  await widths('advice')
  const observed = (await api(id)).shifts[0]
  assert.equal(observed.plan.model, 'codex-planner')
  assert.ok(observed.callsUsed > 0)
  assert.equal(await button('Take over').count(), 0)
  await button('Plan a shift').click()
  await goal.fill('Check manual control and protected paths.')
  await page.getByRole('radio', { name: /Coordinate/ }).check()
  await tasks.fill('Slow work\nAdjust components/private/menu.js')
  await label(/Protected paths/).fill('components/private/')
  await preview()
  await page.getByText('Protected work').waitFor()
  await start()
  await button('Pause shift').click()
  await heading('Atlas · Shift paused')
  await button('Resume shift').click()
  await heading('Atlas · Shift active')
  await button('Stop shift').click()
  await button('Confirm stop').click()
  await heading('Atlas · Handoff')
  const parked = (await api(id)).runs.find((r) => r.number === 4)
  assert.ok(parked.shiftHold)
  await button('Runs').click()
  await page.getByRole('button', { name: /Adjust components.*On hold/ }).click()
  await page.getByText('Open Manager to take over this run.', { exact: false }).waitFor()
  assert.equal(await button('Add blocker').count(), 0)
  await button('View shift in Manager').click()
  await page.waitForURL(new RegExp('run=' + parked.id))
  await page.locator('.shiftItem:focus').getByRole('button', { name: 'Take over' }).click()
  await button('Confirm takeover').click()
  await page.getByText('Taken over').waitFor()
  const ended = (await api(id)).shifts[0]
  assert.deepEqual(ended.released, [parked.id])
  assert.ok(ended.journal.some((e) => e.kind === 'pause'))
  assert.ok(ended.journal.some((e) => e.kind === 'resume'))
  assert.ok(ended.journal.some((e) => e.kind === 'takeover'))
  await page.getByText(/Decision journal/).click()
  await widths('stopped')
  await label('Shift history').selectOption(first.id)
  await page.waitForURL(new RegExp(first.id))
  assert.deepEqual(errors, [])
  console.log(
    'Manager UI passed · preview, scope, handoff, shared answers, CLI advice, pause/resume, stop, takeover, history and mobile layout',
  )
} catch (error) {
  if (page) console.error((await page.locator('body').innerText()).slice(-1800), errors)
  throw error
} finally {
  await browser?.close()
  if (server && server.exitCode === null && !server.signalCode) {
    const done = once(server, 'exit')
    server.kill()
    await done
  }
  rmSync(root, { recursive: true, force: true })
}
