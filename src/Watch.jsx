import RemoteKeyboard, { sendRfbKey } from './RemoteKeyboard'
import React, { useEffect, useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import {
  Play,
  HandPalm,
  ArrowBendUpLeft,
  X,
  MonitorPlay,
  LinkSimple,
  SpinnerGap,
  LockSimple,
} from '@phosphor-icons/react'
import { api, useApp, Toggle } from './common'
import { Evidence } from './Preview'
import AgentAvatar from './AgentAvatar'
import Markdown from './Markdown'
import './watch.css'

function Replay({ review, path, tree }) {
  return (
    <div className="watchReplay">
      <div className="small">
        {review.assisted ? 'Operator assisted' : 'Agent only'} · Separate from approval evidence
      </div>
      {review.report && <Markdown>{review.report}</Markdown>}
      {review.reportError && <p role="alert">{review.reportError}</p>}
      <Evidence path={path} item={review} stale={!!tree && review.tree !== tree} />
    </div>
  )
}

function setupLink(id, room) {
  const url = new URL('/runs/' + id, location.origin)
  for (const key of ['factory', 'workspace']) {
    const value = new URLSearchParams(location.search).get(key)
    if (value) url.searchParams.set(key, value)
  }
  url.searchParams.set('watch', room)
  return url.href
}

export function BrowserReview({ run, refresh, full }) {
  const { f, root } = useApp()
  const path = f.id + '/runs/' + run.id + '/preview'
  const [open, setOpen] = useState(() => full && new URLSearchParams(location.search).get('watch'))
  const [sessions, list] = useState(run.browserSessions || [])
  const [goal, edit] = useState('')
  const [pause, setPause] = useState(true)
  const [mobile, setMobile] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')
  const agent = run.config.agents.find((a) => a.enabled && !a.write && a.stage === 'Verify')
  const stable =
    (!root.nativeServer || (root.nativePreview?.enabled && !root.nativePreview.problem)) &&
    !!run.base &&
    ['Completed', 'Failed', 'Waiting'].includes(run.status) &&
    !run.asking &&
    !run.shipping &&
    !run.benchmark
  const allowed = root.selfHosted && root.actor.role !== 'viewer'
  const latest = run.browserReviews?.at(-1)?.id
  const sync = useRef(refresh)
  sync.current = refresh
  useEffect(() => {
    if (!allowed || open || !run.base || (!stable && run.status !== 'Running')) return
    let done = false,
      timer
    async function check() {
      try {
        const data = await api(path + '?sessions=1')
        if (done) return
        list(data.sessions)
        if (data.latest !== latest || data.error?.session !== run.browserError?.session) sync.current()
      } catch {}
      if (!done) timer = setTimeout(check, run.status === 'Running' ? 1400 : 4500)
    }
    check()
    return () => {
      done = true
      clearTimeout(timer)
    }
  }, [allowed, open, path, run.base, run.status, latest, run.browserError?.session])
  if (!allowed || (!open && !sessions.length && (!agent || !stable) && !latest)) return null
  function close() {
    const url = new URL(location.href)
    if (url.searchParams.has('watch')) {
      url.searchParams.delete('watch')
      history.replaceState(history.state, '', url)
    }
    setOpen(null)
    refresh()
  }
  async function launch(e) {
    e.preventDefault()
    setBusy(true)
    fail('')
    try {
      const data = await api(path, { action: 'walkthrough', goal, pause, mobile, expected: run.updated })
      setOpen(data.id)
    } catch (e) {
      fail(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="watchEntry">
      {sessions.length
        ? sessions.map((s) => (
            <button key={s.id} className="btn primary" type="button" onClick={() => setOpen(s.id)}>
              <MonitorPlay /> Watch {s.name} <span>· Live</span>
            </button>
          ))
        : stable &&
          agent && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                fail('')
                setOpen('new')
              }}
            >
              <MonitorPlay /> Walkthrough with {agent.name}
            </button>
          )}
      {latest && (
        <details>
          <summary>Walkthroughs · {run.browserReviews.length}</summary>
          {[...run.browserReviews].reverse().map((review) => (
            <details key={review.id}>
              <summary>
                {review.by} · {new Date(review.at).toLocaleString()} ·{' '}
                {review.error ? 'Failed step' : 'Finished'}
              </summary>
              <Replay review={review} path={path} tree={run.previewTree} />
            </details>
          ))}
        </details>
      )}
      {open === 'new' ? (
        <WatchDialog onClose={close} title="Start a walkthrough">
          <form className="watchForm" onSubmit={launch}>
            <div className="flex">
              <AgentAvatar name={agent.name} size={32} />
              <strong>{agent.name} · Verify</strong>
            </div>
            <label>
              What should {agent.name} check?
              <textarea
                required
                rows={4}
                value={goal}
                placeholder="Try the search filters and check that Clear filters restores the list."
                maxLength={1200}
                onChange={(e) => edit(e.target.value)}
              />
            </label>
            <Toggle value={pause} set={setPause}>
              Pause after two steps so I can take control
            </Toggle>
            <Toggle value={mobile} set={setMobile}>
              Test at phone width
            </Toggle>
            <p>
              Uses your configured agent to plan and review a recorded session. Only project operators
              and admins can join. Use test data. This won’t change approvals.
            </p>
            {error && <p role="alert">{error}</p>}
            <button type="submit" disabled={busy || !goal.trim()} className="btn primary">
              <Play />
              Start session
            </button>
          </form>
        </WatchDialog>
      ) : open ? (
        <Session path={path} id={open} run={run} onClose={close} />
      ) : null}
    </div>
  )
}

