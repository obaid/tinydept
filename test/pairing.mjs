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
  writeFileSync,
} from 'node:fs'
import { createServer } from 'node:net'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium } from 'playwright'

const home = realpathSync(mkdtempSync('/tmp/td-pair-'))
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
  writeFileSync(join(home, 'docker'), '#!/bin/sh\necho no-session\n', { mode: 0o700 })
  writeFileSync(join(home, 'gh'), '#!/bin/sh\nexit 1\n', { mode: 0o700 })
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
  await start('--pair')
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
  assert.ok(!output.includes(phrase) && !readFileSync(marker, 'utf8').includes(phrase))
  await stop()
  await start()
  await page.goto(url)
  await fill('Passphrase or access key', phrase)
  await click('Sign in')
  await page.getByLabel('Factory name').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Agent deployment, browser pairing, confirmation, onboarding and sign-in after restart passed.',
  )
} finally {
  await browser?.close()
  await stop()
  rmSync(home, { recursive: true, force: true })
}
