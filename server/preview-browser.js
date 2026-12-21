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
      'Cannot start the preview browser. Run npx tinydept install-browser and check npx tinydept doctor.',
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
