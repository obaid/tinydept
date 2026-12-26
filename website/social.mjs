// Render at the final pixel grid. Only the two PNGs go to the static host.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const asset = async (file, type = 'image/svg+xml') =>
  'data:' + type + ';base64,' + (await readFile('../launch/assets/' + file)).toString('base64')
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || (existsSync(chromium.executablePath()) ? undefined : 'chrome'),
})
try {
  await mkdir('social', { recursive: true })
  for (const [name, height] of [
    ['preview', 630],
    ['x', 600],
  ]) {
    const page = await browser.newPage({ viewport: { width: 1200, height } })
    await page.setContent(`<!doctype html><meta charset=utf-8><style>
      @font-face{font-family:Pixel;src:url(${await asset('pixel.woff2', 'font/woff2')})}
      @font-face{font-family:Geist;src:url(${await asset('sans.woff2', 'font/woff2')});font-weight:100 900}
      *{margin:0;box-sizing:border-box}
      body{background:radial-gradient(#8c7c4f25 1px,transparent 1.6px) 0 0/6px 6px,#fff8e4;color:#172134;display:grid;align-items:center;height:100vh;font:600 30px Geist}
      header,main,footer{position:absolute;left:68px;right:68px}
      header,footer{display:flex;align-items:center;justify-content:space-between}
      header{top:8%;font:60px/.85 Pixel;letter-spacing:-1px}
      header span{display:flex;align-items:center;gap:15px}
      header img{width:56px}
      i{width:101px;height:24px;background:repeating-linear-gradient(115deg,#fb6239 0 13px,transparent 13px 20px)}
      main{font:142px/.79 Pixel;letter-spacing:-2px}
      aside{position:absolute;right:79px;top:50%;transform:translateY(-50%);width:332px;height:277px;background:radial-gradient(#ffffff18 2px, transparent 2px) 0 0/15px 15px,#1d243a;border:6px solid #172134;box-shadow:11px 11px #fb6239;border-radius:18px}
      aside img{position:absolute;width:132px;filter:drop-shadow(0 7px 0 #0004)}
      .a{top:19px;left:29px}.b{bottom:18px;right:28px}
      .wire{position:absolute;border:6px solid #b9fa93;border-left:none;border-bottom:none;width:75px;top:74px;right:69px;height:44px}
      .wire:after{content:'';position:absolute;width:20px;height:20px;background:#b9fa93;right:-13px;bottom:-3px}
      .wire.back{transform:rotate(180deg);right:auto;top:auto;bottom:69px;left:75px}
      footer{bottom:8%;font-weight:570;letter-spacing:-1.2px;border-top:3px solid;padding-top:19px}
      footer b{background:#b9fa93;padding:1px 10px 4px}
    </style><header><span><img src="${await asset('mark.svg')}">Tiny Dept.</span><i></i></header>
    <main>GitHub issues<br>to draft PRs.</main>
    <aside><img class=a src="${await asset('Scout.svg')}"><div class=wire></div><div class="wire back"></div><img class=b src="${await asset('Lens.svg')}"></aside>
    <footer>Run Claude Code or Codex in your repo.<b>tinydept.dev</b></footer>`)
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: 'social/' + name + '.png' })
    await page.close()
  }
} finally {
  await browser.close()
}
