import React, { useEffect, useState, useRef } from 'react'
import {
  ArrowUpRight,
  CaretLeft,
  CaretRight,
  Pause,
  Play,
  SpeakerHigh,
  SpeakerSlash,
  X,
} from '@phosphor-icons/react'
import { office } from '../website/office'
import AgentAvatar, { avatarStyle } from './AgentAvatar'
import { useEffects } from './SetupTerminal'
import { useApp, ago } from './common'
import { attribution } from './attribution'
import { WorkBoard, DeskScreen } from './WorkBoard'
import './office.css'

const working = (job) => ['Working', 'Replying'].includes(job.state)
const priority = [
  'Working',
  'Replying',
  'Preparing',
  'Question',
  'Approval',
  'Blocked',
  'Queued',
  'Retry scheduled',
]
const lead = (desk) =>
  desk.jobs.reduce((a, b) => (!a || priority.indexOf(b.state) < priority.indexOf(a.state) ? b : a), null)
const slots = [[], [2], [1, 4], [0, 2, 4], [0, 2, 3, 5], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 5]]

// Subscribe only while Overview is visible. Each wakeup authorizes the next
// snapshot separately, so a detached tab never keeps a session alive.
function useOffice(id) {
  const [feed, set] = useState({ desks: [], state: 'Connecting' })
  useEffect(() => {
    let controller, timer, revision
    const stop = () => {
      clearTimeout(timer)
      controller?.abort()
    }
    async function read() {
      if (document.hidden) return
      const request = (controller = new AbortController())
      const timeout = setTimeout(() => request.abort(), 22000)
      try {
        const res = await fetch(
          '/api/' + id + '/office' + (revision ? '?after=' + encodeURIComponent(revision) : ''),
          {
            headers: { 'X-Foundry': '1' },
            signal: request.signal,
            cache: 'no-store',
          },
        )
        if (controller !== request) return
        if (res.status === 401 || res.status === 403 || res.status === 404) {
          set({ state: 'Unavailable', desks: [] })
          if (res.status === 401) window.dispatchEvent(new Event('signin'))
          return
        }
        if (!res.ok) throw Error('Offline')
        if (res.status === 204) {
          revision = null
        } else {
          const data = await res.json()
          if (controller !== request) return
          revision = data.revision
          set({ ...data, state: 'Live' })
        }
        timer = setTimeout(read, res.status === 204 ? 100 : revision ? 150 : 3000)
      } catch {
        if (controller !== request) return
        revision = null
        set((old) => ({ ...old, state: 'Reconnecting' }))
        timer = setTimeout(read, 2000)
      } finally {
        clearTimeout(timeout)
      }
    }
    function visibility() {
      stop()
      controller = null
      revision = null
      set((old) => ({ ...old, state: 'Connecting' }))
      if (!document.hidden) read()
    }
    document.addEventListener('visibilitychange', visibility)
    read()
    return () => {
      stop()
      controller = null
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [id])
  return feed
}

function OfficeArt({ rows, live, motion, pet }) {
  const ref = useRef(null)
  const roster = JSON.stringify(
    rows.map((d) => {
      if (!d) return null
      const { tint, style } = avatarStyle(d.name)
      return { tint, style, busy: live && d.jobs.some(working) }
    }),
  )
  useEffect(() => {
    const people = JSON.parse(roster)
    const acting = people.flatMap((p, i) => (p?.busy ? [i] : []))
    const canvas = ref.current
    let stop
    function draw() {
      stop?.()
      stop = office(
        canvas,
        document.documentElement.dataset.theme === 'dark',
        !motion,
        acting,
        pet,
        people,
      )
    }
    draw()
    const observer = new MutationObserver(draw)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => {
      observer.disconnect()
      stop?.()
    }
  }, [roster, motion, pet])
  return <canvas ref={ref} width="516" height="144" aria-hidden="true" />
}

function DeskDetails({ desk, dismiss, assignment }) {
  const { fullRun, root, go, refresh, f } = useApp()
  const { activityText } = attribution(root.actor)
  const [pinned, pin] = useState(assignment)
  const job = desk.jobs.find((j) => j.id === pinned) || lead(desk)
  const item = job || desk.recent
  return (
    <section className="deskDetails" aria-label={desk.name + ' activity'}>
      <div className="deskIdentity">
        <AgentAvatar name={desk.name} size={36} />
        <div>
          <strong>{desk.name}</strong>
          <div>
            {desk.stage}
            {desk.archived ? ' · Earlier blueprint' : ''}
            {job
              ? ' · ' +
                (job.cli === 'claude' ? 'Claude Code' : 'Codex') +
                (job.model ? ' · ' + job.model : '')
              : ''}
          </div>
        </div>
        <button aria-label="Close agent details" onClick={dismiss}>
          <X />
        </button>
      </div>
      {!assignment && desk.jobs.length > 1 && (
        <div className="deskAssignments" aria-label="Assignments">
          {desk.jobs.map((j) => (
            <button key={j.id} aria-pressed={j === job} onClick={() => pin(j.id)}>
              #{j.number} · {j.state}
            </button>
          ))}
        </div>
      )}
      {item ? (
        <>
          <div className="deskTask">
            <div>
              <small>{job ? job.state : 'Last handoff · ' + ago(item.at)}</small>
              <strong>
                #{item.number} · {item.title}
              </strong>
            </div>
            <button
              className="btn"
              onClick={async () => {
                if (!f.runs.some((r) => r.id === item.id)) await refresh()
                fullRun(item.id)
              }}
            >
              Open run <ArrowUpRight />
            </button>
          </div>
          <DeskScreen key={item.id + '-' + item.step} item={item} step={item.step} />
          {job?.detail && (
            <p>
              {job.state === 'Blocked' ? 'Waiting on ' : ''}
              {job.detail}
            </p>
          )}
          {job?.events.length > 0 && (
            <ol className="deskLog" aria-label="Latest events">
              {job.events.map((event, i) => (
                <li key={event.at + '-' + i}>
                  <time>{new Date(event.at).toLocaleTimeString()}</time>
                  <span>{event.kind}</span>
                  <code>{activityText(event)}</code>
                </li>
              ))}
            </ol>
          )}
        </>
      ) : (
        <p>
          {desk.enabled ? 'No assignments yet.' : 'This stage is disabled.'}{' '}
          <button className="link" onClick={() => go('Blueprint')}>
            View blueprint <ArrowUpRight />
          </button>
        </p>
      )}
    </section>
  )
}

function Floor({ desks, live, selection, select, motion, play }) {
  const area = useRef(),
    timer = useRef()
  const [pet, setPet] = useState(false)
  const rows = Array(6).fill(null)
  desks.forEach((d, i) => {
    rows[slots[desks.length][i]] = d
  })
  const active = desks.find((d) => d.jobs.some(working))
  const initial = desks.find((d) => d.key === selection) || active || desks[0]
  const [manual, pan] = useState(false)
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    if (manual || !initial) return
    const target = area.current.querySelectorAll('.deskButton')[desks.indexOf(initial)]
    if (target)
      area.current.scrollTo({
        left: target.offsetLeft - area.current.clientWidth / 2,
        behavior: motion ? 'smooth' : 'instant',
      })
  }, [initial?.key, manual])
  return (
    <div
      className="officeScroll"
      ref={area}
      onTouchMove={() => pan(true)}
      onWheel={(e) => {
        if (e.deltaX) pan(true)
      }}
    >
      <div className="officeFloor">
        <OfficeArt rows={rows} live={live} motion={motion} pet={pet} />
        {rows.map((d, i) => {
          if (!d) return null
          const task = lead(d)
          const busy = live && d.jobs.some(working)
          const state = !live ? 'Offline' : task?.state || (d.enabled ? 'Idle' : 'Disabled')
          const same = d.jobs.length > 1 && d.jobs.every((j) => j.state === state)
          const status =
            !live || !task
              ? state
              : same
                ? state + ' · ' + d.jobs.length + ' runs'
                : state + ' #' + task.number + (d.jobs.length > 1 ? ' +' + (d.jobs.length - 1) : '')
          return (
            <button
              key={d.key}
              className="deskButton"
              data-busy={busy}
              data-paused={live && !!task && !busy}
              aria-pressed={selection === d.key}
              style={{ left: ((51 + 80 * i) * 100) / 516 + '%' }}
              aria-label={d.name + ' · ' + d.stage + ' · ' + status}
              title={d.name + ' · ' + d.stage + ' · ' + status}
              onClick={() => select(d.key)}
            >
              <b>{d.name}</b>
              <span>{status}</span>
            </button>
          )
        })}
        <button
          className="officeCat"
          aria-label="Pet the office cat"
          onClick={() => {
            play([494, 740])
            setPet(true)
            clearTimeout(timer.current)
            timer.current = setTimeout(() => setPet(false), 1900)
          }}
        >
          {pet && <span>+1 morale</span>}
        </button>
      </div>
    </div>
  )
}

