import React from 'react'

// Tiny sprite illustrations. Each unit is one pixel on the artwork grid.
const palettes = [
  ['#102e28', '#176552', '#30ad81', '#5afac1', '#b6ffe0'],
  ['#2c2549', '#5c458d', '#9670de', '#bb9aff', '#e2d4ff'],
  ['#112e48', '#28558d', '#468dd5', '#72bbff', '#c3ebff'],
  ['#462a21', '#924825', '#da722e', '#ffa953', '#ffe1ac'],
  ['#273b18', '#507f28', '#8cc744', '#b8f765', '#eaffbc'],
]
export const shades = ['var(--teal)', 'var(--purple)', 'var(--blue)', 'var(--amber)', 'var(--lime)']
const ink = '#0b0c11',
  iron = '#363b47',
  steel = '#6c7482',
  light = '#afb4c4'
function Sprite({ i }) {
  const [dark, deep, mid, color, hi] = palettes[i]
  const out = []
  const rect = (x, y, w, h, fill) =>
    out.push(<rect key={out.length} {...{ x, y, width: w, height: h, fill }} />)
  const path = (d, fill) => out.push(<path key={out.length} {...{ d, fill }} />)
  const sparkle = (x, y, c) => {
    rect(x, y - 2, 1, 5, c)
    rect(x - 2, y, 5, 1, c)
  }
  const line = (x, y, w, h, c, b) => {
    rect(x, y, w, h, c)
    rect(x, y, w, 1, b)
  }
  const paper = (x, y, w, h) => {
    rect(x - 1, y - 1, w + 2, h + 2, ink)
    rect(x, y, w, h, mid)
    rect(x + 2, y, w - 4, h - 2, hi)
    rect(x, y, w - 2, h - 3, color)
    rect(x, y, w - 2, 2, hi)
    for (let j = 5; j < h - 2; j += 4) rect(x + 4, y + j, w - (j % 3 === 0 ? 13 : 9), 2, deep)
  }
  if (i === 0) {
    // Inbox
    path('M10 34h2v-4h2v-4h2v-4h2v-4h36v4h2v4h2v4h2v4h2v17h-3v3H13v-3h-3z', ink)
    path('M12 35h2v-5h2v-4h2v-4h2v-2h32v2h2v4h2v4h2v5h2v13H12z', deep)
    rect(20, 22, 32, 16, dark)
    paper(23, 10, 26, 24)
    rect(26, 15, 16, 3, deep)
    paper(19, 17, 31, 21)
    paper(23, 25, 31, 18)
    rect(12, 35, 48, 16, mid)
    rect(12, 37, 48, 11, deep)
    rect(14, 39, 43, 10, dark)
    rect(14, 39, 41, 9, deep)
    rect(13, 38, 3, 12, mid)
    rect(57, 38, 3, 10, dark)
    path('M12 34h15v3h3v2h12v-2h3v-3h15v4H46v3h-3v2H29v-2h-3v-3H12z', color)
    rect(13, 34, 13, 2, hi)
    rect(46, 34, 12, 2, hi)
    rect(14, 49, 43, 2, color)
    rect(15, 49, 15, 1, hi)
    rect(30, 45, 12, 2, ink)
    rect(32, 45, 8, 1, color)
    rect(48, 44, 3, 2, color)
    rect(53, 44, 2, 2, hi)
    rect(17, 10, 2, 6, mid)
    rect(52, 6, 2, 8, color)
    rect(55, 12, 2, 6, deep)
    sparkle(11, 19, color)
    sparkle(40, 4, hi)
    rect(26, 5, 2, 2, mid)
  } else if (i === 1) {
    // Layered specification
    rect(16, 14, 31, 39, deep)
    rect(16, 14, 2, 37, mid)
    rect(17, 51, 30, 2, mid)
    rect(19, 10, 31, 40, ink)
    line(20, 11, 30, 38, mid, color)
    rect(21, 47, 30, 2, color)
    path('M23 5h24v3h3v3h3v3h3v33H23Z', ink)
    path('M25 6h20v3h3v3h3v3h3v30H25Z', mid)
    rect(25, 6, 19, 37, color)
    rect(43, 16, 9, 27, color)
    rect(25, 6, 2, 36, hi)
    rect(25, 6, 19, 2, hi)
    rect(43, 7, 2, 11, deep)
    rect(43, 16, 10, 2, deep)
    rect(45, 10, 2, 6, hi)
    rect(47, 12, 2, 4, hi)
    rect(49, 14, 2, 2, hi)
    rect(30, 12, 9, 4, deep)
    for (let j = 0; j < 5; j++) rect(30, 21 + j * 4, [18, 15, 19, 17, 10][j], 2, j % 2 ? mid : deep)
    sparkle(13, 27, hi)
    sparkle(60, 21, color)
    rect(53, 5, 2, 2, mid)
    rect(13, 32, 1, 2, mid)
  } else if (i === 2) {
    // Terminal & keyboard
    rect(26, 40, 19, 8, steel)
    rect(28, 40, 14, 8, iron)
    rect(31, 40, 8, 6, deep)
    rect(22, 46, 27, 4, light)
    rect(22, 48, 27, 2, iron)
    rect(10, 9, 52, 31, ink)
    rect(13, 6, 46, 37, ink)
    rect(12, 9, 48, 30, deep)
    rect(14, 7, 44, 34, mid)
    rect(14, 7, 42, 31, color)
    rect(12, 10, 3, 27, hi)
    rect(14, 7, 41, 2, hi)
    rect(15, 10, 39, 25, mid)
    rect(17, 11, 36, 23, ink)
    rect(19, 13, 32, 19, dark)
    for (let j = 13; j < 32; j += 3) rect(19, j, 32, 1, '#14253c')
    for (let j = 0; j < 4; j++) {
      rect(23 + j * 2, 16 + j * 2, 4, 2, color)
      rect(23 + j * 2, 28 - j * 2, 4, 2, color)
    }
    rect(36, 27, 10, 3, color)
    rect(36, 27, 10, 1, hi)
    rect(14, 37, 42, 3, deep)
    rect(46, 37, 6, 2, hi)
    for (let j = 0; j < 3; j++) rect(17 + j * 3, 37, 2, 2, dark)
    rect(57, 12, 2, 23, deep)
    path('M17 45h36v2h2v2h2v5H13v-5h2v-2h2z', ink)
    line(16, 48, 38, 5, deep, hi)
    line(18, 46, 34, 4, mid, color)
    for (let j = 0; j < 8; j++) rect(20 + j * 4, 47, 3, 1, dark)
    rect(15, 50, 40, 1, color)
    rect(24, 49, 17, 1, hi)
    sparkle(65, 16, color)
    sparkle(7, 32, mid)
  } else if (i === 3) {
    // Loupe
    const disk = (x, y, r, c) => {
      for (let j = -r; j <= r; j++) {
        const span = Math.round(Math.sqrt(r * r - j * j) / 2) * 2
        rect(x - span, y + j, span * 2 + 1, 1, c)
      }
    }
    for (let j = 0; j < 9; j++) {
      rect(42 + j * 2, 32 + j * 2, 10, 6, ink)
      rect(43 + j * 2, 32 + j * 2, 8, 5, j < 3 ? steel : deep)
      rect(44 + j * 2, 32 + j * 2, 6, 3, j < 3 ? light : mid)
      rect(47 + j * 2, 32 + j * 2, 3, 2, j < 3 ? '#edf0f2' : color)
    }
    disk(32, 25, 19, ink)
    disk(32, 26, 18, deep)
    disk(32, 23, 18, mid)
    disk(32, 23, 17, hi)
    disk(32, 24, 16, color)
    disk(32, 24, 14, deep)
    disk(32, 25, 13, ink)
    disk(32, 25, 12, dark)
    rect(21, 20, 2, 7, deep)
    rect(23, 18, 2, 5, deep)
    rect(25, 16, 4, 2, deep)
    for (let j = 0; j < 3; j++) rect(25 + j * 2, 24 + j * 2, 3, 3, hi)
    for (let j = 0; j < 6; j++) rect(29 + j * 2, 28 - j * 2, 3, 3, color)
    sparkle(55, 12, hi)
    sparkle(12, 38, color)
    rect(49, 6, 2, 2, mid)
    rect(18, 45, 2, 2, mid)
  } else {
    // Launch vehicle
    path(
      'M21 26h4v-9h2v-5h3V8h3V5h2V3h2v2h2v3h3v4h3v5h2v9h4v4h3v4h2v12h-5v-3h-4v-2h-5v3H30v-3h-5v2h-4v3h-5V34h2v-4h3z',
      ink,
    )
    for (let j = 0; j < 4; j++) {
      rect(18 + j * 2, 35 - j * 3, 4, 9, mid)
      rect(50 - j * 2, 35 - j * 3, 4, 9, deep)
      rect(18 + j * 2, 35 - j * 3, 2, 6, color)
      rect(50 - j * 2, 35 - j * 3, 2, 6, mid)
    }
    rect(26, 18, 20, 20, mid)
    rect(28, 15, 16, 23, color)
    rect(30, 12, 10, 25, hi)
    rect(42, 15, 2, 22, mid)
    rect(44, 20, 2, 16, deep)
    rect(32, 9, 8, 3, mid)
    rect(34, 6, 4, 3, color)
    rect(35, 4, 2, 3, hi)
    rect(30, 12, 12, 3, mid)
    rect(32, 10, 5, 4, color)
    rect(28, 35, 16, 4, deep)
    rect(30, 35, 10, 2, mid)
    rect(30, 39, 12, 3, steel)
    rect(32, 40, 8, 2, light)
    rect(31, 20, 10, 8, deep)
    rect(33, 18, 6, 12, deep)
    rect(33, 20, 6, 8, ink)
    rect(32, 22, 8, 4, ink)
    rect(33, 21, 3, 3, color)
    rect(31, 44, 10, 3, color)
    rect(33, 47, 6, 4, mid)
    rect(35, 51, 2, 4, color)
    rect(34, 44, 4, 5, hi)
    rect(24, 46, 2, 5, mid)
    rect(46, 44, 2, 8, deep)
    sparkle(17, 17, color)
    sparkle(52, 10, hi)
    rect(57, 23, 2, 2, mid)
    rect(20, 9, 2, 2, deep)
  }
  return (
    <svg viewBox="0 0 72 58" shapeRendering="crispEdges" aria-hidden="true">
      {out}
    </svg>
  )
}
export const Machine = React.memo(Sprite)
