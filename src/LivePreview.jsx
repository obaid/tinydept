import RemoteKeyboard from './RemoteKeyboard'
import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowClockwise,
  Monitor,
  DeviceMobile,
  Stop,
  ArrowUpRight,
  LinkSimple,
  Code,
  CornersOut,
  CornersIn,
  Play,
  X,
  Timer,
} from '@phosphor-icons/react'
import { api, useApp } from './common'
import { ChangeReview } from './Review'

function TimeLeft({ expires }) {
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const left = Math.max(0, Math.ceil((expires - now) / 1000))
  const clock = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0')
  return (
    <span className="liveClock" aria-label={clock + ' remaining'}>
      <Timer />
      {clock}
    </span>
  )
}

function PreviewLink({ id, tree, expanded, expand, linked }) {
  const { runHref, f } = useApp()
  const url = new URL(runHref(id), location.origin)
  url.searchParams.set('factory', f.id)
  url.searchParams.set('live', tree)
  const [copied, setCopied] = useState('')
  useEffect(() => {
    if (copied !== 'yes') return
    const t = setTimeout(() => setCopied(''), 2800)
    return () => clearTimeout(t)
  }, [copied])
  async function copy() {
    try {
      await navigator.clipboard.writeText(url.href)
      setCopied('yes')
    } catch {
      setCopied('manual')
    }
  }
  const Icon = expanded ? CornersIn : CornersOut
  return (
    <>
      <button
        className="btn"
        onClick={copy}
        title="Share this revision. Each person starts a private copy."
      >
        <LinkSimple />
        {copied === 'yes' ? 'Copied' : 'Copy link'}
      </button>
      {!linked && (
        <a
          className="btn"
          aria-label="Open preview in new tab"
          title="Start a fresh copy in a new tab"
          target="_blank"
          rel="noopener noreferrer"
          href={url.href}
        >
          <ArrowUpRight />
        </a>
      )}
      <button
        className="btn"
        aria-label={expanded ? 'Exit full screen' : 'Full screen'}
        title={expanded ? 'Exit full screen' : 'Full screen'}
        onClick={() => expand(!expanded)}
      >
        <Icon />
      </button>
      {copied === 'manual' && (
        <input
          aria-label="Preview link"
          className="liveLink"
          readOnly
          value={url.href}
          onFocus={(e) => e.target.select()}
        />
      )}
    </>
  )
}

function point(e) {
  const rect = e.currentTarget.getBoundingClientRect()
  const clamp = (n) => Math.max(0, Math.min(n, 1))
  return {
    x: clamp((e.clientX - rect.left) / rect.width),
    y: clamp((e.clientY - rect.top) / rect.height),
  }
}

export function LivePreview({ runPath, run, expected, linkedTree, unavailable, onClose }) {
  const path = runPath + '/preview'
  // Never launch a project merely by navigating to a shared URL.
  const [start, begin] = useState(expected)
  const [expanded, expand] = useState(!!linkedTree)
  const [changes, showChanges] = useState(false)
  const [tree, revision] = useState('')
  const stale = linkedTree && run.previewTree && linkedTree !== run.previewTree
  const dialog = useRef(),
    image = useRef(),
    send = useRef(),
    touch = useRef(),
    areas = useRef([])
  const [error, fail] = useState('')
  const [mobile, resize] = useState(false)
  const [ready, setReady] = useState(false)
  const [expires, expiry] = useState(null)
  useEffect(() => {
    const el = dialog.current
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    if (start == null) return
    const screen = image.current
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
        areas.current = JSON.parse(response.headers.get('X-Preview-Fields') || '[]')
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
    api(path, { action: 'open', expected: start, tree: linkedTree })
      .then((session) => {
        id = session.id
        if (done) return close()
        revision(session.tree)
        expiry(session.expires)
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
    }
  }, [path, start, linkedTree])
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
  const active = ready && !error
  const split = changes && active && run.hasPatch && (!run.previewTree || run.previewTree === tree)
  return createPortal(
    <dialog
      ref={dialog}
      className={'livePreview' + (expanded ? ' expanded' : '')}
      aria-label="Live preview"
      onCancel={onClose}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header>
        <div className="liveTitle">
          <h2>Live preview</h2>
          <span>Run #{run.number}</span>
        </div>
        <div className="liveControls">
          {active && (
            <PreviewLink
              id={run.id}
              tree={tree}
              expanded={expanded}
              expand={expand}
              linked={!!linkedTree}
            />
          )}
          <button className="btn" onClick={onClose}>
            {error || start == null ? (
              <>
                <X /> Close
              </>
            ) : (
              <>
                <Stop /> Stop preview
              </>
            )}
          </button>
        </div>
      </header>
      {active && (
        <div className="liveToolbar">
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
              title="Reload preview"
              onClick={() => send.current({ type: 'reload' })}
            >
              <ArrowClockwise />
            </button>
          </div>
          <div className="liveControls">
            <code>{tree.slice(0, 8)}</code>
            {run.hasPatch && (!run.previewTree || run.previewTree === tree) && (
              <button className="btn" aria-pressed={changes} onClick={() => showChanges(!changes)}>
                <Code /> Changes
              </button>
            )}
          </div>
        </div>
      )}
      <div className={'liveWorkspace' + (split ? ' split' : '')}>
        <div className="liveDisplay">
          {error ? (
            <div className="liveLaunch">
              <p role="alert">{error}</p>
              <a
                className="link"
                href="/docs/verification#prepare-the-preview"
                target="_blank"
                rel="noreferrer"
              >
                Preview setup guide <ArrowUpRight />
              </a>
            </div>
          ) : start == null ? (
            <div className="liveLaunch">
              <Monitor size={32} />
              <h2>{run.title}</h2>
              <code>Revision {linkedTree.slice(0, 8)}</code>
              {unavailable || stale ? (
                <p role="alert">
                  {unavailable ||
                    'This link is for an older revision. Close it to review the current run.'}
                </p>
              ) : (
                <>
                  <p>
                    Start a private copy for 15 minutes. Your interactions stay in this tab and won’t
                    affect the review.
                  </p>
                  <button className="btn primary" onClick={() => begin(run.updated)}>
                    <Play />
                    Start live preview
                  </button>
                </>
              )}
            </div>
          ) : (
            !ready && <p role="status">Starting an isolated browser on the runner…</p>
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
        {split && (
          <section className="livePatch" aria-label="Preview changes">
            <ChangeReview inline path={runPath} number={run.number} />
          </section>
        )}
      </div>
      {active && (
        <div className="liveTools">
          <div className="liveControls">
            <RemoteKeyboard screen={image} areas={areas} send={(event) => send.current(event)} />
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
          </div>
          <p>
            Use test data only.{' '}
            {location.protocol === 'https:'
              ? 'Links let authorized reviewers start their own copy.'
              : 'Links use this dashboard address. Remote reviewers need their own SSH tunnel.'}
          </p>
          <TimeLeft expires={expires} />
        </div>
      )}
    </dialog>,
    document.body,
  )
}
