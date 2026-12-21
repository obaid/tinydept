import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowClockwise, Monitor, DeviceMobile, Stop } from '@phosphor-icons/react'
import { api } from './common'

function point(e) {
  const rect = e.currentTarget.getBoundingClientRect()
  const clamp = (n) => Math.max(0, Math.min(n, 1))
  return {
    x: clamp((e.clientX - rect.left) / rect.width),
    y: clamp((e.clientY - rect.top) / rect.height),
  }
}

export function LivePreview({ path, expected, onClose }) {
  const dialog = useRef(),
    image = useRef(),
    send = useRef(),
    touch = useRef()
  const [error, fail] = useState('')
  const [mobile, resize] = useState(false)
  const [ready, setReady] = useState(false)
  const [expires, expiry] = useState(null)
  useEffect(() => {
    const el = dialog.current,
      screen = image.current
    el.showModal()
    const abort = new AbortController()
    let id,
      timer,
      busy = false,
      url,
      done = false,
      fastUntil = 0
    const queue = []
    function close() {
      if (!id) return
      fetch('/api/' + path, {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json', 'X-Foundry': '1' },
        body: JSON.stringify({ action: 'close', id }),
      }).catch(() => {})
      id = null
    }
    function lost(e) {
      close()
      if (!done) fail(e.message || 'Preview ended.')
    }
    async function frame() {
      if (!id || busy || done) return
      busy = true
      try {
        const response = await fetch('/api/' + path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Foundry': '1' },
          body: JSON.stringify({ action: 'frame', id, events: queue.splice(0, 16) }),
          signal: abort.signal,
          redirect: 'error',
        })
        if (response.status !== 204) {
          if (!response.ok || response.headers.get('content-type') !== 'image/jpeg')
            throw Error(
              (await response.json().catch(() => ({}))).error ||
                'Connection lost. Sign in again and reopen the preview.',
            )
          const blob = await response.blob()
          if (done) return
          if (url) URL.revokeObjectURL(url)
          url = URL.createObjectURL(blob)
          screen.src = url
        }
        busy = false
        timer = setTimeout(
          frame,
          queue.length ? 0 : document.hidden ? 15000 : Date.now() < fastUntil ? 190 : 1500,
        )
      } catch (e) {
        lost(e)
      }
    }
    send.current = (event) => {
      if (!id || done) return
      const prev = queue.at(-1)
      if (event.type === 'scroll' && prev?.type === 'scroll') {
        for (const k of ['dx', 'dy']) prev[k] = Math.max(-1600, Math.min(1600, prev[k] + event[k]))
      } else if (
        event.type === 'text' &&
        prev?.type === 'text' &&
        prev.text.length + event.text.length <= 512
      )
        prev.text += event.text
      else if (queue.length < 64) queue.push(event)
      else return lost(Error('Too many inputs. Reopen the preview.'))
      fastUntil = Date.now() + 1400
      clearTimeout(timer)
      frame()
    }
    function wheel(e) {
      e.preventDefault()
      const delta = (v) => Math.max(-1600, Math.min(1600, Math.round(v * (e.deltaMode ? 32 : 1))))
      send.current({ type: 'scroll', ...point(e), dx: delta(e.deltaX), dy: delta(e.deltaY) })
    }
    screen.addEventListener('wheel', wheel, { passive: false })
    api(path, { action: 'open', expected })
      .then((session) => {
        id = session.id
        if (done) return close()
        expiry(new Date(session.expires).toLocaleTimeString())
        frame()
      })
      .catch(lost)
    window.addEventListener('pagehide', close)
    return () => {
      done = true
      window.removeEventListener('pagehide', close)
      screen.removeEventListener('wheel', wheel)
      clearTimeout(timer)
      abort.abort()
      close()
      if (url) URL.revokeObjectURL(url)
      el.close()
    }
  }, [path, expected])
  function key(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || e.key === 'Tab') return
    if (e.key.length === 1) send.current({ type: 'text', text: e.key })
    else if (
      [
        'Backspace',
        'Delete',
        'Enter',
        'ArrowLeft',
        'ArrowRight',
        'ArrowDown',
        'ArrowUp',
        'Home',
        'End',
        'PageUp',
        'PageDown',
      ].includes(e.key)
    )
      send.current({ type: 'key', key: e.key })
    else return
    e.preventDefault()
  }
  function change(phone) {
    resize(phone)
    send.current({ type: 'resize', mobile: phone })
  }
  return createPortal(
    <dialog
      ref={dialog}
      className="livePreview"
      aria-label="Live preview"
      onCancel={onClose}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header>
        <h2>Live preview</h2>
        {ready && !error && (
          <div className="liveControls">
            <button className="btn" aria-pressed={!mobile} onClick={() => change(false)}>
              <Monitor /> Desktop
            </button>
            <button className="btn" aria-pressed={mobile} onClick={() => change(true)}>
              <DeviceMobile /> Phone
            </button>
            <button
              className="btn"
              aria-label="Reload preview"
              onClick={() => send.current({ type: 'reload' })}
            >
              <ArrowClockwise />
            </button>
          </div>
        )}
        <button className="btn" onClick={onClose}>
          <Stop /> {error ? 'Close' : 'Stop preview'}
        </button>
      </header>
      <div className="liveDisplay">
        {error ? (
          <p role="alert">{error}</p>
        ) : (
          !ready && <p role="status">Starting an isolated browser on your server…</p>
        )}
        <img
          ref={image}
          hidden={!!error || !ready}
          alt="Interactive preview of this run"
          tabIndex={0}
          draggable={false}
          onLoad={() => setReady(true)}
          onKeyDown={key}
          onPointerDown={(e) => {
            e.currentTarget.focus()
            touch.current = { x: e.clientX, y: e.clientY, scroll: false }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerCancel={() => {
            touch.current = null
          }}
          onPointerMove={(e) => {
            const t = touch.current
            if (!t || e.pointerType === 'mouse') return
            const dy = t.y - e.clientY
            if (!t.scroll && Math.abs(dy) < 5) return
            t.scroll = true
            t.y = e.clientY
            send.current({
              type: 'scroll',
              ...point(e),
              dx: 0,
              dy: Math.max(
                -1600,
                Math.min(
                  1600,
                  Math.round((dy * e.currentTarget.naturalHeight) / e.currentTarget.height),
                ),
              ),
            })
          }}
          onPointerUp={(e) => {
            if (touch.current && !touch.current.scroll && e.button === 0)
              send.current({ type: 'click', ...point(e) })
            touch.current = null
          }}
        />
      </div>
      {ready && !error && (
        <div className="liveTools">
          <form
            className="liveControls"
            onSubmit={(e) => {
              e.preventDefault()
              const field = e.currentTarget.elements.entry
              if (field.value) send.current({ type: 'text', text: field.value })
              field.value = ''
            }}
          >
            <input
              name="entry"
              aria-label="Text to send"
              autoComplete="off"
              maxLength={512}
              placeholder="Tap a field above, then type here"
            />
            <button className="btn" type="submit">
              Send text
            </button>
            {['Tab', 'Enter', 'Backspace'].map((key) => (
              <button
                key={key}
                className="btn"
                type="button"
                onClick={() => send.current({ type: 'key', key })}
              >
                {key}
              </button>
            ))}
          </form>
          <p>Use test data only. This copy closes at {expires}. Capture evidence separately.</p>
        </div>
      )}
    </dialog>,
    document.body,
  )
}
