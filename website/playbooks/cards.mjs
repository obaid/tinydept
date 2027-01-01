import { existsSync } from 'node:fs'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { runnerImport } from 'vite'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { playbooks } from './catalog.mjs'

process.chdir(resolve(import.meta.dirname, '..'))
const {
  module: { default: Avatar, avatarStyle },
} = await runnerImport(resolve('../src/AgentAvatar.jsx'), { configFile: false })
const data = async (file) => (await readFile('../launch/assets/' + file)).toString('base64')
const fonts = await Promise.all(
  ['pixel', 'sans', 'mono'].map(
    async (font) =>
      '@font-face{font-family:' +
      font +
      ';font-weight:100 900;src:url(data:font/woff2;base64,' +
      (await data(font + '.woff2')) +
      ')}',
  ),
)
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || (existsSync(chromium.executablePath()) ? undefined : 'chrome'),
})
try {
  await mkdir('social/playbooks', { recursive: true })
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  await page.setContent(`<!doctype html><meta charset=utf-8><style>
    ${fonts.join('')}
    *{margin:0;box-sizing:border-box}
    body{padding:46px 60px 50px;color:#1d243a;background:#fff9e9;display:flex;flex-direction:column;justify-content:space-between;height:100vh}
    header,footer,main,section{display:flex;align-items:center;justify-content:space-between}
    header,footer{font:600 22px mono;text-transform:uppercase;letter-spacing:1.5px}
    section{font:50px pixel;text-transform:none;gap:14px;letter-spacing:0}
    main{gap:45px;border-block:3px solid;height:408px}
    h1{font:750 79px/.99 sans;max-width:750px;letter-spacing:-3.4px;text-wrap:balance}
    aside{margin-right:18px;background:var(--tint);display:grid;justify-items:center;padding:30px 37px 14px;transform:rotate(5deg);border:5px solid;box-shadow:8px 8px 0 #1d243a;font:52px pixel}
    svg{filter:drop-shadow(0 7px 0 #1d243a20)}
    footer span{background:#ffdb8c;padding:7px 13px;border:2px solid #1d243a}
    </style><header><section><img width="52" src="data:image/svg+xml;base64,${await data('mark.svg')}"/>Tiny Dept.</section>Factory Playbooks</header>
    <main><h1></h1><aside></aside></main><footer><span></span>tinydept.dev/playbooks</footer>`)
  for (const b of [
    {
      slug: 'index',
      title: 'Inside a software factory',
      agent: 'Scout',
      number: '01–10',
      audience: 'The collection',
    },
    ...playbooks,
  ]) {
    const avatar = renderToStaticMarkup(React.createElement(Avatar, { name: b.agent, size: 186 }))
    const tint = avatarStyle(b.agent).tint
    await page.evaluate(
      async ({ b, avatar, tint }) => {
        const h = document.querySelector('h1')
        h.textContent = b.title
        h.style.fontSize = ''
        const stamp = document.querySelector('aside')
        stamp.innerHTML = avatar
        stamp.append(b.agent)
        stamp.style.background = 'color-mix(in srgb,' + tint + ' 35%,white)'
        document.querySelector('footer span').textContent = b.number + ' / ' + b.audience
        await document.fonts.ready
        for (let n = 78; h.scrollHeight > 335 && n >= 56; n -= 2) h.style.fontSize = n + 'px'
        if (h.scrollHeight > 335 || h.scrollWidth > 755) throw new Error('Oversized title for ' + b.slug)
      },
      { b, avatar, tint },
    )
    await page.screenshot({ path: 'social/playbooks/' + b.slug + '.png' })
  }
} finally {
  await browser.close()
}
