import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { launchPreview } from './preview.js'
import { launchBrowser, previewContext, editableAreas } from './preview-browser.js'

const coord = z.number().min(0).max(1)
const point = { x: coord, y: coord }
const delta = z.number().int().min(-1600).max(1600)
const inputs = z
  .array(
    z.discriminatedUnion('type', [
      z.object({ type: z.literal('click'), ...point }),
      z.object({ type: z.literal('scroll'), ...point, dx: delta, dy: delta }),
      z.object({ type: z.literal('text'), text: z.string().min(1).max(512) }),
      z.object({
        type: z.literal('key'),
        key: z.enum([
          'Escape',
          'Backspace',
          'Delete',
          'Tab',
          'Shift+Tab',
          'Enter',
          'Space',
          'ArrowLeft',
          'ArrowRight',
          'ArrowUp',
          'ArrowDown',
          'Home',
          'End',
          'PageDown',
          'PageUp',
        ]),
      }),
      z.object({ type: z.literal('resize'), mobile: z.boolean() }),
      z.object({ type: z.literal('reload') }),
    ]),
  )
  .max(16)
const desktop = { width: 1280, height: 800 }
const phone = { width: 390, height: 844 }

async function interact(page, event) {
  const { width, height } = page.viewportSize()
  if (event.type === 'resize') return page.setViewportSize(event.mobile ? phone : desktop)
  if (event.type === 'reload') return page.reload({ waitUntil: 'domcontentloaded', timeout: 12000 })
  if (event.type === 'key') return page.keyboard.press(event.key)
  if (event.type === 'text') return page.keyboard.insertText(event.text)
  const x = event.x * (width - 1),
    y = event.y * (height - 1)
  if (event.type === 'click') return page.mouse.click(x, y)
  await page.mouse.move(x, y)
  await page.mouse.wheel(event.dx, event.dy)
}

// The dashboard receives only pixels from a disposable, isolated browser.
// Bind to an exact login (object identity) or a private browser cookie in
// single-user mode, plus the run and tree. Links never carry a session ID.
export function livePreviews() {
  const active = new Map()
  function owner(actor, localKey) {
    if (actor.control || !['operator', 'admin'].includes(actor.role))
      throw Error('Live preview requires an operator or admin.')
    if (!actor.local) return actor
    if (!localKey || process.env.TINYDEPT_SERVER_DIR || process.env.FOUNDRY_ACCOUNTS)
      throw Error('Open the preview in the same browser.')
    return localKey
  }
  async function open(actor, r, snapshot, localKey) {
    const principal = owner(actor, localKey)
    const id = randomUUID()
    const session = await launchPreview(snapshot)
    let browser, idle
    const reset = () => {
      clearTimeout(idle)
      idle = setTimeout(session.close, 90000).unref()
    }
    session.onClose = () => {
      clearTimeout(idle)
      active.delete(id)
      return browser?.close()
    }
    try {
      browser = await launchBrowser()
      if (session.closed) {
        await browser.close()
        throw Error('Preview ended during startup.')
      }
      browser.on('disconnected', session.close)
      const context = await previewContext(browser, session.url, desktop)
      const page = await context.newPage()
      context.on('page', (other) => other.close().catch(() => {}))
      const response = await page.goto(session.url, { waitUntil: 'domcontentloaded', timeout: 20000 })
      if (!response?.ok() || session.closed)
        throw Error('Check the start command and the response at /.')
      active.set(id, { principal, run: r.id, session, page, reset })
      reset()
      return { id, expires: session.expires, tree: session.tree }
    } catch (e) {
      await session.close()
      if (!browser) throw e
      throw Error('The app did not open. Check the preview command and the response at /.')
    }
  }
  async function handle(actor, r, { action, id, events }, fields, localKey) {
    const principal = owner(actor, localKey)
    const state = active.get(id)
    if (!state || state.principal !== principal || state.run !== r.id)
      throw Error('Preview expired. Open a new live preview.')
    const { session, page } = state
    if (action === 'close') {
      state.closing = true
      await session.close()
      return
    }
    const current = () =>
      !session.closed &&
      r.base &&
      !['Running', 'Queued'].includes(r.status) &&
      (!r.previewTree || r.previewTree === session.tree)
    if (!current()) {
      await session.close()
      throw Error('Run changed. Open a new live preview.')
    }
    if (state.busy) throw Error('Preview is busy.')
    const batch = inputs.safeParse(events)
    if (!batch.success) throw Error('Invalid preview input.')
    state.busy = true
    try {
      state.reset()
      for (const event of batch.data) await interact(page, event)
      const jpeg = await page.screenshot({ type: 'jpeg', quality: 80, timeout: 8000 })
      if (fields) fields(await editableAreas(page))
      if (!current()) throw Error()
      // Most reviews spend time reading a still page. Skip resending the same
      // image while idle, especially on metered mobile connections.
      if (!batch.data.length && state.previous?.equals(jpeg)) return null
      state.previous = jpeg
      return jpeg
    } catch {
      // Stop may cancel an in-flight screenshot. A deliberate stop has no next frame.
      if (state.closing) return null
      await session.close()
      throw Error('Live preview ended. Open a new preview to try again.')
    } finally {
      state.busy = false
    }
  }
  return { open, handle, busy: () => active.size > 0 }
}
