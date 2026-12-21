import React, { useEffect, useRef } from 'react'
import { Keyboard } from '@phosphor-icons/react'

const keys = {
  Backspace: 0xff08,
  Tab: 0xff09,
  Enter: 0xff0d,
  Escape: 0xff1b,
  Delete: 0xffff,
  ArrowLeft: 0xff51,
  ArrowRight: 0xff53,
  ArrowUp: 0xff52,
  ArrowDown: 0xff54,
  Home: 0xff50,
  End: 0xff57,
}

// Use noVNC's keyboard channel so taps and keystrokes stay in order.
export function sendRfbKey(client, event) {
  if (!client || client.viewOnly) return
  if (event.type === 'key') return client.sendKey(keys[event.key], event.key)
  for (const char of event.text) {
    const n = char.codePointAt(0)
    if (char === '\n') client.sendKey(keys.Enter, 'Enter')
    else if (n >= 32) client.sendKey(n < 256 ? n : 0x1000000 + n, 'Unidentified')
  }
}

// The native editing surface only captures the current keystroke or IME
// composition. The remote app owns the value, selection and cursor.
export default function RemoteKeyboard({ screen, areas, send }) {
  const input = useRef()
  function focus() {
    input.current.focus({ preventScroll: true })
    input.current.setSelectionRange(1, 1)
  }
  useEffect(() => {
    const host = screen.current
    let start
    function down(e) {
      start = e.touches.length === 1 ? e.touches[0] : null
    }
    function up(e) {
      const touch = e.changedTouches[0]
      if (
        !start ||
        !touch ||
        Math.hypot(start.clientX - touch.clientX, start.clientY - touch.clientY) > 10
      )
        return
      const frame = e.target.closest('canvas,img')
      if (!frame) return
      const b = frame.getBoundingClientRect()
      const x = (1000 * (touch.clientX - b.left)) / b.width
      const y = (1000 * (touch.clientY - b.top)) / b.height
      if (areas.current?.some(([l, t, r, b]) => x >= l - 1 && x <= r + 1 && y >= t - 1 && y <= b + 1)) {
        // Suppress the synthetic mouse click that would steal focus back.
        if (e.cancelable) e.preventDefault()
        focus()
      } else input.current.blur()
    }
    host.addEventListener('touchstart', down, true)
    host.addEventListener('touchend', up, { capture: true, passive: false })
    return () => {
      host.removeEventListener('touchstart', down, true)
      host.removeEventListener('touchend', up, true)
    }
  }, [screen, areas])
  function forward(el) {
    const text = el.value.replace(/^\u200b/, '')
    if (!el.value) send({ type: 'key', key: 'Backspace' })
    else if (text) send({ type: 'text', text: text.slice(0, 256) })
    el.value = '\u200b'
    el.setSelectionRange(1, 1)
  }
  return (
    <>
      <textarea
        ref={input}
        className="remoteTyping"
        aria-label="Type in the remote browser"
        tabIndex={-1}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        defaultValue={'\u200b'}
        onInput={(e) => {
          if (!e.nativeEvent.isComposing) forward(e.currentTarget)
        }}
        onCompositionEnd={(e) => forward(e.currentTarget)}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (!Object.hasOwn(keys, e.key) || e.nativeEvent.isComposing) return
          e.preventDefault()
          send({ type: 'key', key: e.key })
        }}
      />
      <button
        type="button"
        className="btn"
        onClick={focus}
        title="Show keyboard for the focused field"
        aria-label="Show keyboard"
      >
        <Keyboard size={20} />
      </button>
    </>
  )
}
