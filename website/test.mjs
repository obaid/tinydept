import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import express from 'express'
import { portableMarkdown, setupPrompts } from '../src/guideContent.js'

process.chdir(import.meta.dirname)
const archive = '/v0.3.0.tgz'
let server, browser
try {
  let site = process.env.SITE_URL
  if (!site) {
    const app = express()
    app.get('/docs', (_req, res) => res.sendFile(resolve('dist/docs.html')))
    server = app.use(express.static('dist', { extensions: ['html'] })).listen(0, '127.0.0.1')
    await once(server, 'listening')
    site = 'http://127.0.0.1:' + server.address().port
  }
  const get = async (url) => {
    const r = await fetch(site + url)
    assert.equal(r.status, 200, url)
    return r
  }
  const read = (file) => readFileSync('../' + file, 'utf8')
  const checkText = async (url, type) => {
    const response = await get(url)
    assert.ok(response.headers.get('content-type')?.startsWith(type), url + ' content type')
    return response.text()
  }
  const index = await checkText('/llms.txt', 'text/plain')
  assert.ok(index.startsWith('# Tiny Dept. ' + JSON.parse(read('package.json')).version))
  const full = await checkText('/llms-full.txt', 'text/plain')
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
    if (path !== 'README.md') assert.ok(full.includes(raw.trim()), path + ' missing from full guide')
  }
  console.log('Markdown, index, full guide and both agent prompts passed')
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
  const crawler = await browser.newPage({ javaScriptEnabled: false })
  for (const path of [
    '/',
    ...chapters.map((name) => (name === 'README.md' ? '/docs' : '/docs/' + name.slice(0, -3))),
  ]) {
    await crawler.goto(site + path)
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
  for (const width of [1440, 390, 320]) {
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
    for (const target of ['local', 'vps']) {
      if (target === 'vps') await click('Linux VPS')
      const label = target === 'vps' ? 'Copy VPS prompt' : 'Copy local prompt'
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
      await click('This computer')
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
    for (const tab of await page.locator('.tabs button').all()) {
      await tab.click()
      await page.locator('.capture img').evaluate((im) => im.decode())
    }
    await click('Enlarge dashboard screenshot')
    await click('Close')
    await click('Install')
    assert.equal(await page.locator('dialog code').innerText(), 'npx tinydept')
    await click('Close')
    console.log(
      'All desks, demo, keyboard revision, approval, install, film and screenshots passed at',
      width,
    )
    if (width !== 320)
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
        if (name === 'feedback.md')
          assert.equal(await page.locator('article a[href^="mailto:obaidahmed@gmail.com"]').count(), 2)
        const hrefs = [
          ...read('README.md').matchAll(/https:\/\/tinydept\.dev(\/docs\/[a-z-]+)#([a-z0-9-]+)/g),
        ]
        for (const [, chapter, anchor] of hrefs)
          if (chapter === '/docs' + path)
            assert.equal(await page.locator('article #' + anchor).count(), 1, chapter + '#' + anchor)
        await fits()
      }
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
