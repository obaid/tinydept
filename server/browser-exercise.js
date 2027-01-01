import { randomUUID } from 'node:crypto'

// Never share dashboard cookies or execute project JavaScript in the dashboard.
// Every preview gets a new browser and can only fetch its own loopback origin.
export async function previewContext(browser, origin, viewport, recordVideo) {
  const context = await browser.newContext({
    viewport,
    serviceWorkers: 'block',
    acceptDownloads: false,
    ...(recordVideo ? { recordVideo: { dir: recordVideo, size: viewport } } : {}),
  })
  context.setDefaultTimeout(6500)
  await context.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
  )
  await context.routeWebSocket('**/*', (socket) => socket.close())
  return context
}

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

export const layoutWidths = [390, 761, 900, 901, 1181, 1321, 1440]
export const maxWidths = 32
export const validWidth = (n) => Number.isInteger(n) && n >= 320 && n <= 1920

// The required sizes and previously failing widths take priority over new CSS.
// Sample the boundary itself and both neighboring integer widths.
export function sampleWidths(required, points) {
  const chosen = new Set([...layoutWidths, ...required])
  if (chosen.size > maxWidths || ![...chosen].every(validWidth))
    throw Error('The required viewport list exceeds the browser limits.')
  for (const d of [0, -1, 1]) {
    for (const point of points) {
      const width = Math.round(point) + d
      if (chosen.size < maxWidths && validWidth(width)) chosen.add(width)
    }
  }
  return [...chosen].sort((a, b) => a - b)
}

async function breakpoints(page) {
  const media = await page.evaluate(() => {
    const found = new Set()
    let remaining = 5000
    const scan = (sheet, depth) => {
      if (!sheet || depth > 10 || remaining < 1) return
      try {
        const query = sheet.media?.mediaText
        if (query && found.size < 128) found.add(query.slice(0, 512))
        for (const rule of sheet.cssRules || []) {
          if (--remaining < 1) break
          if (rule instanceof CSSImportRule) scan(rule.styleSheet, depth + 1)
          if (rule.media || rule.cssRules?.length) scan(rule, depth + 1)
        }
      } catch {
        /* An unreadable sheet never disables the required checks. */
      }
    }
    for (const sheet of [...document.styleSheets, ...document.adoptedStyleSheets]) scan(sheet, 0)
    return [...found]
  })
  const points = new Set()
  for (const query of media) {
    for (const clause of query.matchAll(/\(([^()]{1,300})\)/g)) {
      if (!/\bwidth\b/i.test(clause[1])) continue
      for (const m of clause[1].matchAll(/(\d+(?:\.\d+)?)\s*(px|r?em)\b/gi)) {
        const n = Number(m[1]) * (m[2].toLowerCase() === 'px' ? 1 : 16)
        if (n >= 320 && n <= 1920) points.add(n)
      }
    }
  }
  return [...points]
}

async function checkWidths(page, rows, plan, proof) {
  const original = page.viewportSize()
  const points = await breakpoints(page)
  proof.sizes = sampleWidths(plan.widths || [], points)
  proof.omitted = [...new Set(points.flatMap((p) => [-1, 0, 1].map((n) => Math.round(p) + n)))].filter(
    (w) => validWidth(w) && !proof.sizes.includes(w),
  ).length
  let bytes = 0
  for (const width of proof.sizes) {
    await page.setViewportSize({ width, height: original.height })
    await page.waitForTimeout(plan.video ? 300 : 150)
    const problem = await page.evaluate(async () => {
      await document.fonts.ready
      const dialog = document.querySelector('dialog[open]')
      const root = dialog || document.documentElement
      const rect = root.getBoundingClientRect()
      const overflow = Math.max(-rect.left, rect.right - innerWidth, root.scrollWidth - root.clientWidth)
      if (overflow > 1) return 'Horizontal overflow by ' + Math.ceil(overflow) + 'px'
      const ctx = document.createElement('canvas').getContext('2d')
      for (const field of root.querySelectorAll('select:not([multiple])')) {
        if (!field.checkVisibility({ visibilityProperty: true }) || field.size > 1 || !field.clientWidth)
          continue
        const style = getComputedStyle(field)
        if (style.writingMode !== 'horizontal-tb') continue
        ctx.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily
        // Conservative allowance for the native dropdown arrow. Custom
        // appearance controls reserve their own space in padding.
        const room =
          field.clientWidth -
          parseFloat(style.paddingLeft) -
          parseFloat(style.paddingRight) -
          (style.appearance === 'none' ? 0 : 15)
        const needed = Math.ceil(ctx.measureText(field.selectedOptions[0]?.label || '').width)
        if (needed > room + 1)
          return 'Selected label needs ' + needed + 'px but has ' + Math.max(0, Math.floor(room)) + 'px'
      }
    })
    const row = { width, ...(problem ? { problem } : {}) }
    if (proof.capture) {
      const bytesAtWidth = await page.screenshot({ animations: 'disabled', timeout: 5000 })
      bytes += bytesAtWidth.length
      if (bytes > 24000000) throw Error('Layout screenshots exceeded 24 MB. Use a smaller test page.')
      await proof.capture(width, bytesAtWidth)
      row.frame = true
    }
    rows.push(row)
  }
  // Leave the first failing width on screen for the reviewer and editor.
  const fail = rows.find((x) => x.problem)
  await page.setViewportSize(fail ? { ...original, width: fail.width } : original)
  await page.waitForTimeout(plan.video ? 700 : 150)
  if (fail) throw Error('Layout failed at ' + fail.width + 'px · ' + fail.problem)
}

