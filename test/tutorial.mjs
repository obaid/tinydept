// Exercise the exact practice repository, prompt and patch commands from the guide.
// Use a disposable home and the test CLI protocol so no provider account is needed.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium } from 'playwright'

const guide = readFileSync('docs/quickstart.md', 'utf8')
const examples = [...guide.matchAll(/^```(?:sh|text)\n([\s\S]*?)\n```/gm)].map((m) => m[1])
assert.equal(examples.length, 5, 'Update the tutorial test for the new set of examples')
const [setup, red, start, task, apply] = examples
const root = realpathSync(mkdtempSync(join(tmpdir(), 'foundry-guide-')))
const env = {
  HOME: root,
  TMPDIR: root + '/',
  PATH: root + ':' + process.env.PATH,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  FOUNDRY_UPDATE_CHECK: '0',
  FOUNDRY_CODEX: resolve('test/fake-codex'),
  FOUNDRY_CLAUDE: resolve('test/fake-claude'),
  GH_CONFIG_DIR: join(root, 'gh-config'),
}
let cli = resolve(process.env.FOUNDRY_DOCS_CLI || 'bin/tinydept.js')
let child, browser, page, repo
const read = (cmd, ...args) =>
  execFileSync(cmd, args, {
    cwd: repo || root,
    env,
    encoding: 'utf8',
    stdio: 'pipe',
    timeout: 20000,
  }).trim()
const run = (...args) => read(process.execPath, cli, ...args)
async function launch() {
  child = spawn(process.execPath, [cli, '--no-open'], {
    cwd: repo,
    env,
    stdio: ['ignore', 'ignore', 'inherit'],
  })
  const instance = join(repo, '.tinydept/.local/instance.json')
  for (let i = 0; i < 160 && !existsSync(instance) && child.exitCode === null; i++) await wait(100)
  assert.ok(existsSync(instance), 'The project dashboard did not start')
  return 'http://127.0.0.1:' + JSON.parse(readFileSync(instance)).port
}
async function stop() {
  if (!child || child.exitCode !== null || child.signalCode) return
  const exited = once(child, 'exit')
  child.kill('SIGINT')
  await exited
}
try {
  mkdirSync(join(root, 'Downloads'))
  writeFileSync(join(root, 'gh'), '#!/bin/sh\nexit 1\n', { mode: 0o700 })
  const folder = read('/bin/bash', '-ec', setup).split('\n').at(-1)
  repo = realpathSync(folder)
  assert.ok(repo.startsWith(root + '/'))
  assert.throws(() => read('/bin/bash', '-ec', red), /ENOENT.*result.txt/)
  assert.equal(start, 'npx tinydept doctor\nnpx tinydept')
  assert.ok(run('doctor').includes(repo))
  const url = await launch()
  assert.throws(() => run('status'), /Finish setup/)
  assert.ok(run('--no-open').includes(url), 'Launch should reuse the existing project')
  browser = await chromium.launch({
    channel:
      process.env.CHROME_CHANNEL || (existsSync(chromium.executablePath()) ? undefined : 'chrome'),
  })
  page = await browser.newPage({ reducedMotion: 'reduce' })
  page.setDefaultTimeout(12000)
  await page.goto(url)
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const next = () => click('Continue')
  await page.getByLabel('Factory name').fill('Practice')
  await next()
  await page.getByLabel('Primary agent').selectOption('codex')
  await next()
  await page.getByRole('button', { name: /Factory loop/ }).click()
  await next()
  await next()
  await page.getByText('Patch only', { exact: true }).waitFor()
  await click('Start factory')
  await page.getByRole('button', { name: 'New run', exact: true }).waitFor()
  assert.match(run('status'), /No runs yet/)
  assert.ok(run('doctor').includes(repo))
  await click('New run')
  const dialog = page.locator('dialog')
  await dialog.locator('textarea').fill(task)
  await click('Create run')
  const gate = (text) => dialog.getByText(text, { exact: true }).first().waitFor({ timeout: 25000 })
  await gate('Spec approval')
  await click('Approve')
  await gate('Verify + Accessibility approval')
  // Exercise an in-place upgrade while the run is still waiting on a human.
  if (process.env.TINYDEPT_UPGRADE_CLI) {
    const route = new URL(page.url())
    await page.goto('about:blank')
    await stop()
    cli = resolve(process.env.TINYDEPT_UPGRADE_CLI)
    await page.goto((await launch()) + route.pathname + route.search)
    await gate('Verify + Accessibility approval')
    assert.match(run('status'), /#1 Waiting Verify \+ Accessibility/)
    console.log('Upgrade preserved the pending approval in the original project.')
  }
  await click('Review changes')
  assert.match(await dialog.getByLabel('File changes', { exact: true }).innerText(), /result\.txt/)
  const pending = page.waitForEvent('download')
  await click('Download patch')
  const download = await pending
  assert.equal(download.suggestedFilename(), 'tinydept-1.patch')
  await download.saveAs(join(root, 'Downloads', download.suggestedFilename()))
  await click('Hide changes')
  await click('Approve')
  await gate('Completed')
  assert.match(run('status'), /#1 Completed/)
  assert.match(run('logs', '1'), /Implement/)
  assert.match(run('worktrees'), /factory-/)
  assert.equal(
    read('git', 'check-ignore', '.tinydept/.local/instance.json'),
    '.tinydept/.local/instance.json',
  )
  assert.ok(!existsSync(join(repo, 'result.txt')))
  await stop()
  assert.match(read('/bin/bash', '-ec', apply), /Check passed/)
  assert.equal(read('git', 'diff', '--cached', '--name-only'), 'result.txt')
  await page.goto((await launch()) + '/runs')
  await page.getByRole('button', { name: 'New run', exact: true }).waitFor()
  assert.match(run('status'), /#1 Completed/)
  assert.equal(read('git', 'diff', '--cached', '--name-only'), 'result.txt')
  console.log(
    'Practice guide passed from failing check through both approvals, patch download, local fix and restart.',
  )
} catch (e) {
  console.error(
    (
      await page
        ?.locator('body')
        .innerText()
        .catch(() => '')
    )?.slice(-520),
  )
  throw e
} finally {
  await browser?.close()
  await stop()
  rmSync(root, { recursive: true, force: true })
}
