import { chromium } from 'playwright'
import { existsSync } from 'node:fs'

export async function launchBrowser() {
  const installed = existsSync(chromium.executablePath())
  try {
    return await chromium.launch({
      chromiumSandbox: true,
      channel: installed ? 'chromium' : 'chrome',
      args: ['--force-webrtc-ip-handling-policy=disable_non_proxied_udp'],
      timeout: 20000,
    })
  } catch (e) {
    const issue = /error while loading shared libraries: ([\w.-]+)/.exec(e.message)?.[1]
    if (issue)
      throw Error(
        'Missing Linux browser library ' +
          issue +
          '. Run npx tinydept install-browser --install-deps on the server.',
      )
    if (/No usable sandbox|namespace sandbox|Failed to move to new namespace/i.test(e.message))
      throw Error('Chromium cannot use its sandbox. Enable a supported browser sandbox on this host.')
    throw Error(
      'Cannot start the preview browser. Run npx tinydept install-browser for this deployment and check npx tinydept doctor.',
    )
  }
}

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

// Mobile browsers only summon the on-screen keyboard during a local touch
// gesture. Share bounded hit boxes ahead of time, never field contents.
export async function editableAreas(page) {
  const areas = await page
    .evaluate(() => {
      const result = []
      const root = document.querySelector('dialog:modal') || document
      for (const el of root.querySelectorAll('input,textarea,[contenteditable]')) {
        if (
          !el.isContentEditable &&
          (el.readOnly ||
            el.disabled ||
            !['textarea', 'text', 'password', 'email', 'tel', 'search', 'number', 'url'].includes(
              el.type,
            ))
        )
          continue
        const { left, top, right, bottom } = el.getBoundingClientRect()
        if (
          right <= 0 ||
          bottom <= 0 ||
          left >= innerWidth ||
          top >= innerHeight ||
          right <= left ||
          bottom <= top
        )
          continue
        if (
          !el.contains(
            document.elementFromPoint(
              (Math.max(0, left) + Math.min(right, innerWidth)) / 2,
              (Math.max(0, top) + Math.min(bottom, innerHeight)) / 2,
            ),
          )
        )
          continue
        result.push(
          [left / innerWidth, top / innerHeight, right / innerWidth, bottom / innerHeight].map((n) =>
            Math.round(1000 * Math.max(0, Math.min(n, 1))),
          ),
        )
        if (result.length >= 48) break
      }
      return result
    })
    .catch(() => [])
  return Array.isArray(areas)
    ? areas
        .slice(0, 48)
        .filter(
          (a) =>
            Array.isArray(a) &&
            a.length === 4 &&
            a.every((n) => Number.isInteger(n) && n >= 0 && n <= 1000),
        )
    : []
}
