import React from 'react'

// Keep the same face across factories, past runs and stage reordering.
const colors = ['#5afac1', '#bb9aff', '#72bbff', '#ffa953', '#b8f765', '#ff92b8', '#ffdc73', '#80e5ff']
const starters = ['Scout', 'Quill', 'Patch', 'Lens', 'Echo', 'Comet']
const names = [
  ...starters,
  'Pip',
  'Orbit',
  'Bolt',
  'Mochi',
  'Sprocket',
  'Widget',
  'Maple',
  'Dash',
  'Pixel',
  'Kite',
  'Rivet',
  'Miso',
  'Pebble',
  'Cosmo',
  'Clover',
  'Nova',
  'Wren',
  'Tinker',
  'Biscuit',
  'Rusty',
  'Astro',
  'Byte',
  'Sprout',
  'Fig',
  'Pico',
  'Ziggy',
  'Juno',
  'Mint',
  'Otto',
  'Sage',
  'Fizz',
  'Bean',
  'Roo',
]

export function suggestName(agents) {
  const used = new Set(agents.map((a) => a.name.trim().toLowerCase()))
  const choices = names.filter((n) => !used.has(n.toLowerCase()))
  return choices[Math.floor(Math.random() * choices.length)]
}

const hats = [
  'M7 5V2H6V0H9V2H8V5Z',
  'M3 6V1H5V3H7V5H9V3H11V1H13V6Z',
  'M4 5V2H6V1H10V2H12V5Z',
  'M3 6V2H2V0H5V2H4V6ZM12 6V2H11V0H14V2H13V6Z',
  'M5 5V2H3V1H6V3H10V1H13V2H11V5Z',
  'M6 5V3H8V1H13V2H11V3H10V5Z',
]
const eyes = [
  'M5 8H7V11H5ZM9 8H11V11H9Z',
  'M4 9H5V8H7V10H4ZM9 8H11V9H12V10H9Z',
  'M4 8H7V11H4ZM9 8H12V11H9Z',
  'M6 8H10V11H6ZM5 9H11V10H5Z',
  'M5 8H7V11H5ZM9 9H12V10H9Z',
  'M4 8H6V9H7V11H5V10H4ZM9 9H10V8H12V10H11V11H9Z',
]

export function avatarStyle(name) {
  const key = name.trim().toLowerCase()
  const preset = starters.findIndex((s) => s.toLowerCase() === key)
  let hash = 0
  for (const c of key) hash = (Math.imul(hash, 31) + c.codePointAt(0)) >>> 0
  const tint = colors[(preset < 0 ? hash : preset) % colors.length]
  const style = (preset < 0 ? hash >>> 4 : preset) % hats.length
  const face = eyes[(preset < 0 ? hash >>> 8 : preset) % eyes.length]
  return { tint, style, face }
}

export default function AgentAvatar({ name, size = 24 }) {
  const { tint, style, face } = avatarStyle(name)
  const hat = hats[style]
  return (
    <svg
      className="bot"
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      fill={tint}
    >
      <path d={hat} />
      <path d="M3 4H13V5H14V7H16V12H14V14H12V15H4V14H2V12H0V7H2V5H3Z" />
      <path fill="#fff" opacity=".55" d="M3 4H13V5H3ZM2 5H3V7H2ZM0 7H1V10H0Z" />
      <path
        fill="#090b17"
        opacity=".32"
        d="M1 7H2V12H1ZM14 7H15V12H14ZM2 12H3V13H13V12H14V14H12V15H4V14H2Z"
      />
      <path fill="#10111b" d="M4 7H12V8H13V11H12V12H4V11H3V8H4Z" />
      <path d={face} />
      <path fill="#fff" opacity=".6" d="M5 5H8V6H5Z" />
    </svg>
  )
}