export async function exercise(page, url, plan, room, widths = [], proof = {}) {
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
  // This route can only substitute a single local write. It never sends a
  // request, supplies credentials or bypasses the context's network rules.
  let pending
  if (lines.some((line) => line.trim().startsWith('fail-next '))) {
    await page.route('**/*', async (route) => {
      const request = route.request(),
        target = new URL(request.url())
      if (
        !pending ||
        pending.claimed ||
        target.origin !== url ||
        request.method() !== pending.method ||
        !(
          target.pathname === pending.path ||
          (pending.path.endsWith('/') && target.pathname.startsWith(pending.path))
        )
      )
        return route.fallback()
      const active = pending
      active.claimed = true
      await route.fulfill({ status: 503, json: { error: 'Simulated save failure' } })
      ;(proof.faults ??= []).push({ step: active.step, method: active.method, status: 503 })
      pending = undefined
      active.finish()
    })
  }
  for (let i = 0; i < lines.length; i++) {
    await room?.checkpoint(i, lines)
    const line = lines[i]
    const [verb, ...args] = line.trim().split(' ')
    const value = args.join(' ').replaceAll('{{testEmail}}', email)
    try {
      if (verb === 'fail-next') {
        const [method, path] = args
        let finish
        const done = new Promise((resolve) => {
          finish = resolve
        })
        pending = { method, path, step: i + 1, finish, done }
      }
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
        const wanted = value.slice(split + 3)
        const until = Date.now() + 3000
        while ((await field.inputValue()) !== wanted) {
          if (Date.now() > until) throw Error('Wrong field value')
          await page.waitForTimeout(80)
        }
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
      if (verb === 'select') {
        const split = value.indexOf(' = ')
        await page
          .locator('css=' + value.slice(0, split))
          .selectOption({ label: value.slice(split + 3) })
      }
      if (verb === 'fill') {
        const split = value.indexOf(' = ')
        const field = page.locator('css=' + value.slice(0, split))
        const text = value.slice(split + 3)
        if (text === '{{testPassword}}') {
          if ((await field.getAttribute('type')) !== 'password') throw Error('Expected password input')
          await field.fill(password)
        } else await field.fill(text)
      }
      if (pending && verb !== 'fail-next') {
        const active = pending
        await Promise.race([active.done, page.waitForTimeout(4000)])
        if (pending) throw Error('Expected local write was not observed')
      }
    } catch (e) {
      const reason = e.message.includes('strict mode violation')
        ? ' · Multiple visible matches'
        : [
              'Horizontal overflow',
              'Wrong field value',
              'Unexpected button state',
              'Expected local write was not observed',
            ].includes(e.message)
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
  if (plan.responsive) await checkWidths(page, widths, plan, proof)
  if (
    !(await page
      .locator('body')
      .innerText()
      .then((t) => t.trim())) &&
    !(await page.locator('canvas,svg,img,video').count())
  )
    throw Error('The preview appears blank.')
}
