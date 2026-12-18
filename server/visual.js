import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, rename, writeFile, stat } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { launchPreview } from './preview.js'
import { visualCheck } from './schema.js'

async function exercise(page, url, plan) {
  const target = new URL(plan.path, url)
  if (target.origin !== url) throw Error('Use a path in the preview.')
  const response = await page.goto(target.href, { timeout: 25000, waitUntil: 'domcontentloaded' })
  if (!response?.ok()) throw Error('Preview page returned ' + (response?.status() || 'no response'))
  await page.waitForLoadState('networkidle', { timeout: 4500 }).catch(() => {})
  if (plan.video) await page.waitForTimeout(800)
  // Only the browser sees expanded values. Keep the saved plan, agent prompt and errors templated.
  const email = 'check-' + randomUUID().slice(0, 8) + '@example.invalid'
  const password = randomUUID()
  for (const [i, line] of plan.steps.split('\n').filter(Boolean).entries()) {
    const [verb, ...args] = line.trim().split(' ')
    const value = args.join(' ').replaceAll('{{testEmail}}', email)
    try {
      if (verb === 'click')
        await page.getByText(value, { exact: true }).filter({ visible: true }).click()
      if (verb === 'click-css') await page.locator('css=' + value).click()
      if (verb === 'reload') {
        const response = await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 })
        if (!response?.ok()) throw Error('Reload failed')
      }
      if (verb === 'expect' || verb === 'exact')
        await page
          .getByText(value, { exact: verb === 'exact' || /^\d+$/.test(value) })
          .filter({ visible: true })
          .first()
          .waitFor()
      if (verb === 'fill') {
        const split = value.indexOf(' = ')
        const field = page.locator('css=' + value.slice(0, split))
        const text = value.slice(split + 3)
        if (text === '{{testPassword}}') {
          if ((await field.getAttribute('type')) !== 'password') throw Error('Expected password input')
          await field.fill(password)
        } else await field.fill(text)
      }
    } catch (e) {
      const reason = e.message.includes('strict mode violation') ? ' · Multiple visible matches' : ''
      throw Error('Step ' + (i + 1) + ' failed · ' + line.slice(0, 120) + reason)
    }
    if (plan.video) await page.waitForTimeout(600)
  }
  await page.waitForTimeout(plan.video ? 1200 : 350)
  if (
    !(await page
      .locator('body')
      .innerText()
      .then((t) => t.trim())) &&
    !(await page.locator('canvas,svg,img,video').count())
  )
    throw Error('The preview appears blank.')
}

// Every check gets clean application state and a clean browser context.
// Only the local preview origin may load, including redirects and pop-ups.
export async function capture({ repo, tree, config, signal, folder, check, by, stage }) {
  const plan = visualCheck.parse(check)
  const id = randomUUID()
  const timeout = AbortSignal.timeout(90000)
  const stop = signal ? AbortSignal.any([timeout, signal]) : timeout
  const session = await launchPreview({ repo, tree, config, signal: stop })
  let browser, context, temp
  const terminate = () => browser?.close().catch(() => {})
  stop.addEventListener('abort', terminate, { once: true })
  try {
    await mkdir(folder, { recursive: true })
    temp = await mkdtemp(join(folder, 'capture-'))
    browser = await chromium
      .launch({
        chromiumSandbox: true,
        channel: existsSync(chromium.executablePath()) ? 'chromium' : 'chrome',
        timeout: 20000,
      })
      .catch(() => {
        throw Error('Install Chrome or Playwright Chromium for visual checks.')
      })
    stop.throwIfAborted()
    const viewport = plan.mobile ? { width: 390, height: 844 } : { width: 1360, height: 900 }
    context = await browser.newContext({
      viewport,
      serviceWorkers: 'block',
      acceptDownloads: false,
      ...(plan.video ? { recordVideo: { dir: temp, size: viewport } } : {}),
    })
    context.setDefaultTimeout(6500)
    await context.route('**/*', (route) =>
      new URL(route.request().url()).origin === session.url ? route.continue() : route.abort(),
    )
    await context.routeWebSocket('**/*', (socket) => socket.close())
    const page = await context.newPage()
    let error
    try {
      await exercise(page, session.url, plan)
    } catch (e) {
      error = e.message.split('\n')[0].replaceAll(session.url, 'preview').slice(0, 220)
    }
    stop.throwIfAborted()
    const image = await page.screenshot({ animations: 'disabled', timeout: 7000 })
    const video = page.video()
    await context.close()
    if (plan.video) {
      const file = await video?.path()
      if (!file || !(await stat(file)).size)
        throw Error('The browser did not produce a video. Retry the check.')
      await rename(file, join(folder, id + '.webm'))
    }
    await writeFile(join(folder, id + '.png'), image)
    return { image, item: { id, by, stage, at: Date.now(), tree, plan, error } }
  } finally {
    stop.removeEventListener('abort', terminate)
    await Promise.allSettled([browser?.close(), session.close()])
    if (temp) await rm(temp, { recursive: true, force: true })
  }
}

export async function attach(r, folder, item) {
  const items = (r.evidence ??= [])
  items.push(item)
  ;(r.activity ??= []).push({
    kind: 'visual',
    at: item.at,
    step: r.step,
    agent: item.by,
    text:
      item.stage +
      ' · ' +
      (item.error
        ? 'Browser check failed · ' + item.error
        : item.plan.steps
          ? 'Browser steps passed'
          : 'Preview captured') +
      ' · ' +
      item.tree.slice(0, 10),
  })
  while (items.length > 24) {
    const old = items.shift()
    await Promise.all(['.webm', '.png'].map((ext) => rm(join(folder, old.id + ext), { force: true })))
  }
}
