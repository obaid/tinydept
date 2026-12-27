// Exercise the actual launcher and hand off from the CLI to a separate browser.
// The disposable Git project has no provider credentials or real Docker jobs.
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import {
  existsSync,
  realpathSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { createServer } from 'node:net'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium } from 'playwright'

const home = realpathSync(mkdtempSync('/tmp/td-pair-'))
const native = process.argv.includes('--native')
const cwd = join(home, 'project')
const env = {
  HOME: home,
  PATH: home + ':' + process.env.PATH,
  FOUNDRY_UPDATE_CHECK: '0',
  GIT_CONFIG_GLOBAL: '/dev/null',
}
const cli = resolve('bin/tinydept.js')
const exec = (bin, ...args) =>
  execFileSync(bin, args, { env, cwd, encoding: 'utf8', stdio: 'pipe', timeout: 20000 })
const command = (...args) => exec(process.execPath, cli, 'deploy', ...args)
const marker = join(cwd, '.tinydept/.local/instance.json')
const listener = createServer().listen(0, '127.0.0.1')
await once(listener, 'listening')
const port = String(listener.address().port)
listener.close()
const url = 'http://127.0.0.1:' + port
let browser,
  child,
  output = ''
async function start(...extra) {
  child = spawn(process.execPath, [cli, 'deploy', '--foreground', '--port', port, ...extra], {
    env,
    cwd,
  })
  child.stdout.on('data', (b) => (output += b))
  child.stderr.on('data', (b) => (output += b))
  for (let i = 0; i < 200 && !existsSync(marker) && child.exitCode === null; i++) await wait(100)
  assert.ok(existsSync(marker), output.replace(/[a-f0-9]{40,}/gi, '…'))
}
async function stop() {
  if (child?.exitCode === null && !child.signalCode) {
    const exit = once(child, 'exit')
    child.kill('SIGTERM')
    await exit
  }
}
try {
  mkdirSync(cwd)
  for (const name of native ? ['codex', 'claude', 'gh'] : ['docker', 'gh']) {
    writeFileSync(
      join(home, name),
      '#!' + process.execPath + '\n' + readFileSync('test/setup-login-fixture.cjs', 'utf8'),
      { mode: 0o700 },
    )
  }
  if (native) {
    writeFileSync(join(home, 'docker'), '#!/bin/sh\ntouch "$HOME/docker-used"\nexit 1\n', {
      mode: 0o700,
    })
    writeFileSync(join(cwd, 'package.json'), JSON.stringify({ scripts: { test: 'exit 1' } }))
  }
  exec('git', 'init', '-q', '-b', 'main')
  exec(
    'git',
    '-c',
    'user.name=Test',
    '-c',
    'user.email=test@example.invalid',
    'commit',
    '--allow-empty',
    '-qm',
    'baseline',
  )
  if (native) assert.match(command('--native', '--check', '--foreground'), /Preflight complete/)
  await start('--pair', ...(native ? ['--native'] : []))
  assert.ok(output.includes(url + '/pair') && !/^[a-f0-9]{64}$/m.test(output))
  assert.match(command('status'), /Awaiting pairing/)
  browser = await chromium.launch({
    channel:
      process.env.CHROME_CHANNEL || (existsSync(chromium.executablePath()) ? undefined : 'chrome'),
  })
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.name))
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const fill = (name, value) => page.getByLabel(name, { exact: true }).fill(value)
  await page.goto(url)
  await page.getByRole('link', { name: 'Pair this browser' }).click()
  await click('Get pairing code')
  const code = await page.locator('.pairCode code').innerText()
  assert.match(code, /^[A-F0-9]{5}-[A-F0-9]{5}$/)
  await page.reload()
  assert.equal(await page.locator('.pairCode code').innerText(), code)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  assert.match(command('approve', code), /Browser approved/)
  await page.getByRole('heading', { name: 'Choose your passphrase' }).waitFor()
  const phrase = '連接 ' + randomBytes(25).toString('hex')
  await fill('New passphrase', phrase)
  await fill('Confirm passphrase', 'does not match')
  await click('Save passphrase')
  await page.getByRole('alert').waitFor()
  await fill('Confirm passphrase', phrase)
  await click('Save passphrase')
  await page.getByLabel('Factory name').waitFor()
  assert.match(command('status'), /Owner sign-in · Passphrase/)
  const dialog = page.getByRole('dialog')
  await click('Connect GitHub')
  await click('Sign in to GitHub')
  await dialog.getByText('GH12-ABCD').waitFor()
  assert.equal(
    await dialog.getByRole('link', { name: 'Open GitHub' }).getAttribute('href'),
    'https://github.com/login/device',
  )
  assert.ok(!(await dialog.innerText()).includes('private terminal output'))
  assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth))
  await click('Cancel sign-in')
  await click('Sign in to GitHub')
  await dialog.getByText('GH12-ABCD').waitFor()
  writeFileSync(join(home, 'github-approved'), 'ok')
  await dialog.getByText(/@test-operator · v1/).waitFor()
  await click('Close')
  await page.getByText(/@test-operator/).waitFor()
  await click('Continue')
  await click('CLI sign-ins')
  await dialog.getByText(native ? 'Native · This server' : 'Isolated Docker profile').waitFor()
  await click('Sign in to Codex')
  await dialog.getByText('ABCD-12345').waitFor()
  assert.equal(
    await dialog.getByRole('link', { name: 'Open OpenAI' }).getAttribute('href'),
    'https://auth.openai.com/codex/device',
  )
  writeFileSync(join(home, 'codex-approved'), 'ok')
  await dialog.getByText(/ChatGPT · v1/).waitFor()
  await click('Sign in to Claude Code')
  await fill('One-time code from Claude', 'test-code#state')
  await dialog.getByRole('button', { name: 'Continue' }).click()
  await dialog.getByText(/Claude Max · v1/).waitFor()
  assert.equal(await dialog.getByText('Signed in', { exact: true }).count(), 3)
  assert.ok(!/test-code#state|GH12-ABCD|private terminal output/.test(output))
  await click('Close')
  assert.ok(!output.includes(phrase) && !readFileSync(marker, 'utf8').includes(phrase))
  await stop()
  await start()
  await page.goto(url)
  await fill('Passphrase or access key', phrase)
  await click('Sign in')
  await page.getByLabel('Factory name').waitFor()
  await page.getByText(/@test-operator/).waitFor()
  await click('Continue')
  await click('CLI sign-ins')
  await dialog.getByText('Signed in', { exact: true }).nth(2).waitFor()
  await click('Close')
  await page.getByLabel('Primary agent').selectOption('codex')
  await page.getByLabel('Review agents').selectOption('claude')
  for (let i = 0; i < 3; i++) await click('Continue')
  await click('Start factory')
  await page.getByRole('button', { name: 'New run', exact: true }).first().waitFor()
  if (native) {
    const headers = { 'X-Foundry': '1' }
    const state = await (await page.request.get(url + '/api/factories', { headers })).json()
    assert.ok(
      state.nativeServer && state.selfHosted && state.actor.owner && !state.workspaces[0].isolated,
    )
    const grant = await page.request.post(url + '/api/workspaces/default/members', {
      headers,
      data: { name: 'Test', role: 'operator' },
    })
    assert.equal(grant.status(), 403)
    assert.match(exec(process.execPath, cli, 'doctor'), /Native · owner only/)
    assert.ok(!existsSync(join(home, 'docker-used')))
    const project = await (await page.request.get(url + '/api/' + state.list[0].id, { headers })).json()
    assert.ok(!project.config.verification?.command)
    // Use the full Codex protocol fixture to exercise a real worktree through Triage.
    unlinkSync(join(home, 'codex'))
    symlinkSync(resolve('test/fake-codex'), join(home, 'codex'))
    exec(process.execPath, cli, 'run', 'Update the hero landing page.')
    for (let n = 0; n < 35; n++) {
      if (/Needs answers|Failed/.test(exec(process.execPath, cli, 'status'))) break
      await wait(250)
    }
    assert.match(exec(process.execPath, cli, 'status'), /Needs answers/)
    assert.ok(!existsSync(join(home, 'docker-used')))
  }
  await click('Toggle navigation')
  await click('CLI sign-ins')
  await dialog.getByText('Signed in', { exact: true }).nth(2).waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Agent deployment, browser pairing, confirmation, GitHub, Codex and Claude sign-in simulations and restart passed.',
  )
} finally {
  await browser?.close()
  await stop()
  rmSync(home, { recursive: true, force: true })
}
