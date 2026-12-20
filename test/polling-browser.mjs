import { chromium } from 'playwright'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'

const base = mkdtempSync(join(tmpdir(), 'foundry-poll-'))
const cwd = join(base, 'project')
const entry = process.argv[2] || resolve('bin/foundry.js')
const instance = join(cwd, '.tinydept/.local/instance.json')
const file = join(base, 'issues.json')
const git = (...args) => execFileSync('git', args, { cwd })
let browser, child, url
async function start() {
  child = spawn(process.execPath, [entry, '--no-open'], {
    cwd,
    env: {
      ...process.env,
      PATH: base + ':' + process.env.PATH,
      FOUNDRY_CODEX: resolve('test/fake-codex'),
      FOUNDRY_CLAUDE: resolve('test/fake-claude'),
    },
    stdio: ['ignore', 'ignore', 'inherit'],
  })
  for (let i = 0; i < 150 && !existsSync(instance); i++) await delay(100)
  const marker = JSON.parse(readFileSync(instance))
  assert.equal(child.pid, marker.pid)
  url = 'http://127.0.0.1:' + marker.port
}
async function stop() {
  if (child && child.exitCode === null && !child.signalCode) {
    child.kill()
    await once(child, 'exit')
  }
}
async function api(path, body, expected = 200) {
  const r = await fetch(url + '/api/' + path, {
    headers: { 'X-Foundry': '1', 'Content-Type': 'application/json' },
    method: body ? 'POST' : 'GET',
    body: body && JSON.stringify(body),
  })
  assert.equal(r.status, expected)
  return r.json()
}
try {
  execFileSync('git', ['init', '-q', '-b', 'main', cwd])
  git(
    '-c',
    'user.name=Test',
    '-c',
    'user.email=test@example.invalid',
    'commit',
    '-qm',
    'Start',
    '--allow-empty',
  )
  git('remote', 'add', 'origin', 'https://github.com/example/sample.git')
  writeFileSync(file, '[]')
  writeFileSync(
    join(base, 'gh'),
    `#!/bin/sh
case "$*" in
  *"github.com user") echo '{"login":"tester","id":123}' ;;
  *repos/example/sample/labels*) echo '[{"name":"bug"},{"name":"help wanted"}]' ;;
  *repos/example/sample/issues/45/events*) cat "${file}.events" ;;
  *repos/example/sample/issues*) cat "${file}" ;;
  *) echo tester ;;
esac
`,
    { mode: 0o700 },
  )
  await start()
  const { id } = await api('project/setup', {
    name: 'Test',
    initialize: true,
    cli: 'codex',
    template: 'standard',
    spec: false,
    review: false,
    delivery: 'patch',
  })
  browser = await chromium.launch({
    channel: existsSync(chromium.executablePath()) ? undefined : 'chrome',
  })
  const page = await browser.newPage({ viewport: { width: 1100, height: 850 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(9000)
  const button = (name) => page.getByRole('button', { name, exact: true })
  const dialog = page.getByRole('dialog')
  await page.goto(url + '/automations')
  const help = page.getByRole('link', { name: 'Setup guide' })
  await help.waitFor()
  assert.equal(await help.getAttribute('href'), '/docs/automations')
  await button('New automation').click()
  await dialog.getByLabel('Trigger', { exact: true }).selectOption('poll')
  await dialog.getByText('example/sample').waitFor()
  assert.equal(await dialog.getByText('Signing secret environment variable').count(), 0)
  await dialog.getByLabel('Check for issues', { exact: true }).selectOption('5')
  await button('Save changes').click()
  await page.locator('.pollRow').getByText('Connected').waitFor()
  const a = (await api(id)).automations[0]
  assert.equal(a.pollMinutes, 5)
  assert(!a.githubLabels)
  for (const githubLabels of [[], [' '], ['a', 'A'], 'bug']) {
    await api(id + '/automations', { ...a, githubLabels }, 400)
  }
  await api(
    id + '/automations',
    { ...a, kind: 'Webhook', pollMinutes: undefined, githubLabels: ['bug'] },
    400,
  )
  assert(!a.secretRef)
  await api(id + '/automations', { ...a, id: undefined }, 400)
  await api(id + '/automations', { ...a, scope: 'other/repository' }, 400)
  await api(id + '/automations', { ...a, pollMinutes: 0 }, 400)
  await page.setViewportSize({ width: 390, height: 812 })
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.locator('.pollRow .row').click()
  await dialog.getByText('Enabled', { exact: true }).click()
  const issues = dialog.getByLabel('Issues to pick up')
  assert.equal(await issues.inputValue(), 'all')
  await issues.selectOption('labels')
  assert(await button('Save changes').isDisabled())
  await button('Select label bug').click()
  const query = dialog.getByLabel('GitHub label')
  await query.fill('BUG')
  assert(await button('Add').isDisabled())
  await query.fill('help')
  await button('Select label help wanted').click()
  await query.fill('team: mobile')
  await query.press('Enter')
  await button('Remove label team: mobile').click()
  assert(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth))
  await button('Save changes').click()
  await page.locator('.pollRow').getByText('Paused').waitFor()
  await page.locator('.pollRow').getByText('Any label · bug / help wanted').waitFor()
  await api(id + '/automations/' + a.id + '/check', {}, 400)
  await page.locator('.pollRow .row').click()
  assert.equal(await issues.inputValue(), 'labels')
  await dialog.getByText('Enabled', { exact: true }).click()
  await button('Save changes').click()
  await page.locator('.pollRow').getByText('Connected').waitFor()
  const issue = {
    number: 42,
    created_at: new Date().toISOString(),
    repository_url: 'https://api.github.com/repos/example/sample',
    title: 'Check polling',
    body: 'Inbox fixture',
    state: 'open',
  }
  const old = { ...issue, number: 45, created_at: '2020-01-01T00:00:00Z', labels: ['bug'] }
  const labeled = { ...issue, labels: [{ name: 'Help Wanted' }] }
  writeFileSync(
    file + '.events',
    JSON.stringify([{ event: 'labeled', label: { name: 'bug' }, created_at: old.created_at }]),
  )
  writeFileSync(
    file,
    JSON.stringify([
      labeled,
      { ...labeled, number: 43, pull_request: {} },
      { ...issue, number: 44 },
      old,
    ]),
  )
  await button('Check now').click()
  await page.getByText('1 issue sent to Inbox').waitFor()
  const [run] = (await api(id)).runs
  assert(run.intake && !run.worktree && run.status === 'Waiting')
  await page.goto(url + '/inbox?filter=Approvals&thread=' + run.id)
  await page.getByText('Intake approval', { exact: true }).first().waitFor()
  await stop()
  await start()
  const result = await api(id + '/automations/' + a.id + '/check', {})
  assert.equal(result.received, 0)
  const restarted = await api(id)
  assert.equal(restarted.runs.length, 1)
  assert.deepEqual(restarted.automations[0].githubLabels, ['bug', 'help wanted'])
  writeFileSync(
    file + '.events',
    JSON.stringify([{ event: 'labeled', label: { name: 'bug' }, created_at: new Date().toISOString() }]),
  )
  assert.equal((await api(id + '/automations/' + a.id + '/check', {})).received, 1)
  assert.equal((await api(id + '/automations/' + a.id + '/check', {})).received, 0)
  await page.goto(url + '/automations')
  await page.locator('.pollRow .row').click()
  await issues.selectOption('all')
  await button('Save changes').click()
  await page.locator('.pollRow').getByText('All issues').waitFor()
  assert.equal((await api(id + '/automations/' + a.id + '/check', {})).received, 0)
  await api(id + '/integrations/GitHub', { action: 'connect' })
  await page.goto(url + '/automations')
  await page.locator('.pollRow .row').click()
  await dialog.getByText('Post status updates on the issue').click()
  await dialog.getByText('Manage runs from GitHub comments').click()
  await dialog.getByText('Only the connected operator can give commands.', { exact: false }).waitFor()
  await dialog.getByText('Also accept commands from repository writers').click()
  assert(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth))
  await button('Save changes').click()
  await page.getByText('GitHub conversations · Repository writers').waitFor()
  const updated = await api(id)
  assert.equal(updated.automations[0].conversation, true)
  assert.equal(updated.automations[0].teamCommands, true)
  for (const item of updated.runs)
    assert.equal((await api(id + '/runs/' + item.id)).issueThread, undefined)
  await api(id + '/automations', { ...updated.automations[0], updates: false }, 400)
  await api(id + '/automations', { ...updated.automations[0], conversation: false }, 400)
  await page.locator('.pollRow .row').click()
  await dialog.getByText('Post status updates on the issue').click()
  await button('Save changes').click()
  await dialog.waitFor({ state: 'hidden' })
  assert(!(await api(id)).automations[0].conversation)
  assert.deepEqual(errors, [])
  console.log(
    'Passed project polling UI, scope, pause/resume, Inbox approval and restart deduplication.',
  )
} finally {
  await browser?.close()
  await stop()
  rmSync(base, { recursive: true, force: true })
}
