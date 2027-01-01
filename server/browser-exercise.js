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

export async function exercise(page, url, plan, room) {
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