export function Office() {
  const { f, go, offline, activityText, filters, setFilters } = useApp()
  const board = filters.view === 'board'
  const [assignment, choose] = useState(null)
  function switchView(view) {
    choose(null)
    setSelected(null)
    setFilters({ view }, false)
  }
  const { desks, state } = useOffice(f.id)
  const { motion, sound, play, toggleSound, toggleMotion } = useEffects()
  const [page, turn] = useState(null),
    [selected, setSelected] = useState(null)
  const live = state === 'Live' && !offline
  const active = desks.filter((d) => d.jobs.some(working))
  const pages = Math.ceil(desks.length / 6)
  const floor = Math.max(0, Math.min(pages - 1, page ?? Math.floor(desks.indexOf(active[0]) / 6)))
  const visible = desks.slice(floor * 6, floor * 6 + 6)
  const desk = board
    ? desks.find((d) => d.key === assignment?.desk && d.jobs.some((j) => j.id === assignment.id))
    : visible.find((d) => d.key === selected)
  const ref = useRef(null)
  const [collapsed, collapse] = useState(() => localStorage.getItem('office.collapsed') === 'yes')
  function select(key) {
    play([523, 659])
    turn(floor)
    setSelected(key === selected ? null : key)
  }
  function dismiss() {
    choose(null)
    ref.current
      .querySelector('.deskButton[aria-pressed=true],.boardChips [aria-pressed=true]')
      ?.focus({ preventScroll: true })
    setSelected(null)
  }
  const newest = active
    .flatMap((d) => d.jobs.filter(working).map((j) => ({ d, j, event: j.events[0] })))
    .sort((a, b) => (b.event?.at || 0) - (a.event?.at || 0))[0]
  const count = active.length
  return (
    <section
      className={'panel teamOffice' + (motion ? '' : ' still')}
      ref={ref}
      aria-label="Team office"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && desk) dismiss()
      }}
    >
      <div className="officeBar">
        <button
          className="officeTitle"
          aria-expanded={!collapsed}
          onClick={() => {
            localStorage.setItem('office.collapsed', collapsed ? 'no' : 'yes')
            collapse(!collapsed)
          }}
        >
          <CaretRight weight="bold" />
          Team office
        </button>
        <span className="officeIndicator" data-live={live}>
          <i />
          {live ? count + ' working' : offline ? 'Offline' : state}
        </span>
        {!collapsed && (
          <div className="boardSwitch">
            <button aria-pressed={!board} onClick={() => switchView(undefined)}>
              Floor
            </button>
            <button aria-pressed={board} onClick={() => switchView('board')}>
              Work board
            </button>
          </div>
        )}
        <div className="officeTools">
          {!board && pages > 1 && (
            <>
              <button
                disabled={!floor}
                aria-label="Previous floor"
                onClick={() => {
                  turn(floor - 1)
                  setSelected(null)
                }}
              >
                <CaretLeft />
              </button>
              <span>
                {floor + 1}/{pages}
              </span>
              <button
                disabled={floor + 1 >= pages}
                aria-label="Next floor"
                onClick={() => {
                  turn(floor + 1)
                  setSelected(null)
                }}
              >
                <CaretRight />
              </button>
            </>
          )}
          <button aria-label={sound ? 'Mute office' : 'Enable office sound'} onClick={toggleSound}>
            {sound ? <SpeakerHigh /> : <SpeakerSlash />}
          </button>
          <button
            aria-label={motion ? 'Pause office motion' : 'Enable office motion'}
            onClick={toggleMotion}
          >
            {motion ? <Pause /> : <Play />}
          </button>
        </div>
      </div>
      {!collapsed && (
        <>
          {board && live && (
            <WorkBoard
              desks={desks}
              selection={assignment}
              select={(a) => choose(a.desk === assignment?.desk && a.id === assignment.id ? null : a)}
            />
          )}
          {!board && desks.length > 0 && (
            <Floor
              key={floor}
              desks={visible}
              live={live}
              motion={motion}
              play={play}
              selection={selected}
              select={select}
            />
          )}
          {!live ? (
            <div className="officeHint">
              {state === 'Connecting'
                ? 'Connecting to the factory…'
                : state === 'Unavailable'
                  ? 'Office unavailable.'
                  : 'Live activity paused. Reconnecting…'}
            </div>
          ) : desk ? (
            <DeskDetails
              key={desk.key + (board ? assignment.id : '')}
              desk={desk}
              assignment={board ? assignment.id : null}
              dismiss={dismiss}
            />
          ) : board ? (
            <div className="officeHint">Select an agent to inspect their work.</div>
          ) : newest ? (
            <button
              className="officeTicker"
              onClick={() => {
                turn(Math.floor(desks.indexOf(newest.d) / 6))
                setSelected(newest.d.key)
              }}
            >
              <AgentAvatar name={newest.d.name} size={22} />
              <strong>
                {newest.d.name} · #{newest.j.number}
              </strong>
              <span>{newest.event ? activityText(newest.event) : newest.j.title}</span>
              <ArrowUpRight />
            </button>
          ) : (
            <div className="officeHint">
              Select a teammate to see their work.
              <button className="link" onClick={() => go('Agents')}>
                Manage agents <ArrowUpRight />
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
