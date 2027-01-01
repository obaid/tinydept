import { molaCapture } from './mola.js'
import { verificationEnvironments } from '../src/groups.js'
import { exercise } from './browser-exercise.js'
import { launchBrowser, previewContext } from './preview-browser.js'
import { mkdir, mkdtemp, rm, rename, writeFile, stat } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { launchPreview } from './preview.js'
import { visualCheck } from './schema.js'

// Every check gets clean application state and a clean browser context.
// Only the local preview origin may load, including redirects and pop-ups.
export async function capture(options) {
  if (options.environment && options.environment !== 'runner') return molaCapture(options)
  const { repo, tree, config, signal, folder, check, by, stage, room } = options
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
    const widths = []
    const proof = { capture: (width, image) => writeFile(join(temp, width + '.png'), image) }
    let error, failure
    const recording = plan.video && room ? join(temp, 'session.webm') : undefined
    if (room) {
      context.on('page', (other) => other.close().catch(() => {}))
      await room.open(page, viewport, recording)
    }
    try {
      await exercise(page, session.url, plan, room, widths, proof)
    } catch (e) {
      // No actions occurred if the operator never started a guided session.
      if (room?.guided && room.phase === 'ready') throw e
      failure =
        e.message.includes('Command timed out') || e.name === 'TimeoutError'
          ? 'timeout'
          : e.message.startsWith('Step ') || e.message.startsWith('Layout failed at ')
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
    for (const row of widths)
      if (row.frame)
        await rename(join(temp, row.width + '.png'), join(folder, id + '-' + row.width + '.png'))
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
        widths,
        sizes: proof.sizes,
        omitted: proof.omitted,
        faults: proof.faults,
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
      item.tree.slice(0, 10) +
      (item.environment ? ' · ' + verificationEnvironments[item.environment] : ''),
  })
  while (items.length > 24) {
    const old = items.shift()
    await removeCapture(folder, old)
  }
}

export async function removeCapture(folder, item) {
  const frames = (item.widths || [])
    .filter((row) => row.frame && Number.isInteger(row.width))
    .map((row) => '-' + row.width + '.png')
  await Promise.all(
    ['.webm', '.png', ...frames].map((ext) => rm(join(folder, item.id + ext), { force: true })),
  )
}

// A recorded decision references immutable capture ids, never the latest
// screenshot in another stage. A restored database may lack the media files.
export async function checkArtifacts(folder, r) {
  const ids = r.review?.proofIds || []
  for (const id of ids) {
    const item = r.evidence?.find((e) => e.id === id && e.tree === r.previewTree)
    if (!item || !/^[a-f0-9-]{36}$/.test(id)) return false
    const names = [id + '.png', ...(item.plan.video ? [id + '.webm'] : [])]
    for (const row of item.widths || [])
      if (row.frame && Number.isInteger(row.width)) names.push(id + '-' + row.width + '.png')
    for (const name of names) {
      const file = await stat(join(folder, name)).catch(() => null)
      if (!file?.isFile() || !file.size) return false
    }
  }
  return true
}
