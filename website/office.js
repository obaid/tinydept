// Hand-drawn on a logical pixel grid. The set is cached and the cast animates separately.
const ink = '#22243d',
  dark = '#363651',
  white = '#fff9df'
const colors = ['#54ebbc', '#b69aff', '#6cbaff', '#ffa846', '#b8ed66', '#ff91ad']
const shades = ['#258e84', '#7651ab', '#3875bf', '#ce5636', '#599c40', '#c74c72']
export function office(canvas, night, reduced, acting, pet, roster) {
  const paint = colors.map((c, i) => roster?.[i]?.tint ?? c)
  const shade = shades.map((c, i) => (roster?.[i] ? shades[roster[i].style] : c))
  const ctx = canvas.getContext('2d')
  const bg = document.createElement('canvas')
  bg.width = canvas.width
  bg.height = canvas.height
  let g = bg.getContext('2d')
  function r(x, y, w, h, c) {
    g.fillStyle = c
    g.fillRect(x, y, w, h)
  }
  function box(x, y, w, h, c, b = ink) {
    r(x, y, w, h, b)
    r(x + 1, y + 1, w - 2, h - 2, c)
  }
  const wood = night ? '#9f5650' : '#ce7752',
    sand = night ? '#efa464' : '#ffcb83',
    panel = night ? '#633e4a' : '#a75e4e'
  const light = night ? '#f6b969' : '#fff0ba'
  let seed = 31
  const rand = (n) => (seed = (seed * 16807) % 2147483647) % n
  function leaf(x, y, s = 1) {
    r(x, y - 14 * s, 2, 15 * s, '#18483f')
    for (let i = 0; i < 5; i++) {
      let a = x + (i === 4 ? -1 : i % 2 ? -5 : 2) * s,
        b = y - (7 + i * 3) * s
      r(a, b, 4 * s, 5 * s, '#235749')
      r(a - s, b + s, 6 * s, 3 * s, '#235749')
      r(a, b, 3 * s, 3 * s, i % 2 ? '#59a447' : '#86c74d')
      r(a, b, 2 * s, s, '#c9e464')
    }
    box(x - 4 * s, y - 4 * s, 10 * s, 5 * s, panel)
    box(x - 5 * s, y - 6 * s, 12 * s, 3 * s, wood)
    r(x - 4 * s + 1, y - 6 * s + 1, 6 * s, 1, sand)
    r(x - 3 * s, y - 3 * s, 2 * s, 3 * s, '#f99a57')
  }
  function shelf(x, y, w) {
    box(x, y, w, 4, wood)
    r(x + 1, y + 1, w - 2, 1, sand)
    r(x + 3, y + 4, 2, 3, dark)
    r(x + w - 5, y + 4, 2, 3, dark)
    for (let a = x + 2; a < x + w - 4; a += 4) {
      let h = 6 + rand(6)
      box(a, y - h, 5, h + 1, [sand, '#e46445', '#6aa2ac', '#76b99a', white][rand(5)])
      r(a + 1, y - h + 2, 3, 1, ink)
    }
  }
  function window(x, y, w, h) {
    box(x, y, w, h, night ? '#42497e' : '#8adbff')
    r(x + 2, y + 9, w - 4, h - 10, night ? '#605990' : '#c3efff')
    r(x + 2, y + 19, w - 4, h - 20, night ? '#865693' : '#fff0bf')
    for (let a = 0; a < w - 10; a += 8) {
      let b = 15 + rand(21)
      let wall = night ? '#32385d' : ['#81afc0', '#6692ab', '#9dc0c3'][rand(3)]
      r(x + a + 1, y + h - b, 9, b, wall)
      r(x + a + 2, y + h - b - 3, 4, 3, wall)
      for (let j = 2; j < b - 1; j += 4)
        for (let k = 2; k < 8; k += 3)
          if (rand(4)) r(x + a + k, y + h - b + j, 2, 2, rand(4) ? light : dark)
    }
    for (let a = 0; a < 17; a++) {
      r(x + w - 10 - a, y + 2 + a, 4, 1, '#ffffff50')
      r(x + w - 15 - a, y + 2 + a, 1, 1, '#ffffff80')
    }
    r(x + 1, y + 1, w - 2, 2, panel)
    r(x, y + 26, w, 2, dark)
    for (let a = x + 14; a < x + w - 3; a += 14) r(a, y + 1, 2, h - 1, dark)
    box(x - 2, y + h, w + 4, 4, wood)
    r(x - 1, y + h + 1, w + 2, 1, sand)
  }
  // Timber frame and striped canvas awning
  box(5, 18, 506, 99, night ? '#75515b' : '#f7bc77')
  for (let x = 7; x < 510; x += 6) r(x, 21, 1, 80, '#7c384422')
  r(6, 80, 504, 26, panel)
  r(6, 78, 504, 2, wood)
  for (let x = 7; x < 510; x += 6) r(x, 82, 1, 29, '#56284055')
  box(2, 14, 512, 9, wood)
  r(3, 15, 510, 2, sand)
  r(4, 19, 508, 2, panel)
  r(5, 23, 506, 4, '#55274244')
  for (let x = 10; x < 511; x += 28) box(x, 10, 16, 5, panel)
  box(1, 9, 514, 5, dark)
  r(2, 10, 512, 1, '#8a8391')
  for (let x = 4; x < 508; x += 14) {
    let odd = (x - 4) % 28
    r(x, 13, 14, 5, odd ? '#ed6043' : white)
    r(x + 1, 18, 12, 2, odd ? '#aa3c39' : '#e8ab64')
  }
  for (let x of [6, 168, 344, 502]) {
    box(x, 22, 8, 92, panel)
    r(x + 1, 22, 2, 89, wood)
    r(x + 2, 23, 1, 87, sand)
    for (let a of [22, 95, 106]) box(x - 1, a, 10, 4, wood)
  }
  for (let x of [18, 116, 180, 291, 356, 453]) window(x, 29, 44, 46)
  shelf(65, 53, 45)
  shelf(231, 46, 22)
  shelf(405, 54, 28)
  leaf(444, 52)
  // Clock
  box(262, 34, 20, 20, ink)
  box(264, 32, 16, 24, ink)
  r(263, 36, 18, 16, light)
  r(266, 33, 12, 22, light)
  r(271, 37, 2, 8, dark)
  r(272, 43, 6, 2, dark)
  for (let [x, y] of [
    [271, 34],
    [271, 52],
    [264, 43],
    [278, 43],
  ])
    r(x, y, 2, 2, panel)
  for (let [x, y] of [
    [82, 63],
    [242, 57],
    [432, 65],
  ]) {
    box(x - 10, y - 5, 20, 15, '#bf714d', panel)
    for (let i = 0; i < 3; i++) {
      r(x - 8 + i * 5, y - 3 + (i % 2) * 3, 5, 6, ['#ffde69', '#fd926c', white][i])
      r(x - 7 + i * 5, y - 2 + (i % 2) * 3, 3, 1, wood)
    }
  }
  for (const x of [87, 195, 322, 432]) {
    r(x - 1, 21, 2, 9, ink)
    r(x - 4, 28, 8, 2, ink)
    r(x - 6, 30, 12, 2, ink)
    r(x - 8, 32, 16, 2, dark)
    r(x - 5, 34, 10, 2, '#ffffb9')
    r(x - 3, 36, 6, 1, white)
    if (night)
      for (let a = 0; a < 30; a++) r(x - 7 - (a >> 1), 36 + a, 14 + (a >> 1) * 2, 1, '#ffec6824')
  }
  // Floorboards
  box(0, 109, 516, 27, wood)
  for (let y = 110; y < 135; y += 5) {
    r(1, y, 514, 1, sand)
    r(1, y + 4, 514, 1, panel)
    for (let x = 2 + rand(28); x < 498; x += 32) {
      r(x, y, 1, 5, panel)
      r(x + 3, y + 2, rand(13), 1, panel)
      r(x + 15, y + 1, rand(8), 1, '#ffb365')
    }
  }
  box(0, 135, 516, 9, dark)
  r(1, 136, 514, 1, '#69637a')
  for (let x = 8; x < 512; x += 20) r(x, 139, 2, 2, '#6c6477')
  for (let i = 0; i < 6; i++) {
    let x = 58 + i * 80
    r(x - 32, 111, 64, 5, '#67283660')
    box(x - 30, 92, 60, 5, wood)
    r(x - 29, 93, 58, 2, sand)
    box(x - 28, 97, 56, 6, panel)
    for (let a of [x - 28, x + 23]) {
      box(a, 102, 5, 12, panel)
      r(a + 1, 103, 1, 10, sand)
    }
    box(x - 23, 99, 14, 13, wood)
    r(x - 22, 104, 12, 1, panel)
    for (let b of [101, 107]) r(x - 18, b, 4, 1, ink)
    box(x - 7, 95, 14, 6, shade[i])
    r(x - 6, 96, 12, 3, paint[i])
    r(x - 2, 101, 4, 8, ink)
    r(x - 7, 109, 14, 2, ink)
    // Desktop terminal
    box(x + 4, 71, 22, 18, dark)
    r(x + 5, 72, 20, 1, '#827e91')
    r(x + 6, 74, 18, 12, '#132138')
    r(x + 13, 88, 4, 3, ink)
    r(x + 9, 91, 12, 1, ink)
    r(x + 22, 87, 2, 1, paint[i])
    for (let j = 0; j < 4; j++) {
      let a = x + 8 + (j % 3) * 2
      r(a, 76 + j * 2, 4 + rand(6), 1, j % 2 ? paint[i] : white)
    }
    box(x - 4, 90, 13, 3, dark)
    r(x - 2, 91, 9, 1, white)
    if (i % 2 === 0) {
      box(x - 26, 85, 7, 7, white)
      r(x - 25, 86, 5, 1, '#703a36')
      box(x - 28, 86, 4, 4, wood)
      r(x - 25, 87, 2, 4, white)
    } else for (let a = 0; a < 3; a++) box(x - 27 + a, 89 - a * 2, 10, 4, [white, paint[i], sand][a])
  }
  leaf(12, 115, 2)
  leaf(502, 115, 2)
  leaf(176, 113)
  leaf(340, 113)
  // Waste basket, files, and a sleepy resident.
  box(92, 104, 12, 11, '#788494')
  r(91, 104, 14, 2, dark)
  for (let x = 94; x < 102; x += 3) r(x, 107, 1, 6, dark)
  r(95, 102, 4, 2, white)
  for (let i = 0; i < 3; i++) box(404 + i, 112 - i * 4, 20, 5, [paint[2], white, paint[5]][i])
  g = ctx
  function agent(i, x, t, busy) {
    const style = roster?.[i]?.style ?? i
    const typing = busy || !roster
    let y = 68 + (typing ? Math.round(Math.sin(t * 0.43 + i * 3)) : 0)
    const c = paint[i],
      s = shade[i]
    if (busy) {
      r(x - 21, y - 3, 34, 26, c + '40')
      for (let j = 0; j < 3; j++) {
        let a = x - 22 + j * 16,
          b = y + 5 - ((t + j * 11) % 18)
        r(a, b, 3, 1, white)
        r(a + 1, b - 1, 1, 3, white)
      }
    }
    x -= 7
    box(x - 8, 82, 16, 10, s)
    r(x - 6, 83, 12, 7, c)
    box(x - 3, 85, 6, 4, s)
    let h = typing && t % 4 < 2 ? 0 : 1
    for (let a of [-8, 5]) box(x + a, 87 + (a < 0 ? h : 1 - h), 6, 5, c)
    // Antennas, headset, visor, eyes
    const spike = (dx, dy = 0) => {
      r(x + dx - 1, y - 4 + dy, 2, 6, ink)
      box(x + dx - 2, y - 7 + dy, 5, 5, c)
    }
    if (style === 0) spike(0)
    if (style === 1 || style === 4) {
      for (let a of [-8, 5]) {
        box(x + a, y - 4, 5, 7, s)
        r(x + a + (a < 0 ? 1 : 2), y - 5, 2, 3, c)
      }
    }
    if (style === 2) {
      box(x - 7, y - 4, 14, 5, s)
      r(x - 5, y - 4, 10, 2, c)
    }
    if (style === 3) {
      spike(-7, 1)
      spike(7, 1)
    }
    if (style === 5) {
      r(x - 2, y - 3, 6, 4, ink)
      r(x + 2, y - 5, 10, 3, ink)
      r(x + 2, y - 4, 7, 2, c)
    }
    box(x - 14, y + 4, 28, 9, s)
    box(x - 11, y + 1, 22, 14, s)
    box(x - 9, y - 1, 18, 18, s)
    r(x - 10, y + 2, 20, 11, c)
    r(x - 8, y, 16, 15, c)
    r(x - 8, y, 15, 1, white)
    r(x - 10, y + 2, 2, 2, white)
    r(x - 7, y + 4, 16, 8, ink)
    r(x - 5, y + 3, 12, 10, ink)
    for (let a of [-4, 3]) {
      const b = (t + 11 * i + 7) % 53 < 2 ? 1 : 5
      r(x + a, y + 6 + (b === 1 ? 2 : 0), 3, b, c)
      if (b > 1 && (style === 1 || style === 5)) r(x + a + (a < 0 ? 2 : -1), y + 7, 2, 3, c)
    }
    if (typing) r(x + 16 + ((t >> 2) % 10), 84, 2, 1, t % 8 < 5 ? white : ink)
    if (i % 2 === 0)
      for (let j = 0; j < 4; j++)
        r(x - 17 + Math.round(Math.sin(t / 3 + j)), 83 - j * 2, 1, 2, '#fff9dfac')
  }
  let frame,
    last = -1
  function render(time) {
    let t = reduced ? 0 : Math.floor(time / 110)
    if (last !== t) {
      last = t
      ctx.drawImage(bg, 0, 0)
      for (let i = 0; i < 6; i++) {
        const x = 58 + i * 80
        const busy = acting.includes(i)
        if (roster && !busy) r(x + 6, 74, 18, 12, '#14203aca')
        if (roster && !roster[i]) continue
        agent(i, x, t, busy)
        if (busy && roster) {
          r(x + 6, 74, 18, 12, '#16233e')
          for (let j = 0; j < 4; j++)
            r(x + 8, 76 + j * 2, 3 + ((j * 4 + (t >> 1)) % 11), 1, j % 2 ? paint[i] : white)
          r(x + 22, 87, 2, 1, t % 8 < 6 ? '#beff7e' : ink)
        }
      }
      r(237, 126, 39, 2, panel)
      const tail = pet ? 4 : Math.round(Math.sin(t / 4) * 2)
      box(264, 120, 11, 5, wood)
      box(271, 115 - tail, 5, 9 + tail, wood)
      box(246, 115, 22, 12, '#ed7a36')
      r(250, 123, 14, 3, white)
      box(239, 111, 16, 15, '#ff9b3d')
      for (const x of [240, 250]) {
        box(x, 108, 4, 6, '#ef7b33')
        r(x + 1, 113, 2, 3, '#ff9b3d')
        r(x + 1, 117, 2, pet ? 3 : 1, ink)
      }
      r(244, 120, 6, 5, white)
      r(246, 120, 2, 2, ink)
      for (let a = 0; a < 3; a++) r(256 + 4 * a, 116, 2, 4, panel)
      if (pet) {
        let y = 101 - Math.round(2 * Math.sin(t / 2))
        r(240, y, 4, 4, '#fb4160')
        r(245, y, 4, 4, '#fb4160')
        r(242, y + 2, 5, 4, '#fb4160')
        r(244, y + 6, 1, 1, '#fb4160')
      }
      if (night) r(0, 20, 516, 116, '#2b155329')
    }
    if (!reduced) frame = requestAnimationFrame(render)
  }
  render(0)
  return () => cancelAnimationFrame(frame)
}
