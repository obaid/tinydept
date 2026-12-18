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
  await click('Runner online')
  await wait('Using ChatGPT on this machine.')
  await wait('Using Claude Max on this machine.')
  await click('Check again')
  await wait('Sign-ins refreshed')
  await click('Close')
  await click('New run')
  await dialog.locator('textarea').fill('Build navigation test')
  await click('Start run')
  await wait('Spec approval')
  await click('Approve')
  await wait('Verify + Accessibility approval')
  await click('Approve')
  await wait('Completed')
  await dialog.getByText('Outcome and follow-up', { exact: true }).click()
  await dialog.getByLabel('Evidence').fill('Navigation needs another keyboard check')
  await click('Record outcome')
  await click('Draft follow-up task')
  assert.match(
    await dialog.locator('textarea').inputValue(),
    /Follow up on run #1.*Build navigation test\nLocal verification · Navigation needs another keyboard check/,
  )
  await click('Close')
  console.log('Completed the approval loop')
  await click('Runs')
  await page.getByPlaceholder('Search runs…').fill('Build navigation test')
  await page.locator('button.runrow').first().click()
  await wait('Completed')
  await click('Close')
  await click('Blueprint')
  await click('Workspace loops')
  await dialog.getByLabel('Loop name').fill('Web team')
  await click('Save loop')
  await click('Make Web team default')
  await dialog.getByText('New factories will start with Web team').waitFor()
  await click('Close')
  await page.locator('.switch').click()
  await click('New factory')
  assert.equal(
    await dialog.getByLabel('Starting pipeline').locator('option:checked').innerText(),
    'Web team · Workspace default',
  )
  await click('Close')
  await click('Definition')
  await click('Save changes')
  await click('Agents')
  await page.locator('.row').first().click()
  await dialog.getByLabel('Coding CLI').selectOption('claude')
  await click('Save changes')
  await page.locator('.row').first().getByText('Claude Code').waitFor()
  await click('Automations')
  await click('New automation')
  await dialog.getByLabel('Name', { exact: true }).fill('Test hook')
  await click('Save changes')
  await wait('Copy authenticated curl request')
  await click('Close')
  await click('Scorers')
  await click('New scorer')
  await dialog.getByLabel('Name', { exact: true }).fill('New judge')
  await dialog.locator('textarea').fill('Evaluate tests.')
  await click('Save changes')
  await click('Benchmarks')
  await click('New benchmark')
  await click('Run benchmark')
  await wait('Completed')
  await click('Close')
  console.log('Edited definitions, saved a trigger and scorer, replayed a task')
  for (const name of [
    'Overview',
    'Runs',
    'Inbox',
    'Activity',
    'Skills',
    'Blueprint',
    'Agents',
    'Automations',
    'Metrics',
    'Scorers',
    'Benchmarks',
    'Settings',
  ]) {
    await page.setViewportSize({ width: 390, height: 844 })
    await click('Toggle navigation')
    await page.locator('.nav').filter({ hasText: name }).click()
    await page.getByRole('heading', { name, exact: true }).first().waitFor()
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      name + ' overflows',
    )
  }
  await page.setViewportSize({ width: 1280, height: 900 })
  await click('New factory')
  await dialog.getByLabel('Starting pipeline').selectOption('standard')
  await dialog.getByLabel('Factory name').fill('CLI check')
  await dialog.getByLabel('Local Git repository').fill(repo)
  await dialog.getByLabel('Coding CLI').selectOption('claude')
  await click('Create factory')
  await click('New run')
  await dialog.getByText('Uses Claude Max.', { exact: false }).waitFor()
  await dialog.getByLabel('Coding CLI').selectOption('codex')
  await dialog.getByText('Uses ChatGPT.', { exact: false }).waitFor()
  await dialog.locator('textarea').fill('Browser override test')
  await click('Start run')
  await wait('Spec approval')
  await click('Cancel run')
  await wait('Cancelled')
  await click('Close')
  await click('New run')
  await dialog.getByText('Uses Claude Max.', { exact: false }).waitFor()
  await click('Close')
  console.log('Verified CLI sign-ins, factory selection and one-run override')
  await click('New run')
  await dialog.locator('textarea').fill('Dependent website task')
  await click('Add blocker')
  await dialog.getByLabel('Wait for run', { exact: true }).selectOption('1')
  await dialog.getByLabel('Blocker reason').fill('Wait for the shared layout')
  await click('Set blocker')
  await click('Start run')
  await wait('Blocked')
  await wait('Wait for the shared layout')
  await click('Close')
  await page.locator('.nav').filter({ hasText: 'Inbox' }).click()
  await click('Manage blockers')
  await page.setViewportSize({ width: 390, height: 844 })
  await wait('Blocked')
  assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth))
  await page.setViewportSize({ width: 1280, height: 900 })
  page.once('dialog', (d) => d.accept())
  await click('Clear blocker #1')
  await wait('Spec approval')
  await click('Cancel run')
  await wait('Cancelled')
  await click('Close')
  console.log('Verified manual blockers, inbox and release on a mobile-size run drawer')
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
  await page.getByLabel('Answer to What stays?').fill('Keep the original heading')
  await page.setViewportSize({ width: 390, height: 844 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.setViewportSize({ width: 1280, height: 900 })
  await click('Send answers')
  await button('Review').waitFor({ timeout: 15000 })
  await click('Review')
  await wait('Spec approval')
  await wait('Keep the original heading')
  await click('Cancel run')
  await wait('Cancelled')
  await click('Close')
  await page.getByRole('button', { name: /^Answered/ }).click()
  await page.getByText('inbox fixture', { exact: true }).waitFor()
  await click('Settings')
  const limit = page.getByLabel('Concurrent runs per factory', { exact: true })
  assert.equal(await limit.inputValue(), '2')
  await limit.selectOption('3')
  await click('Save changes')
  await page.getByText('Factory settings saved').waitFor()
  await page.reload()
  assert.equal(await limit.inputValue(), '3')
  console.log('Verified mobile questions, answers, gates, history and per-factory run settings')
  await click('Skills')
  await page.getByLabel('Team name').fill('Web QA')
  await click('Add skill')
  await page.getByLabel('Skill name').fill('Test skill')
  await page.getByLabel('Skill instructions').fill('Use fixture instructions.')
  await page.locator('.teamgrid section').last().locator('.bindings').first().getByText('Triage').click()
  await click('Save changes')
  await page.getByText('Factory settings saved').waitFor()
  await page.reload()
  await page.getByLabel('Skill name').waitFor()
  assert.equal(await page.getByLabel('Team name').inputValue(), 'Web QA')
  assert.equal(await page.getByLabel('Skill name').inputValue(), 'Test skill')
  await click('Runs')
  await click('New run')
  await dialog.getByText('Queue multiple tasks').click()
  await dialog.locator('textarea').fill('Task alpha\nTask beta')
  await click('Queue 2 tasks')
  await page.getByText('Task beta', { exact: true }).waitFor()
  await click('Activity')
  await page.getByLabel('Event type').selectOption('auth')
  await page.locator('.eventkind.auth').first().waitFor({ timeout: 12000 })
  const download = page.waitForEvent('download')
  await click('Export JSON')
  assert.equal((await download).suggestedFilename(), 'foundry-activity.json')
  await page.locator('.event').first().click()
  await dialog.locator('.proof').waitFor()
  await click('Close')
  console.log('Verified team configuration, batch, activity filter, export and proof')

  await click('Blueprint')
  await click('Add stage')
  await dialog.getByLabel('Stage name').fill('Security review')
  await dialog.getByLabel('Agent name').fill('Inspector')
  await dialog.getByLabel('Instructions').fill('Inspect the patch')
  await click('Create stage')
  await click('Move Security review up')
  await page.getByText('Factory settings saved').waitFor()
  await page.locator('.stageRow button.row').nth(4).filter({ hasText: 'Inspector' }).click()
  await dialog.getByLabel('Stage name').fill('QA')
  await dialog.getByText('Run in parallel with Review').click()
  await click('Save changes')
  await page.locator('.machine').filter({ hasText: 'QA' }).waitFor()
  await page.locator('.connector.together').waitFor()
  await click('New run')
  await dialog.getByText('Review + QA *', { exact: true }).waitFor()
  await click('Close')
  await click('Skills')
  await page.locator('input[type=file]').setInputFiles({
    name: 'SKILL.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('---\nname: Focus\n---\nUse keyboard.'),
  })
  await page.locator('.teamgrid .skill').nth(1).getByText('QA', { exact: true }).click()
  await click('Add server')
  await page.getByLabel('Transport').selectOption('stdio')
  await page.getByLabel('Server name').fill('Context')
  await page.getByLabel('Absolute executable path').fill(process.execPath)
  await page.getByLabel('Arguments · one per line').fill(resolve('test/mcp.mjs'))
  await click('Register server')
  await click('Discover tools')
  await click('project_context')
  await page.getByLabel('Arguments · JSON object').fill('{"project":"test"}')
  await click('Save changes')
  await page.getByText('Factory settings saved').waitFor()
  await page.reload()
  await page.getByLabel('Arguments · JSON object').waitFor()
  await page.getByLabel('Tool access').selectOption('agent')
  await click('Save changes')
  await page.getByText('Factory settings saved').waitFor()
  await page.reload()
  assert.equal(await page.getByLabel('Tool access').inputValue(), 'agent')
  assert.equal(await page.getByLabel('Skill name').nth(1).inputValue(), 'Focus')
  await page.locator('.switch').click()
  await click('Workspaces')
  await click('New workspace')
  await dialog.getByText('Docker isolation', { exact: true }).waitFor()
  await dialog.getByLabel('Workspace name').fill('Support')
  await click('Create workspace')
  await page.getByRole('heading', { name: 'Support' }).waitFor()
  await click('New factory')
  await dialog.getByLabel('Factory name').fill('Analysis')
  await dialog.getByLabel('Local Git repository').fill(repo)
  await dialog.getByLabel('Starting pipeline').selectOption('minimal')
  await click('Create factory')
  await page.locator('.machine').filter({ hasText: 'Analyze' }).waitFor()
  assert.equal(await page.locator('.machine').count(), 1)
  await click('New run')
  await dialog.locator('textarea').fill('Review playback controls')
  await click('Check sign-ins')
  await wait('Isolated Docker profile')
  await click('Back to task')
  assert.equal(await dialog.locator('textarea').inputValue(), 'Review playback controls')
  await click('Close')
  await page.locator('.switch').click()
  await click('Workspaces')
  await dialog.getByText('Personal', { exact: true }).click()
  await page.locator('.switch').waitFor()
  console.log('Verified custom stages, Markdown skills, MCP discovery, workspace creation and switching')
  await page.locator('.switch').click()
  await click('Workspaces')
  await click('Enable sign-in')
  const owner = await dialog.locator('code').innerText()
  await dialog.getByText('I saved my owner key').click()
  await click('Require sign-in')
  await page.locator('input[type=password]').fill(owner)
  await click('Sign in')
  await page.locator('.switch').click()
  await click('Workspaces')
  await dialog.getByLabel('Member name').fill('QA viewer')
  await click('Issue workspace key')
  await dialog.getByText('Save this key privately. It is shown once.').waitFor()
  console.log('Verified owner activation and key issuance')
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
