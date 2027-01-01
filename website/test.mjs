import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import express from 'express'
import { checkPlaybooks } from './playbooks/test.mjs'
import { portableMarkdown, setupPrompts } from '../src/guideContent.js'

process.chdir(import.meta.dirname)
const archive = '/v0.3.0.tgz'
let server, browser
try {
  let site = process.env.SITE_URL
  if (!site) {
    const app = express()
    app.get('/docs', (_req, res) => res.sendFile(resolve('dist/docs.html')))
    app.get('/playbooks', (_req, res) => res.sendFile(resolve('dist/playbooks.html')))
    app.use(express.static('dist', { extensions: ['html'] }))
    app.use((_req, res) => res.status(404).sendFile(resolve('dist/404.html')))
    server = app.listen(0, '127.0.0.1')
    await once(server, 'listening')
    site = 'http://127.0.0.1:' + server.address().port
  }
  const get = async (url) => {
    const r = await fetch(site + url)
    assert.equal(r.status, 200, url)
    return r
  }
  const read = (file) => readFileSync('../' + file, 'utf8')
  const missing = await fetch(site + '/docs/unknown-chapter')
  assert.equal(missing.status, 404)
  assert.equal(await missing.text(), readFileSync('dist/404.html', 'utf8'))
  const checkText = async (url, type) => {
    const response = await get(url)
    assert.ok(response.headers.get('content-type')?.startsWith(type), url + ' content type')
    return response.text()
  }
  const index = await checkText('/llms.txt', 'text/plain')
  assert.match(index, /verification\.md#catch-layout-defects-before-approval/)
  assert.match(index, /verification\.md#test-a-failed-save/)
  assert.match(index, /maintenance\.md#recover-a-silent-stage/)
  assert.match(index, /verification\.md#reuse-test-suites/)
  assert.match(index, /verification\.md#run-checks-on-mola/)
  assert.equal(await (await get('/examples/factory-loop.yaml')).text(), read('server/factory-loop.yaml'))
  assert.ok(index.startsWith('# Tiny Dept. ' + JSON.parse(read('package.json')).version))
  const full = await checkText('/llms-full.txt', 'text/plain')
  assert.equal(await checkText('/license.txt', 'text/plain'), read('LICENSE'))
  assert.ok(index.includes('https://tinydept.dev/license.txt'))
  assert.ok(full.includes(read('LICENSE').trimEnd()))
  const prompts = setupPrompts(read('docs/agent-setup.md'))
  for (const [target, prompt] of Object.entries(prompts)) {
    const path = '/prompts/' + target + '.txt'
    assert.ok(index.includes('https://tinydept.dev' + path))
    assert.equal(await checkText(path, 'text/plain'), prompt + '\n')
  }
  const chapters = readdirSync('../docs').filter((name) => name.endsWith('.md'))
  for (const path of [
    'README.md',
    'docs/reference/README.md',
    ...chapters.map((name) => 'docs/' + name),
  ]) {
    assert.ok(index.includes('https://tinydept.dev/' + path), path)
    const raw = await checkText('/' + path, 'text/markdown')
    assert.ok(raw === portableMarkdown(read(path), path), path + ' is out of date')
    for (const [, asset] of raw.matchAll(/https:\/\/tinydept\.dev(\/images\/[a-z-]+\.webp)/g)) {
      assert.deepEqual(Buffer.from(await (await get(asset)).arrayBuffer()), readFileSync('dist' + asset))
    }
    if (path !== 'README.md') assert.ok(full.includes(raw.trim()), path + ' missing from full guide')
  }
  console.log('Markdown, index, full guide and all three agent prompts passed')
  for (const [asset, width, height] of [
    ['preview', 1200, 630],
    ['x', 1200, 600],
  ]) {
    const path = '/social/' + asset + '.png'
    const response = await get(path)
    assert.match(response.headers.get('content-type'), /^image\/png/)
    const image = Buffer.from(await response.arrayBuffer())
    assert.deepEqual([image.readUInt32BE(16), image.readUInt32BE(20)], [width, height])
    assert.deepEqual(image, readFileSync('dist' + path))
  }
  const filmResponse = await get('/launch.mp4')
  assert.match(filmResponse.headers.get('content-type'), /^video\/mp4/)
  assert.deepEqual(Buffer.from(await filmResponse.arrayBuffer()), readFileSync('dist/launch.mp4'))
  assert.deepEqual(
    Buffer.from(await (await get('/office.png')).arrayBuffer()),
    readFileSync('dist/social/preview.png'),
  )
  console.log('Published artwork, preserved preview URL and film verified')
  const bytes = Buffer.from(await (await get(archive)).arrayBuffer())
  assert.deepEqual(bytes, readFileSync('dist' + archive))
  const hash = createHash('sha256').update(bytes).digest('hex')
  assert.equal((await (await get(archive + '.sha256')).text()).split(' ')[0], hash)
  assert.equal((await fetch(site + '/api/workspaces')).status, 404)
  console.log('CLI archive and checksum passed', hash)
  const errors = []
  browser = await chromium.launch({
    channel:
      process.env.CHROME_CHANNEL || (existsSync(chromium.executablePath()) ? undefined : 'chrome'),
  })
  await checkPlaybooks(browser, site)
  const crawler = await browser.newPage({ javaScriptEnabled: false })
  for (const path of [
    '/',
    ...chapters.map((name) => (name === 'README.md' ? '/docs' : '/docs/' + name.slice(0, -3))),
  ]) {
    await crawler.goto(site + path)
    if (path === '/')
      assert.equal(await crawler.getByText('Personal use only', { exact: true }).count(), 0)
    const meta = (key) =>
      crawler.locator('meta[property="' + key + '"],meta[name="' + key + '"]').getAttribute('content')
    assert.equal(await meta('og:url'), 'https://tinydept.dev' + path)
    assert.equal(await crawler.locator('link[rel=canonical]').getAttribute('href'), await meta('og:url'))
    assert.equal(await meta('og:title'), await crawler.title())
    assert.equal(await meta('twitter:title'), await crawler.title())
    assert.equal(await meta('og:image'), 'https://tinydept.dev/social/preview.png')
    assert.equal(await meta('twitter:card'), 'summary_large_image')
    assert.equal(await meta('twitter:image'), 'https://tinydept.dev/social/x.png')
    for (const key of ['og:image:alt', 'twitter:image:alt', 'og:description', 'twitter:description'])
      assert.ok(await meta(key))
  }
  await crawler.close()
  console.log('Homepage and chapter previews verified without JavaScript')
  for (const width of [1440, 810, 390, 320]) {
    const page = await browser.newPage({
      viewport: { width, height: 844 },
      reducedMotion: width === 1440 ? 'no-preference' : 'reduce',
      permissions: ['clipboard-read', 'clipboard-write'],
    })
    page.setDefaultTimeout(12000)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.url())
    })
    const button = (name) => page.getByRole('button', { name, exact: true })
    const click = (name) => button(name).click()
    const fits = async () =>
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'Overflow at ' + width,
      )
    await page.goto(site)
    await page.locator('canvas').waitFor()
    await page.evaluate(() => document.fonts.ready)
    await fits()
    assert.equal(
      await page.getByRole('link', { name: 'Read the field test' }).getAttribute('href'),
      '/docs/relay',
    )
    assert.equal(
      await page.getByRole('link', { name: 'Feedback', exact: true }).getAttribute('href'),
      '/docs/feedback',
    )
    assert.equal(
      await page.getByRole('link', { name: 'Security', exact: true }).getAttribute('href'),
      '/docs/feedback#report-a-security-issue-privately',
    )
    assert.equal(await page.getByText('Personal use only', { exact: true }).count(), 0)
    const license = page.locator('footer').getByRole('link', { name: 'License', exact: true })
    assert.equal(await license.getAttribute('href'), '/docs/license')
    assert.ok(await license.isVisible())
    const contribute = page.locator('footer').getByRole('link', { name: 'Contribute', exact: true })
    assert.equal(
      await contribute.getAttribute('href'),
      'https://github.com/obaid/tinydept/blob/main/CONTRIBUTING.md',
    )
    assert.ok(await contribute.isVisible())
    const film = button('See how it works')
    await expectVisible(film)
    const bounds = await film.boundingBox()
    assert.ok(bounds.y + bounds.height <= page.viewportSize().height, 'Video requires scrolling')
    assert.ok((await film.innerText()).includes('0:36'))
    assert.equal(await page.locator('video').count(), 0)
    await film.click()
    await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0)
    const player = page.locator('video')
    assert.equal(await player.evaluate((v) => Math.round(v.duration)), 36)
    for (const time of [33, 12]) {
      await player.evaluate((video, t) => {
        video.pause()
        video.currentTime = t
      }, time)
      await page.waitForFunction((t) => {
        const video = document.querySelector('video')
        return !video.seeking && video.readyState >= 2 && Math.abs(video.currentTime - t) < 0.1
      }, time)
    }
    if (width === 390) await page.keyboard.press('Escape')
    else await click('Close')
    await page.locator('video').waitFor({ state: 'detached' })
    await page.waitForFunction(() => document.activeElement?.classList.contains('film'))
    for (const el of await page.locator('button.staff').all()) {
      if (width >= 1200) await expectVisible(el)
      await el.click()
      await page.locator('dialog h2').waitFor()
      await page.keyboard.press('Escape')
    }
    await click('Pet the office cat')
    await page.getByText('+1 morale').waitFor()
    await click('Copy npx tinydept')
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'npx tinydept')
    await click('Set up with your agent')
    const dialog = page.getByRole('dialog', { name: 'Set up with your agent' })
    for (const target of ['local', 'vps', 'team']) {
      if (target === 'vps') await click('Linux VPS')
      if (target === 'team') await click('Team')
      const label = 'Copy ' + (target === 'vps' ? 'VPS' : target) + ' prompt'
      assert.equal(await dialog.locator('pre').textContent(), prompts[target])
      await click(label)
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), prompts[target])
      assert.equal(
        await dialog.getByRole('link').getAttribute('href'),
        '/docs/agent-setup#' + target + '-setup',
      )
      assert.ok(
        await dialog.evaluate((e) => e.scrollWidth <= e.clientWidth),
        'Prompt overflow at ' + width,
      )
    }
    if (width === 390) {
      await click('Local')
      await page.evaluate(() =>
        Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }),
      )
      await click('Copy local prompt')
      const manual = page.getByRole('dialog', { name: 'Copy manually' })
      const selected = await manual
        .locator('textarea')
        .evaluate((el) => el.value.slice(el.selectionStart, el.selectionEnd))
      assert.equal(selected, prompts.local)
      await click('Done')
      await page.evaluate(() => delete navigator.clipboard)
      await dialog.waitFor()
    }
    await page.keyboard.press('Escape')
    await dialog.waitFor({ state: 'detached' })
    await click('Try demo')
    await click('Follow system')
    await click('Revise')
    await click('Manual switch')
    await click('Approve plan')
    await click('Night mode')
    await click('Run checks')
    await click('Add shortcut')
    await page.keyboard.press('d')
    await button('Night mode').waitFor()
    await click('Run checks')
    await expectVisible(button('Approve draft PR'))
    await fits()
    await click('Approve draft PR')
    await page.getByText('Draft PR opened!').waitFor()
    await click('Back to office')
    await page.locator('.ticker a').click()
    await page.waitForURL(site + '/#inside')
    const replay = page.locator('#layout-check')
    const labelClipped = () =>
      replay.locator('.dealPreview b').evaluate((el) => el.scrollWidth > el.clientWidth)
    assert.equal(
      await replay.locator('a').getAttribute('href'),
      '/docs/verification#catch-layout-defects-before-approval',
    )
    assert.match(await replay.innerText(), /Approval blocked/)
    assert.ok(await labelClipped())
    await replay.getByRole('button', { name: 'After Patch' }).click()
    assert.match(await replay.innerText(), /Ready for your review/)
    assert.equal(await labelClipped(), false)
    await fits()
    await replay.getByRole('button', { name: 'Before', exact: true }).click()
    assert.ok(await labelClipped())
    const exampleShift = page.getByRole('group', { name: 'Compare example shifts' })
    assert.equal(await exampleShift.getByText('Observe').getAttribute('aria-pressed'), 'true')
    assert.match(await page.locator('#shift-outcome').innerText(), /Tests passed/)
    await click('Coordinate')
    assert.equal(await exampleShift.getByText('Coordinate').getAttribute('aria-pressed'), 'true')
    assert.match(await page.locator('#shift-outcome').innerText(), /Atlas held this task/)
    await fits()
    await click('Observe')
    const suite = page.locator('#test-suites')
    const mode = suite.getByRole('combobox', { name: 'Suite policy' })
    const fix = suite.getByRole('button', { name: 'Fix heading and recheck' })
    const outcome = suite.locator('#suite-outcome')
    assert.match(await outcome.innerText(), /Approval blocked/)
    await mode.selectOption('Advisory')
    assert.match(await outcome.innerText(), /Review can continue/)
    await mode.selectOption('Off')
    assert.ok(await fix.isDisabled())
    await mode.selectOption('Required')
    await fix.click()
    assert.match(await outcome.innerText(), /Both checks passed/)
    await fits()
    await suite.getByRole('button', { name: 'Show original revision' }).click()
    assert.match(await outcome.innerText(), /Approval blocked/)
    const verificationDemo = page.locator('#verification')
    const locations = verificationDemo.locator('[aria-live] b')
    assert.deepEqual(await locations.allTextContents(), ['Mola Cloud', 'Mola Core'])
    await verificationDemo
      .getByRole('combobox', { name: 'Factory default', exact: true })
      .selectOption('Runner')
    assert.deepEqual(await locations.allTextContents(), ['Runner', 'Mola Core'])
    await verificationDemo.getByRole('combobox', { name: 'Accessibility', exact: true }).selectOption('')
    assert.deepEqual(await locations.allTextContents(), ['Runner', 'Runner'])
    await fits()
    await page.locator('.behaviorExample summary').click()
    await page.getByText(/focus assertion at each end/).waitFor()
    await fits()
    const shiftLinks = ['/docs/shifts', '/docs/shifts#turn-a-correction-into-a-behavior-check']
    assert.deepEqual(
      await page
        .locator('.shiftExample a, .behaviorExample a')
        .evaluateAll((links) => links.map((a) => a.getAttribute('href'))),
      shiftLinks,
    )
    await page.locator('.behaviorExample summary').click()
    const stops = await page.locator('.tabs button').all()
    const destinations = new Set()
    assert.equal(stops.length, 9)
    for (const tab of stops) {
      await tab.click()
      assert.equal(await tab.getAttribute('aria-pressed'), 'true')
      assert.equal(
        await tab.evaluate((el) => getComputedStyle(el).backgroundColor),
        'rgb(185, 250, 147)',
      )
      destinations.add(await page.locator('.tourCopy a').getAttribute('href'))
      await page.locator('.capture img').evaluate((im) => im.decode())
      assert.equal(
        await page.locator('.capture img').evaluate((im) => im.naturalWidth),
        width < 600 ? 698 : 1459,
      )
      await fits()
      await click('Enlarge dashboard screenshot')
      await page.locator('dialog img').evaluate((im) => im.decode())
      await click('Close')
    }
    assert.equal(destinations.size, stops.length)
    assert.ok(destinations.has('/docs/design#connect-repositories-and-knowledge'))
    assert.ok(destinations.has('/docs/design#assign-knowledge-to-stages'))
    assert.ok(destinations.has('/docs/verification#try-the-app-in-the-dashboard'))
    destinations.add('/docs/verification#catch-layout-defects-before-approval')
    destinations.add('/docs/verification#reuse-test-suites')
    destinations.add('/docs/verification#run-checks-on-mola')
    for (const target of shiftLinks) destinations.add(target)
    await click('Copy example')
    const example = await page.evaluate(() => navigator.clipboard.readText())
    assert.match(example, /read-only and wait for my approval/)
    assert.ok(read('docs/setup.md').includes(example))
    assert.deepEqual(
      await page
        .locator('.workflowExample a')
        .evaluateAll((links) => links.map((a) => a.getAttribute('href'))),
      [
        '/docs/verification#reuse-test-suites',
        '/docs/verification#run-checks-on-mola',
        '/docs/team#add-a-factory-to-an-existing-project',
        '/docs/setup#try-a-read-only-documentation-factory',
      ],
    )
    await fits()
    assert.deepEqual(
      await page
        .locator('.setupLinks a')
        .evaluateAll((links) => links.map((a) => a.getAttribute('href'))),
      ['/docs/setup', '/docs/self-hosting', '/docs/team'],
    )
    await click('Copy a setup prompt')
    await dialog.waitFor()
    await click('Close')
    await click('Install')
    assert.equal(await page.locator('dialog code').innerText(), 'npx tinydept')
    assert.equal(await page.locator('dialog a[href="/docs/license"]').count(), 1)
    await click('Close')
    console.log(
      'All desks, demo, keyboard revision, approval, install, film and screenshots passed at',
      width,
    )
    for (const name of chapters) {
      const path = name === 'README.md' ? '' : '/' + name.slice(0, -3)
      await page.goto(site + '/docs' + path)
      assert.equal(
        await page.locator('link[rel="alternate"][type="text/markdown"]').getAttribute('href'),
        'https://tinydept.dev/docs/' + name,
      )
      assert.equal(
        await page.locator('article h1').innerText(),
        readFileSync('../docs/' + name, 'utf8')
          .split('\n')[0]
          .slice(2),
      )
      assert.equal(await page.locator('article a[href^="mailto:"]').count(), 0)
      if (name === 'license.md') {
        assert.ok(await page.getByRole('link', { name: 'full license', exact: true }).isVisible())
        assert.equal(await page.locator('article a[href="https://tinydept.dev/license.txt"]').count(), 2)
        assert.equal(
          await page.locator('article a[href$="CONTRIBUTING.md#submit-a-pull-request"]').count(),
          1,
        )
      }
      if (name === 'feedback.md') {
        for (const path of ['issues/new/choose', 'issues', 'security/advisories/new']) {
          const href = 'https://github.com/obaid/tinydept/' + path
          assert.equal(await page.locator(`article a[href="${href}"]`).count(), 1, href)
        }
      }
      const hrefs = [
        ...read('README.md').matchAll(/https:\/\/tinydept\.dev(\/docs\/[a-z-]+)#([a-z0-9-]+)/g),
      ]
      for (const dest of destinations) {
        const [pathname, anchor] = dest.split('#')
        if (pathname !== '/docs' + path) continue
        if (anchor) assert.equal(await page.locator('article #' + anchor).count(), 1, dest)
        destinations.delete(dest)
      }
      for (const [, chapter, anchor] of hrefs)
        if (chapter === '/docs' + path)
          assert.equal(await page.locator('article #' + anchor).count(), 1, chapter + '#' + anchor)
      await fits()
    }
    assert.deepEqual([...destinations], [], 'Every product tour link must lead to a guide chapter')
    await page.goto(site + '/#verification')
    await page.waitForFunction(() => {
      const heading = document.getElementById('verification-heading')?.getBoundingClientRect()
      return heading && heading.top >= 0 && heading.bottom <= innerHeight
    })
    await page.close()
  }
  assert.deepEqual(errors, [])
  console.log('Guide chapters and error checks passed')
} finally {
  await browser?.close()
  server?.close()
}
async function expectVisible(el) {
  const pos = await el.boundingBox()
  assert.ok(
    pos && pos.x >= 0 && pos.x + pos.width <= el.page().viewportSize().width,
    'Cropped ' + (await el.innerText()),
  )
}
