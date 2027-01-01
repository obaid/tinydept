// Executed only inside the disposable computer. No machine or runner credentials.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFile, writeFile, symlink, mkdir, stat } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { exercise, previewContext } from './browser-exercise.js'

const { command, plan, port } = JSON.parse(await readFile('request.json', 'utf8'))
const env = { CI: 'true', HOME: process.env.HOME, PATH: process.env.PATH, LANG: 'C.UTF-8' }
if (plan) Object.assign(env, { PORT: String(port), HOST: '127.0.0.1' })

// Keep binary files out of action output. The runner verifies both size and checksum.
async function artifact(file, kind, max) {
  const { size } = await stat(file)
  if (!size || size > max) throw Error('Missing or oversized ' + kind)
  const bytes = await readFile(file)
  const chunk = 450000
  for (let start = 0; start < bytes.length; start += chunk)
    await writeFile(kind + '-' + start / chunk, bytes.subarray(start, start + chunk).toString('base64'))
  return { size, digest: createHash('sha256').update(bytes).digest('hex') }
}

async function check(child) {
  const url = 'http://127.0.0.1:' + port
  const start = Date.now()
  for (;;) {
    if (child.exitCode !== null || child.signalCode || Date.now() - start > 60000)
      throw Error('App unavailable. Check the start command, dependencies and port ' + port + '.')
    try {
      const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(2000) })
      await response.body?.cancel()
      break
    } catch {
      await sleep(300)
    }
  }
  const started = Date.now()
  const viewport = plan.mobile ? { width: 390, height: 844 } : { width: 1360, height: 900 }
  if (plan.video) {
    const { browsers } = JSON.parse(await readFile('node_modules/playwright-core/browsers.json', 'utf8'))
    const dir = process.cwd() + '/browsers/ffmpeg-' + browsers.find((b) => b.name === 'ffmpeg').revision
    await mkdir(dir, { recursive: true })
    await symlink('/usr/bin/ffmpeg', dir + '/ffmpeg-linux')
    process.env.PLAYWRIGHT_BROWSERS_PATH = process.cwd() + '/browsers'
  }
  const { chromium } = await import('playwright-core')
  const browser = await chromium.launch({
    executablePath: '/usr/bin/chromium',
    chromiumSandbox: true,
    args: ['--force-webrtc-ip-handling-policy=disable_non_proxied_udp'],
    timeout: 20000,
  })
  try {
    const context = await previewContext(browser, url, viewport, plan.video ? process.cwd() : undefined)
    const page = await context.newPage()
    const widths = []
    const frames = []
    const proof = {
      capture: async (width, image) => {
        const key = 'png-' + width
        await writeFile(key + '.png', image)
        frames.push({ width, ...(await artifact(key + '.png', key, 8000000)) })
      },
    }
    let error, failure
    try {
      await exercise(page, url, plan, undefined, widths, proof)
    } catch (e) {
      failure =
        e.message.includes('Command timed out') || e.name === 'TimeoutError'
          ? 'timeout'
          : e.message.startsWith('Step ') || e.message.startsWith('Layout failed at ')
            ? 'check'
            : 'preview'
      error = e.message.split('\n')[0].replaceAll(url, 'preview').slice(0, 220)
    }
    await page.screenshot({ path: 'result.png', animations: 'disabled', timeout: 7000 })
    const video = page.video()
    await context.close()
    return {
      error,
      failure,
      widths,
      frames,
      sizes: proof.sizes,
      omitted: proof.omitted,
      faults: proof.faults,
      start: started - start,
      browser: Date.now() - started,
      png: await artifact('result.png', 'png', 8000000),
      webm: plan.video ? await artifact(await video.path(), 'webm', 24000000) : undefined,
    }
  } finally {
    await browser.close()
  }
}

async function main() {
  const child = spawn('sh', ['-c', command], {
    cwd: 'app',
    env,
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let output = ''
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding('utf8')
    stream.on('data', (s) => {
      output = (output + s).slice(-10000)
    })
  }
  try {
    if (plan) return await check(child)
    const [exit] = await once(child, 'close')
    return { exit, output }
  } finally {
    try {
      process.kill(-child.pid, 'SIGKILL')
    } catch {}
  }
}
try {
  await writeFile('result.json', JSON.stringify(await main()))
} catch (error) {
  await writeFile('result.json', JSON.stringify({ problem: error.message.split('\n')[0].slice(0, 220) }))
}
