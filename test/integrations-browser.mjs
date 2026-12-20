import { vault } from '../server/providers.js'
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
let browser, child, url, project
async function start() {
  child = spawn(
    process.execPath,
    ['--import', resolve('test/provider-fixtures.mjs'), entry, '--no-open'],
    {
      cwd,
      env: {
        ...process.env,
        PATH: base + ':' + process.env.PATH,
        FOUNDRY_CODEX: resolve('test/fake-codex'),
        FOUNDRY_CLAUDE: resolve('test/fake-claude'),
      },
      stdio: ['ignore', 'ignore', 'inherit'],
    },
  )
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
  *repos/example/sample/labels*) echo '[{"name":"bug"},{"name":"help wanted"}]' ;;
  *repos/example/sample/issues/45/events*) cat "${file}.events" ;;
  *repos/example/sample/issues*) cat "${file}" ;;
  *) echo tester ;;
esac
`,
    { mode: 0o700 },
  )
  writeFileSync(
    join(base, 'acli'),
    `#!/bin/sh
case "$*" in
 *auth*) echo "Site: sample.atlassian.net" ;;
 *"project list"*) echo '[{"name":"Test","key":"TT"}]' ;;
 *) if test -f after; then echo '[{"key":"TT-1","fields":{"summary":"Fix it","status":{"name":"Ready"}}}]'; else echo '[]'; fi ;;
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
  project = await api(id)
  const rules = ['Linear', 'Jira', 'Slack']
  const row = (kind) => page.locator('.connections .row').filter({ hasText: kind })
  for (const kind of rules) {
    await page.goto(url + '/settings')
    await row(kind).click()
    if (kind === 'Linear') await dialog.getByLabel('Linear API key').fill('secret-fixture')
    if (kind === 'Slack') {
      await dialog.getByLabel('Bot token').fill('xoxb-secret-fixture')
      await dialog.getByLabel('App-level token').fill('xapp-secret-fixture')
    }
    await button('Verify and connect').click()
    await dialog.waitFor({ state: 'hidden' })
    await row(kind).click()
    await button('Test connection').click()
    await dialog.getByText(/Verified ·/).waitFor()
    await button('Close').click()
    await page.goto(url + '/automations')
    await button('New automation').click()
    await dialog.getByLabel('Name', { exact: true }).fill(kind + ' sample')
    await dialog.getByLabel('Trigger', { exact: true }).selectOption('local' + kind)
    if (kind === 'Linear') {
      await dialog.getByLabel('Team', { exact: true }).selectOption('triage')
      await dialog.getByLabel('When status becomes').selectOption('ready')
      await dialog.getByLabel('Add Linear label').selectOption({ label: 'Build' })
      await dialog.getByLabel('Remove label Build').waitFor()
      await dialog.getByText('Post status updates on the issue').click()
      await dialog.getByText('Manage runs from Linear comments').click()
      await dialog.getByLabel('Add Linear reviewer').selectOption({ label: 'Sam' })
      await dialog.getByLabel('Remove reviewer Sam').waitFor()
      await page.setViewportSize({ width: 390, height: 844 })
      assert(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth))
      await dialog.getByText('Post status updates on the issue').click()
      await dialog.getByLabel('Add Linear reviewer').waitFor({ state: 'hidden' })
      await dialog.getByText('Post status updates on the issue').click()
      await dialog.getByText('Manage runs from Linear comments').click()
      await dialog.getByLabel('Add Linear reviewer').selectOption({ label: 'Sam' })
    }
    if (kind === 'Jira') {
      await dialog.getByLabel('Project', { exact: true }).selectOption('TT')
      await dialog.getByLabel('When status becomes').fill('Ready')
    }
    if (kind === 'Slack') await dialog.getByLabel('Channel').selectOption('C123')
    console.log('Testing', kind)
    await button('Test automation').click()
    await dialog.getByText(/No runs created|Channel access verified/).waitFor()
    await page.setViewportSize({ width: 390, height: 844 })
    assert(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth))
    await button('Save changes').click()
    await page
      .locator('.pollRow')
      .getByText(kind + ' sample')
      .waitFor()
    await page.setViewportSize({ width: 1100, height: 850 })
    assert.equal((await api(id)).runs.length, 0)
  }
  await stop()
  await start()
  writeFileSync(join(cwd, 'after'), '')
  await page.goto(url + '/automations')
  for (const kind of ['Linear', 'Jira']) {
    await page
      .locator('.pollRow')
      .filter({ hasText: kind + ' sample' })
      .getByRole('button', { name: 'Check now' })
      .click()
    await page
      .locator('.triggerLog')
      .getByText(kind + ' sample')
      .first()
      .waitFor()
  }
  for (let i = 0; i < 40 && (await api(id)).runs.length < 3; i++) await delay(200)
  await page
    .locator('.triggerLog')
    .getByText(/Linear · decision/)
    .first()
    .waitFor()
  const result = await api(id)
  const linear = result.automations.find((a) => a.kind === 'Linear')
  assert.equal(linear.conversation, true)
  assert.deepEqual(linear.linearLabels, ['2234a7d1-190e-4c4b-9fcd-be2568191a11'])
  assert.deepEqual(linear.linearReviewers, ['7ae05741-2f78-4104-a7c5-a00734452237'])
  assert.deepEqual(result.runs.map((r) => r.source).sort(), rules.sort())
  assert(result.runs.every((r) => r.intake && r.status === 'Waiting' && !r.worktree))
  assert(!JSON.stringify(result).includes('secret-fixture'))
  for (const kind of rules) {
    await page.goto(url + '/settings')
    await row(kind).click()
    page.once('dialog', (d) => d.accept())
    await button('Disconnect').click()
    await dialog.waitFor({ state: 'hidden' })
  }
  assert((await api(id)).automations.every((a) => !a.enabled))
  assert.deepEqual(errors, [])
  console.log(
    'Three fixture connections, previews, saved rules, restart, polling, socket intake, approval gates and disconnect passed.',
  )
} finally {
  await browser?.close()
  await stop()
  if (project) for (const kind of ['Linear', 'Slack']) await vault(project, kind).remove()
  rmSync(base, { recursive: true, force: true })
}