function WatchDialog({ title, children, onClose, wide }) {
  const ref = useRef()
  useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  return createPortal(
    <dialog
      ref={ref}
      className={'watchDialog' + (wide ? ' wideWatch' : '')}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <div className="watchTop">
        <strong>{title}</strong>
        <button type="button" className="icon" aria-label="Close walkthrough" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>,
    document.body,
  )
}

function Session({ path, id, run, onClose }) {
  const [session, set] = useState(null)
  const [result, finish] = useState()
  const [connection, state] = useState('connecting')
  const [version, retry] = useState(0)
  const areas = useRef([])
  const [noteOpen, setNoteOpen] = useState(false)
  const [note, write] = useState('')
  const [error, fail] = useState('')
  const [copied, copy] = useState(false)
  const [pollError, setPollError] = useState(false)
  const [busy, pending] = useState(false)
  const screen = useRef()
  const client = useRef()
  const peer = useRef()
  const change = useRef(0)
  const streaming = !!session?.viewport
  const mine = !!session?.mine
  useEffect(() => {
    let done = false,
      timer
    async function poll() {
      const current = change.current
      try {
        const reply = await api(path, { action: 'watch-status', room: id, peer: peer.current })
        if (done) return
        setPollError(false)
        if (!reply.session) {
          set(null)
          finish(reply)
          return
        }
        if (current === change.current) {
          areas.current = reply.session.areas || []
          set(reply.session)
        }
      } catch {
        if (!done) setPollError(true)
      }
      if (!done) timer = setTimeout(poll, 540)
    }
    poll()
    return () => {
      done = true
      clearTimeout(timer)
    }
  }, [path, id])
  useEffect(() => {
    if (!streaming) return
    let closed = false,
      rfb
    state('connecting')
    async function connect() {
      const { default: RFB } = await import('@novnc/novnc')
      if (closed) return
      const ticket = await api(path, { action: 'connect', room: id })
      if (closed) return
      peer.current = ticket.peer
      const url = new URL('/api/browser/watch', location.href)
      url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
      rfb = new RFB(screen.current, url.href, { wsProtocols: [ticket.protocol] })
      client.current = rfb
      rfb.viewOnly = true
      rfb.scaleViewport = true
      rfb.showDotCursor = true
      // noVNC snaps a rapid second tap within 50 CSS pixels back to the
      // first one. On a scaled tablet this can be a different form control.
      // Send precise primary clicks through the same RFB mouse channel.
      const canvas = screen.current.querySelector('canvas')
      canvas?.addEventListener(
        'gesturestart',
        (event) => {
          if (!rfb || rfb.viewOnly || event.detail?.type !== 'onetap') return
          event.stopImmediatePropagation()
          const { clientX, clientY } = event.detail
          const previous = rfb.focusOnClick
          rfb.focusOnClick = false
          try {
            for (const buttons of [1, 0]) {
              canvas.dispatchEvent(
                new MouseEvent(buttons ? 'mousedown' : 'mouseup', {
                  clientX,
                  clientY,
                  buttons,
                  bubbles: true,
                  cancelable: true,
                }),
              )
            }
          } finally {
            if (rfb) rfb.focusOnClick = previous
          }
        },
        true,
      )
      rfb.addEventListener('connect', () => {
        if (!closed) state('connected')
      })
      rfb.addEventListener('disconnect', () => {
        rfb = null
        if (!closed) {
          client.current = null
          state('lost')
        }
      })
    }
    connect().catch(() => {
      if (!closed) state('lost')
    })
    return () => {
      closed = true
      peer.current = null
      client.current = null
      rfb?.disconnect()
    }
  }, [id, streaming, path, version])
  useEffect(() => {
    if (client.current) client.current.viewOnly = !mine || connection !== 'connected' || pollError
    if (!mine) {
      setNoteOpen(false)
      write('')
    }
  }, [mine, connection, pollError])
  async function action(action, extra = {}) {
    fail('')
    pending(true)
    change.current++
    try {
      const reply = await api(path, { room: id, peer: peer.current, action, ...extra })
      if (reply.id) set(reply)
    } catch (e) {
      fail(e.message)
    } finally {
      change.current++
      pending(false)
    }
  }
  const {
    name = 'Agent',
    phase,
    controller,
    index = 0,
    total,
    label,
    requested,
    events = [],
  } = session || {}
  const connected = connection === 'connected' && !pollError
  const status =
    phase === 'ready'
      ? 'Ready to start'
      : phase === 'waiting'
        ? 'Paused for you'
        : mine
          ? 'You have control'
          : controller
            ? controller + ' has control'
            : phase === 'returning'
              ? 'Handing back'
              : phase === 'planning'
                ? 'Planning browser steps'
                : phase === 'reviewing'
                  ? 'Reviewing the result'
                  : phase === 'opening'
                    ? 'Opening the app'
                    : name + ' is working'
  return (
    <WatchDialog title="Live walkthrough" wide={!result} onClose={onClose}>
      {result ? (
        <div className="watchForm">
          {result.review ? (
            <>
              <h2>Walkthrough complete</h2>
              <Replay review={result.review} path={path} tree={run.previewTree} />
            </>
          ) : (
            <p>{result.error || 'This session has ended.'}</p>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Back to run
          </button>
        </div>
      ) : (
        <>
          <div className="watchInfo">
            <AgentAvatar name={name} size={32} />
            <div>
              <strong>{status === name + ' is working' ? status : name + ' · ' + status}</strong>
              <div className="small">
                {total != null && streaming
                  ? (index < total ? 'Step ' + (index + 1) + ' of ' + total + ' · ' : '') + label
                  : run.title}
              </div>
            </div>
            <button
              type="button"
              className="btn small"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(setupLink(run.id, id))
                  copy(true)
                } catch {
                  fail('Copy the session link from the run page.')
                }
              }}
            >
              <LinkSimple />
              {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
          <div className="watchGlass">
            <div ref={screen} className={'watchFeed' + (mine ? ' driving' : '')} />
            {(!streaming || !connected) && (
              <div className="watchBlank">
                {streaming && connection === 'lost' ? (
                  <button type="button" className="btn" onClick={() => retry(version + 1)}>
                    Reconnect
                  </button>
                ) : (
                  <>
                    <SpinnerGap size={28} />
                    {pollError
                      ? 'Connection interrupted. Retrying…'
                      : !session
                        ? 'Joining…'
                        : streaming
                          ? 'Connecting…'
                          : status}
                  </>
                )}
              </div>
            )}
          </div>
          <div className="watchControls">
            {mine && (
              <div className="watchKeys">
                <RemoteKeyboard
                  screen={screen}
                  areas={areas}
                  send={(event) => sendRfbKey(client.current, event)}
                />
                {['Tab', 'Enter', 'Escape'].map((key) => (
                  <button
                    key={key}
                    type="button"
                    className="btn"
                    onClick={() => sendRfbKey(client.current, { type: 'key', key })}
                  >
                    {key}
                  </button>
                ))}
                {session.guided && (
                  <button
                    className="link"
                    type="button"
                    aria-expanded={noteOpen}
                    onClick={() => setNoteOpen(!noteOpen)}
                  >
                    {noteOpen ? 'Hide note' : 'Add note'}
                  </button>
                )}
              </div>
            )}
            <div className="watchActions">
              {mine && session.guided && noteOpen ? (
                <input
                  aria-label="Note for review"
                  placeholder={'Optional note for ' + name + '’s report'}
                  maxLength={800}
                  value={note}
                  onChange={(e) => write(e.target.value)}
                />
              ) : (
                <div className="small" aria-live="polite">
                  {phase === 'waiting'
                    ? 'Take control to try the app, or let ' + name + ' continue.'
                    : mine
                      ? 'Tap a field to type directly.'
                      : controller
                        ? 'Watching only · ' + controller + ' is using the browser.'
                        : events.at(-1)?.text || 'Preparing the session…'}
                </div>
              )}
              {session?.expires && (
                <span className="watchTime">
                  {Math.max(0, Math.ceil((session.expires - Date.now()) / 1000))}s
                </span>
              )}
              {mine ? (
                <button
                  type="button"
                  disabled={!connected || busy}
                  className="btn primary"
                  onClick={() => action('return', { note })}
                >
                  <ArrowBendUpLeft /> Hand back to {name}
                </button>
              ) : (
                <>
                  {(phase === 'ready' || phase === 'waiting') && (
                    <button
                      type="button"
                      disabled={!connected || busy}
                      className={'btn' + (phase === 'ready' ? ' primary' : '')}
                      onClick={() => action('begin')}
                    >
                      <Play />
                      {phase === 'ready' ? 'Start ' + name : 'Continue'}
                    </button>
                  )}
                  {['working', 'waiting'].includes(phase) && (
                    <button
                      type="button"
                      className="btn primary"
                      disabled={!connected || busy || requested}
                      onClick={() => action('take')}
                    >
                      <HandPalm />
                      {requested ? 'Pausing…' : 'Take control'}
                    </button>
                  )}
                </>
              )}
            </div>
            {error && <div role="alert">{error}</div>}
            <div className="watchSafety">
              <LockSimple /> Recorded · Use test data only
              {session?.guided && !controller && (
                <button
                  type="button"
                  className="link small"
                  onClick={() => action('end-session')}
                  disabled={busy}
                >
                  End session
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </WatchDialog>
  )
}
