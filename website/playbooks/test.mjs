import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from 'yaml'
import { config } from '../../server/schema.js'
import { playbooks } from './catalog.mjs'
import { starter } from './blueprint.mjs'

export async function checkPlaybooks(browser, site) {
  const context = await browser.newContext({
    permissions: ['clipboard-read', 'clipboard-write'],
    reducedMotion: 'reduce',
  })
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    const pages = ['/playbooks', ...playbooks.map((b) => '/playbooks/' + b.slug)]
    const index = await (await fetch(site + '/llms.txt')).text()
    const full = await (await fetch(site + '/llms-full.txt')).text()
    const anchors = new Set()
    const checkFile = async (path) => {
      const response = await fetch(site + path)
      assert.equal(response.status, 200, path)
      const bytes = Buffer.from(await response.arrayBuffer())
      assert.deepEqual(bytes, readFileSync('dist' + path), path)
      return bytes
    }
    for (const [i, path] of pages.entries()) {
      const book = playbooks[i - 1]
      const res = await page.goto(site + path)
      assert.equal(res.status(), 200, path)
      const html = await res.text()
      assert.ok(html.includes('<h1>') && html.includes(book?.title || 'Factory Playbooks'), path)
      assert.equal(
        await page.locator('[rel=canonical]').getAttribute('href'),
        'https://tinydept.dev' + path,
      )
      const card = '/social/playbooks/' + (book?.slug || 'index') + '.png'
      assert.equal(
        await page.locator('[property="og:image"]').getAttribute('content'),
        'https://tinydept.dev' + card,
      )
      const png = await checkFile(card)
      assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630])
      const md = (await checkFile(path + '.md')).toString()
      assert.ok(!md.includes('](/'), path)
      assert.equal(await page.locator('.motion').innerText(), 'Play animation')
      for (const link of await page
        .locator('a[href^="/"]')
        .evaluateAll((els) => els.map((e) => e.getAttribute('href'))))
        anchors.add(link)
      if (!book) {
        for (const [filter, total] of [
          ['Guides', 7],
          ['Stories', 3],
          ['All', 10],
        ]) {
          await page.locator('[data-kind="' + filter + '"]').click()
          assert.equal(await page.locator('[data-type]:visible').count(), total)
        }
        await page.locator('.motion').click()
        assert.equal(await page.locator('.motion').innerText(), 'Pause animation')
      } else {
        assert.ok(full.includes(md.trim()) && index.includes(path + '.md'), path)
        const yamlPath = '/examples/' + book.slug + '.yaml'
        const yaml = (await checkFile(yamlPath)).toString()
        const { prompt, settings } = starter(book)
        assert.deepEqual(config.parse(parse(yaml, { maxAliasCount: 0 })), settings)
        assert.deepEqual(
          settings.agents.filter((a) => a.write).map((a) => a.name),
          ['pr-review', 'night-shift'].includes(book.slug) ? [] : ['Patch'],
        )
        assert.ok(settings.agents.some((a) => a.gate && a.stage === 'Verify'))
        assert.equal(await page.locator('a[download]').getAttribute('href'), yamlPath)
        assert.equal(await page.locator('[data-desk]').count(), settings.agents.length)
        await page.locator('[data-desk] summary').first().click()
        assert.equal(
          await page.locator('[data-desk][open] p').innerText(),
          settings.agents[0].instructions,
        )
        for (const [name, expected] of Object.entries({ definition: yaml, prompt, task: book.task })) {
          await page.locator('[data-copy="' + name + '"]').click()
          assert.equal(await page.evaluate(() => navigator.clipboard.readText()), expected)
        }
      }
      for (const width of [320, 390, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 850 })
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          path + ' at ' + width,
        )
      }
    }
    for (const path of anchors) {
      const [file, hash] = path.split('#')
      if (file.startsWith('/docs/') && hash) {
        await page.goto(site + path)
        await page.locator('#' + hash).waitFor({ state: 'attached', timeout: 5000 })
      } else if (file !== '/') assert.ok((await fetch(site + file)).ok, file)
    }
    await page.goto(site + '/playbooks/solo-founder#queue')
    const next = page.locator('#next')
    const press = async () => page.keyboard.press('Enter')
    await next.focus()
    await press()
    await press()
    assert.ok(await page.evaluate(() => document.activeElement === document.body))
    assert.match(await page.locator('#focusReport').textContent(), /left the queue/)
    await page.locator('[data-mode=fixed]').click()
    await press()
    await press()
    assert.ok(await page.locator('#prev:focus').count())
    await press()
    await press()
    assert.ok(await page.locator('#next:focus').count())
    assert.deepEqual(errors, [])
    console.log(
      'Playbooks passed. Ten static articles, share cards, Markdown, docs links, validated YAML, copied prompts, responsive layouts and keyboard recovery.',
    )
  } finally {
    await context.close()
  }
}
