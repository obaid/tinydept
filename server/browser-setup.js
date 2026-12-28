import { nativeProblem } from './preview-settings.js'
import { existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { mkdtemp, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defaultImage } from './preview.js'
import { launchBrowser } from './preview-browser.js'

const cli = fileURLToPath(new URL('./cli.js', import.meta.resolve('playwright/package.json')))
function installed(image) {
  try {
    execFileSync('docker', ['image', 'inspect', '--format', '{{.Id}}', image], {
      stdio: 'ignore',
      timeout: 15000,
    })
    return true
  } catch {
    return false
  }
}

// Exercise the encoder too. An executable on disk can still be missing libraries.
async function probe() {
  const dir = await mkdtemp(join(tmpdir(), 'tinydept-browser-'))
  let browser
  try {
    browser = await launchBrowser()
    const context = await browser.newContext({
      recordVideo: { dir },
      viewport: { width: 320, height: 240 },
    })
    const page = await context.newPage()
    await page.setContent('<title>Preview check</title>')
    await page.screenshot({ timeout: 6500 })
    await page.waitForTimeout(250)
    await context.close()
    const video = await page.video().path()
    if (!(await stat(video)).size) throw Error('No preview video was recorded.')
    return ''
  } catch (e) {
    return e.message.split('\n')[0].slice(0, 220)
  } finally {
    await browser?.close().catch(() => {})
    await rm(dir, { recursive: true, force: true })
  }
}

export async function preparePreviews({
  check = false,
  installDeps = false,
  confirm,
  managed = false,
  native = false,
} = {}) {
  let ready
  if (native) {
    if (
      !check &&
      process.platform === 'linux' &&
      !existsSync('/usr/bin/bwrap') &&
      existsSync('/usr/bin/apt-get') &&
      (installDeps || (await confirm?.('Install Bubblewrap for native previews using sudo?')))
    ) {
      for (const args of [['update'], ['install', '-y', 'bubblewrap']])
        execFileSync('sudo', ['/usr/bin/apt-get', ...args], { stdio: 'inherit' })
    }
    const reason = nativeProblem()
    ready = !reason
    console.log(reason ? '· Native previews · ' + reason : '✓ Native sandbox · Bubblewrap')
  } else {
    const image = managed ? defaultImage : process.env.FOUNDRY_PREVIEW_IMAGE || defaultImage
    if (!/^[\w][\w.:/@-]*$/.test(image)) throw Error('Invalid preview image.')
    ready = installed(image)
    if (!check && !ready && image === defaultImage) {
      console.log('Preparing the default offline test and preview image…')
      try {
        execFileSync('docker', ['pull', image], { stdio: 'inherit', timeout: 240000 })
        ready = installed(image)
      } catch {}
    }
    console.log(
      (ready ? '✓' : '·') + ' Preview image · ' + (ready ? image : 'Missing. Run docker pull ' + image),
    )
  }
  let issue = await probe()
  if (issue && !check) {
    console.log('Preparing sandboxed Chromium and FFmpeg…')
    execFileSync(process.execPath, [cli, 'install', 'chromium', 'ffmpeg'], { stdio: 'inherit' })
    issue = await probe()
    if (
      issue &&
      process.platform === 'linux' &&
      (installDeps ||
        (await confirm?.(
          'Install Playwright’s Chromium system dependencies with administrator privileges?',
        )))
    ) {
      execFileSync(process.execPath, [cli, 'install-deps', 'chromium'], { stdio: 'inherit' })
      issue = await probe()
    }
  }
  console.log(
    issue ? '· Browser unavailable · ' + issue : '✓ Browser · Chromium sandbox and video ready',
  )
  if (issue && !check)
    throw Error('Browser setup incomplete. Check host dependencies with npx tinydept doctor.')
  return ready && !issue
}
