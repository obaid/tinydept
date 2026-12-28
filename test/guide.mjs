import { chromium } from 'playwright'
import { portableMarkdown, setupPrompts } from '../src/guideContent.js'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdtempSync, rmSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
const work = mkdtempSync(join(tmpdir(), 'guide-test-'))
const port = 31000 + Math.floor(Math.random() * 20000)
const base = 'http://127.0.0.1:' + port
const chapters = readdirSync('docs').filter((name) => name.endsWith('.md'))
const server = spawn(process.execPath, ['server/index.js'], {
  env: {
    ...process.env,
    PORT: String(port),
    FOUNDRY_HOME: work,
    FOUNDRY_CODEX: resolve('test/fake-codex'),
    FOUNDRY_CLAUDE: resolve('test/fake-claude'),
  },
  stdio: ['ignore', 'pipe', 'inherit'],
})
let browser
try {
  await once(server.stdout, 'data', { signal: AbortSignal.timeout(5000) })
  browser = await chromium.launch({
    channel:
      process.env.CHROME_CHANNEL || (existsSync(chromium.executablePath()) ? undefined : 'chrome'),
  })
  const page = await browser.newPage({
    viewport: { width: 1303, height: 1050 },
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  page.setDefaultTimeout(4000)
  const errors = []
  page.on('pageerror', (e) => {
    console.error(e.message)
    errors.push(e.message)
  })
  await page.goto(base)
  const docs = page.getByRole('link', { name: 'Documentation' })
  await docs.waitFor()
  assert.equal(await docs.getAttribute('href'), '/docs')
  await page.goto(base + '/docs')
  const nav = page.getByRole('navigation', { name: 'Guide chapters' })
  await nav.waitFor()
  assert.equal(await nav.getByRole('link').count(), chapters.length)
  const loop = page.getByRole('group', { name: 'Explore the starter loop' })
  await loop.getByRole('button', { name: 'Verify' }).click()
  await page.getByText(/Lens checks the refresh/).waitFor()
  await page.getByRole('searchbox').fill('sign in')
  await nav.getByRole('link', { name: /Walk through setup/ }).waitFor()
  assert.equal(await nav.getByRole('link', { name: /What belongs where/ }).count(), 0)
  await page.getByRole('searchbox').fill('worktree')
  await nav.getByRole('link', { name: /Dependent tickets.*Connect dependent tickets/i }).click()
  await page.getByRole('heading', { name: 'Connect dependent tickets' }).waitFor()
  await page.getByRole('link', { name: 'ask Lens to record a vote' }).click()
  await page.getByText('Record a vote with Lens', { exact: true }).first().waitFor()
  await page
    .locator('article section')
    .filter({ hasText: 'Record a vote with Lens' })
    .getByRole('button', { name: 'Copy', exact: true })
    .click()
  assert.match(
    await page.evaluate(() => navigator.clipboard.readText()),
    /click Vote\nexact Withdraw vote/,
  )
  await page.getByRole('searchbox').fill('poll GitHub issues')
  await nav.getByRole('link', { name: /Automations.*Poll GitHub issues/i }).click()
  await page.locator('#poll-github-issues').waitFor()
  const external = page.getByRole('link', { name: /GitHub’s webhook setup/ })
  assert.equal(await external.getAttribute('target'), '_blank')
  assert.equal(await external.getAttribute('rel'), 'noopener noreferrer')
  for (const file of chapters) {
    const md = readFileSync(join('docs', file), 'utf8')
    const url = base + '/docs' + (file === 'README.md' ? '' : '/' + file.slice(0, -3))
    const links = [...md.replace(/!\[[^\]]*\]\([^)]+\)/g, '').matchAll(/\]\(([^)]+)\)/g)].map(
      ([, link]) => link,
    )
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 860 })
      await page.goto(url)
      await page.locator('article h1').waitFor()
      const images = page.locator('article .guideImage')
      assert.equal(await images.count(), [...md.matchAll(/!\[/g)].length)
      for (const image of await images.all()) {
        await image.scrollIntoViewIfNeeded()
        await image.locator('img').evaluate((img) => img.decode())
        assert.equal(
          await image.locator('img').evaluate((img) => img.naturalWidth),
          width < 600 ? 698 : 1459,
        )
        await image.click()
        const zoom = page.locator('dialog.guideZoom[open]')
        await zoom.locator('img').evaluate((img) => img.decode())
        await zoom.getByRole('button', { name: 'Close screenshot' }).click()
      }
      const expected = links.map((link) => {
        if (link.startsWith('mailto:')) {
          assert.equal(file, 'feedback.md')
          assert.equal(new URL(link).pathname, 'obaidahmed@gmail.com')
          return link
        }
        if (link.startsWith('https://')) {
          assert.ok(
            [
              'docs.github.com',
              'linear.app',
              'docs.slack.dev',
              'tinydept.dev',
              'docs.docker.com',
              'nodejs.org',
              'cli.github.com',
              'developers.cloudflare.com',
            ].includes(new URL(link).hostname),
            link,
          )
          return link
        }
        const [target, fragment] = link.split('#')
        if (!target) return link
        assert.ok(chapters.includes(target), file + ' has broken link ' + link)
        return (
          '/docs' +
          (target === 'README.md' ? '' : '/' + target.slice(0, -3)) +
          (fragment ? '#' + fragment : '')
        )
      })
      assert.equal(await page.locator('article h1').innerText(), md.split('\n')[0].slice(2))
      const rendered = await page
        .locator('article .md a')
        .evaluateAll((nodes) => nodes.map((a) => a.getAttribute('href')))
      assert.deepEqual(rendered, expected, file + ' link destinations')
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        file + ' overflow at ' + width,
      )
    }
  }
  await page.goto(base + '/docs')
  await page.getByRole('link', { name: 'VPS prompt' }).click()
  await page.waitForURL(base + '/docs/agent-setup#vps-setup')
  const source = readFileSync('docs/agent-setup.md', 'utf8')
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText())
  for (const [target, text] of Object.entries(setupPrompts(source))) {
    await page
      .locator('section')
      .filter({ has: page.locator('#' + target + '-setup') })
      .getByRole('button', { name: 'Copy prompt' })
      .click()
    assert.equal(await clipboard(), text)
  }
  await page.getByRole('button', { name: 'Copy Markdown' }).click()
  assert.equal(await clipboard(), portableMarkdown(source, 'docs/agent-setup.md'))
  await page.goto(base + '/docs/cli')
  await page.locator('article').getByRole('link', { name: 'Check for updates' }).click()
  await page.waitForURL(base + '/docs/setup#check-for-updates')
  await page.waitForFunction(() => {
    const box = document.querySelector('#check-for-updates')?.getBoundingClientRect()
    return box && box.top >= 0 && box.top < innerHeight
  })
  await page.getByRole('button', { name: 'Chapters and search' }).click()
  await nav.getByRole('link', { name: 'Your first run' }).click()
  await page.getByRole('heading', { name: 'Create your first run' }).waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Passed ' +
      chapters.length +
      ' guide chapters, links, desktop and mobile layouts, search, stage explorer and clipboard',
  )
} finally {
  await browser?.close()
  server.kill()
  if (server.exitCode === null && !server.signalCode) await once(server, 'exit')
  rmSync(work, { recursive: true, force: true })
}
