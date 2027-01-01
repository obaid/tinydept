import { chromium } from 'playwright'
import express from 'express'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
process.chdir(resolve(import.meta.dirname, '../..'))
const dir = await mkdtemp(resolve(tmpdir(), 'td-playbook-'))
const out = 'walkthrough/Factory-Playbooks'
await mkdir(out, { recursive: true })
const app = express()
app.use(express.static('website/dist', { extensions: ['html'] }))
const server = app.listen(0, '127.0.0.1')
await once(server, 'listening')
const browser = await chromium.launch({
  channel: existsSync(chromium.executablePath()) ? undefined : 'chrome',
})
try {
  const size = { width: 1280, height: 720 }
  const page = await browser.newPage({
    viewport: size,
    recordVideo: { dir, size },
    colorScheme: 'light',
  })
  await page.goto('http://127.0.0.1:' + server.address().port + '/playbooks/solo-founder')
  // Keep the live example and its handlers. Add subtitles alongside it for the recording.
  await page.evaluate(() => {
    const demo = document.getElementById('queue')
    const brand = document.querySelector('.brand')
    const portrait = document.querySelector('.stamp svg')
    document.body.innerHTML =
      '<header><b>Factory Playbooks &nbsp; / &nbsp; 01</b></header><main><section><h1></h1><p id="caption"></p></section></main><footer><div></div><kbd>Enter ↵</kbd></footer>'
    document.querySelector('header').prepend(brand)
    document.querySelector('main').append(demo)
    document.querySelector('footer div').append(portrait, 'tinydept.dev/playbooks/solo-founder')
    document.querySelector('h1').textContent = 'Two reviewers missed this bug.'
    document.getElementById('caption').textContent =
      'Both approved the change. Try it with just the keyboard.'
    scrollTo(0, 0)
  })
  await page.addStyleTag({
    content: `
    body{height:100vh;padding:0 64px;display:grid;grid-template-rows:108px 1fr 108px}
    header,footer,main,footer div{display:flex;align-items:center;justify-content:space-between}
    header{border-bottom:3px solid;font:600 21px Mono}
    .brand{font-size:50px}
    .brand img{width:50px;height:auto}
    footer{border-top:3px solid;padding:0;margin:0!important;font:600 24px Mono}
    footer svg{height:58px;width:58px;margin-right:18px}
    main{gap:55px}
    section:first-child{flex:1}
    h1{font:760 64px/.99 Geist;letter-spacing:-3.1px;text-wrap:balance}
    #caption{font:510 29px/1.34 Geist;text-wrap:pretty;margin-top:28px}
    #queue{width:564px;padding:25px;margin:0;font-size:23px}
    .eyebrow{font-size:16px}
    .filters button,.key{font-size:21px}
    #focusReport{font-size:20px;min-height:62px}
    kbd{background:#fffdf8;padding:8px 25px;box-shadow:4px 4px;border:2px solid;border-radius:6px}
    kbd.down{background:var(--coral);box-shadow:none;transform:translate(4px,4px)}
    .key:focus{outline:4px solid #d63664;outline-offset:4px}
  `,
  })
  await page.evaluate(() => document.fonts.ready)
  const wait = (ms) => page.waitForTimeout(ms)
  async function say(head, caption) {
    await page.evaluate(
      ([head, caption]) => {
        document.querySelector('h1').textContent = head
        document.getElementById('caption').textContent = caption
      },
      [head, caption],
    )
  }
  async function enter() {
    await page.locator('kbd').evaluate((k) => k.classList.add('down'))
    await page.keyboard.press('Enter')
    await wait(295)
    await page.locator('kbd').evaluate((k) => k.classList.remove('down'))
    await wait(925)
  }
  await wait(3700)
  await page.locator('#next').focus()
  await say('Watch the pink outline.', 'Next has focus. Two presses should take me to the end.')
  await wait(2050)
  await enter()
  await enter()
  assert.equal(await page.evaluate(() => document.activeElement.tagName), 'BODY')
  await say('Where did focus go?', 'Next disabled itself. Pressing Enter again gets me nowhere.')
  await wait(1550)
  await enter()
  await wait(1250)
  await page.locator('[data-mode="fixed"]').click()
  await say('Here’s the fix.', 'When a button turns off, move focus to the other one.')
  await wait(2500)
  await enter()
  await enter()
  assert.ok(await page.locator('#prev:focus').count())
  await say('Now I can go back.', 'Previous already has focus. I can keep pressing Enter.')
  await wait(2400)
  await enter()
  await enter()
  assert.ok(await page.locator('#next:focus').count())
  await say('That’s my review rule.', 'Try the whole trip, both ways, before approving the patch.')
  await wait(4000)
  const raw = await page.video().path()
  await page.close()
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-y',
    '-ss',
    '0.5',
    '-i',
    raw,
    '-an',
    '-c:v',
    'libx264',
    '-crf',
    '17',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    out + '/01-Keyboard-review.mp4',
  ])
} finally {
  await browser.close()
  server.close()
  await rm(dir, { recursive: true, force: true })
}
