import { launchBrowser, previewContext } from './preview-browser.js'
import { mkdir, mkdtemp, rm, rename, writeFile, stat } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { launchPreview } from './preview.js'
import { visualCheck } from './schema.js'

// Text in the dimmed page can be identical to the result a dialog should
// display. A read-only textarea renders its value, not its textContent.
async function expectText(page, value, exact) {
  const modal = page.locator('dialog:modal').last()
  const scope = (await modal.count()) ? modal : page
  const text = scope.getByText(value, { exact }).filter({ visible: true }).first()
  if (scope === page) return text.waitFor()
  const end = Date.now() + 6500
  while (true) {
    if (
      await scope
        .locator('textarea[readonly]:visible')
        .evaluateAll(
          (fields, { value, exact }) =>
            fields.some((f) =>
              exact ? f.value.trim() === value : f.value.toLowerCase().includes(value.toLowerCase()),
            ),
          { value, exact },
        )
    )
      return
    try {
      await text.waitFor({ timeout: 200 })
      return
    } catch (error) {
      if (error.name !== 'TimeoutError' || Date.now() >= end) throw error
    }
  }
}

async function exercise(page, url, plan, room) {
  const target = new URL(plan.path, url)
  if (target.origin !== url) throw Error('Use a path in the preview.')
  const response = await page.goto(target.href, { timeout: 25000, waitUntil: 'domcontentloaded' })
  if (!response?.ok()) throw Error('Preview page returned ' + (response?.status() || 'no response'))
  await page.waitForLoadState('networkidle', { timeout: 4500 }).catch(() => {})
  if (plan.video) await page.waitForTimeout(800)
  // Only the browser sees expanded values. Keep the saved plan, agent prompt and errors templated.
  const email = 'check-' + randomUUID().slice(0, 8) + '@example.invalid'
  const password = randomUUID()
  const lines = plan.steps.split('\n').filter(Boolean)
  for (let i = 0; i < lines.length; i++) {
    await room?.checkpoint(i, lines)
    const line = lines[i]
    const [verb, ...args] = line.trim().split(' ')
    const value = args.join(' ').replaceAll('{{testEmail}}', email)
    try {
      if (verb === 'fit') {
        const fits = await page.evaluate(() => {
          const dialog = document.querySelector('dialog[open]')
          const area = dialog || document.documentElement
          const box = area.getBoundingClientRect()
          return (
            box.left >= -1 && box.right <= innerWidth + 1 && area.scrollWidth <= area.clientWidth + 1
          )
        })
        if (!fits) throw Error('Horizontal overflow')
      }
      if (verb === 'focus') await page.getByRole('button', { name: value, exact: true }).focus()
      if (verb === 'focus-css') await page.locator('css=' + value).focus()
      if (verb === 'visible' || verb === 'hidden')
        await page.locator('css=' + value).waitFor({ state: verb })
      if (verb === 'value') {
        const split = value.indexOf(' = ')
        const field = page.locator('css=' + value.slice(0, split))
        if ((await field.inputValue()) !== value.slice(split + 3)) throw Error('Wrong field value')
      }
      if (verb === 'press') await page.keyboard.press(value)
      if (['disabled', 'enabled', 'focused'].includes(verb)) {
        const target = page.getByRole('button', { name: value, exact: true })
        await target.waitFor({ state: 'visible' })
        const ok =
          verb === 'focused'
            ? await target.evaluate((el) => el === document.activeElement)
            : verb === 'enabled'
              ? await target.isEnabled()
              : await target.isDisabled()
        if (!ok) throw Error('Unexpected button state')
      }
      if (verb === 'click')
        await page.getByText(value, { exact: true }).filter({ visible: true }).click()
      if (verb === 'click-css') await page.locator('css=' + value).click()
      if (verb === 'reload') {
        const response = await page.reload({ waitUntil: 'domcontentloaded', timeout: 15000 })
        if (!response?.ok()) throw Error('Reload failed')
      }
      if (verb === 'expect' || verb === 'exact')
        await expectText(page, value, verb === 'exact' || /^\d+$/.test(value))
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
      const reason = e.message.includes('strict mode violation')
        ? ' · Multiple visible matches'
        : ['Horizontal overflow', 'Wrong field value', 'Unexpected button state'].includes(e.message)
          ? ' · ' + e.message
          : e.name === 'TimeoutError'
            ? ['expect', 'exact'].includes(verb)
              ? ' · Expected text not found'
              : ' · Command timed out'
            : ''
      throw Error('Step ' + (i + 1) + ' failed · ' + line.slice(0, 120) + reason)
    }
    if (plan.video && !room) await page.waitForTimeout(600)
  }
  await room?.checkpoint(lines.length, lines)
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
export async function capture({ repo, tree, config, signal, folder, check, by, stage, room }) {
  const plan = visualCheck.parse(check)
  const id = randomUUID()
  // Starting a cold preview has its own deadline. Keep the full budget for the actual check.
  const startup =
    room?.signal && signal ? AbortSignal.any([room.signal, signal]) : room?.signal || signal
  const session = await launchPreview({ repo, tree, config, signal: startup })
  const timeout = room?.signal || AbortSignal.timeout(90000)
  const stop = signal ? AbortSignal.any([timeout, signal]) : timeout
  const started = Date.now()
  let browser, context, temp
  const terminate = () => browser?.close().catch(() => {})
  stop.addEventListener('abort', terminate, { once: true })
  try {
    await mkdir(folder, { recursive: true })
    temp = await mkdtemp(join(folder, 'capture-'))
    browser = await launchBrowser()
    stop.throwIfAborted()
    const viewport = plan.mobile ? { width: 390, height: 844 } : { width: 1360, height: 900 }
    context = await previewContext(
      browser,
      session.url,
      viewport,
      plan.video && !room ? temp : undefined,
    )
    const page = await context.newPage()
    let error, failure
    const recording = plan.video && room ? join(temp, 'session.webm') : undefined
    if (room) {
      context.on('page', (other) => other.close().catch(() => {}))
      await room.open(page, viewport, recording)
    }
    try {
      await exercise(page, session.url, plan, room)
    } catch (e) {
      // No actions occurred if the operator never started a guided session.
      if (room?.guided && room.phase === 'ready') throw e
      failure =
        e.message.includes('Command timed out') || e.name === 'TimeoutError'
          ? 'timeout'
          : e.message.startsWith('Step ')
            ? 'check'
            : 'preview'
      error = e.message.split('\n')[0].replaceAll(session.url, 'preview').slice(0, 220)
    }
    stop.throwIfAborted()
    const image = await page.screenshot({ animations: 'disabled', timeout: 7000 })
    if (room) {
      room.closeScreen()
      await page.screencast.stop()
    }
    const video = page.video()
    await context.close()
    if (plan.video) {
      const file = recording || (await video?.path())
      if (!file || !(await stat(file)).size)
        throw Error('The browser did not produce a video. Retry the check.')
      await rename(file, join(folder, id + '.webm'))
    }
    await writeFile(join(folder, id + '.png'), image)
    return {
      image,
      item: {
        id,
        by,
        stage,
        at: Date.now(),
        tree,
        plan,
        error,
        failure,
        timings: { ...session.timings, browser: Date.now() - started },
      },
    }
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
