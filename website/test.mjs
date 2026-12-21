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
    const film = button('See how it works')
    await expectVisible(film)
    const bounds = await film.boundingBox()
    assert.ok(bounds.y + bounds.height <= page.viewportSize().height, 'Video requires scrolling')
    assert.ok((await film.innerText()).includes('0:36'))
    assert.equal(await page.locator('video').count(), 0)
    await film.click()
    await page.waitForFunction(() => document.querySelector('video')?.currentTime > 0)
    assert.equal(await page.locator('video').evaluate((v) => Math.round(v.duration)), 36)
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
