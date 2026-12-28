import React, { useEffect, useState } from 'react'
import AgentAvatar from './AgentAvatar'
import { ago, useApp } from './common'
import { ArrowUpRight, MonitorPlay } from '@phosphor-icons/react'
import { inInbox } from './attention'
import './workboard.css'

// Live jobs come from the same authorized snapshot as the floor. Group by run,
// never by agent name, since an agent can own multiple simultaneous jobs.
export function WorkBoard({ desks, selection, select }) {
  const { fullRun, go, f, activityText } = useApp()
  const cards = new Map()
  for (const d of desks)
    for (const j of d.jobs) {
      if (!cards.has(j.id)) cards.set(j.id, { run: j, assignments: [] })
      cards.get(j.id).assignments.push({ desk: d, job: j })
    }
  for (const run of f.runs)
    if (
      !cards.has(run.id) &&
      (inInbox(run) ||
        run.shipping ||
        (run.approval && run.pr && !run.release && run.pull?.state !== 'MERGED'))
    )
      cards.set(run.id, { run, assignments: [] })
  const columns = [
    ['In progress', []],
    ['Up next', []],
    ['In review', []],
  ]
  for (const card of cards.values()) {
    const { assignments, run } = card
    const active =
      run.shipping ||
      assignments.some(({ job }) => ['Working', 'Preparing', 'Replying'].includes(job.state))
    const next = assignments.some(({ job }) =>
      ['Queued', 'Retry scheduled', 'Blocked'].includes(job.state),
    )
    columns[active ? 0 : next ? 1 : 2][1].push(card)
  }
  return (
    <div className="workBoard" aria-label="Work board">
      {columns.map(([name, items]) => (
        <section key={name}>
          <h3>
            {name} <small>{items.length}</small>
          </h3>
          {!items.length && <small>No runs</small>}
          {items.map(({ run, assignments }) => {
            const event = assignments
              .map((a) => a.job.events[0])
              .filter(Boolean)
              .sort((a, b) => b.at - a.at)[0]
            return (
              <article key={run.id} aria-label={'Run #' + run.number}>
                <button className="boardTask" onClick={() => fullRun(run.id)}>
                  #{run.number} · {run.title} <ArrowUpRight />
                </button>
                <div className="boardChips">
                  {assignments.map(({ desk: d, job: j }) => (
                    <button
                      aria-pressed={selection?.desk === d.key && selection.id === j.id}
                      key={d.key}
                      onClick={() => select({ desk: d.key, id: j.id })}
                    >
                      <AgentAvatar name={d.name} size={20} />
                      {d.name} · {d.stage} · {j.state}
                    </button>
                  ))}
                </div>
                {!assignments.length &&
                  (inInbox(run) ? (
                    <button className="link" onClick={() => go('Inbox', { thread: run.id })}>
                      {run.intake ? 'Review intake' : 'Inspect decision'} <ArrowUpRight />
                    </button>
                  ) : (
                    <small>{run.shipping ? 'Publishing draft' : 'Awaiting merge'}</small>
                  ))}
                {event && (
                  <small>
                    <time>{ago(event.at)}</time> · {activityText(event)}
                  </small>
                )}
              </article>
            )
          })}
        </section>
      ))}
    </div>
  )
}

export function DeskScreen({ item, step }) {
  const { f, fullRun } = useApp()
  const [screen, set] = useState()
  useEffect(() => {
    const path = '/api/' + f.id + '/runs/' + item.id + '/desk/' + step
    let controller,
      timer,
      request = 0
    async function read() {
      const n = ++request
      controller?.abort()
      clearTimeout(timer)
      if (document.hidden) {
        set(undefined)
        return
      }
      controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 6000)
      try {
        const res = await fetch(path, {
          headers: { 'X-Foundry': '1' },
          cache: 'no-store',
          signal: controller.signal,
        })
        if (!res.ok) throw Error()
        const data = await res.json()
        if (n === request) set(data)
      } catch {
        if (n === request) set(null)
      } finally {
        clearTimeout(timeout)
      }
      if (n === request) timer = setTimeout(read, 3000)
    }
    read()
    document.addEventListener('visibilitychange', read)
    return () => {
      request++
      controller?.abort()
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', read)
    }
  }, [f.id, item.id, step])
  if (!screen)
    return <small>{screen === null ? 'Agent screen unavailable' : 'Opening agent screen…'}</small>
  return (
    <div className="deskScreen">
      <div className="between wrap">
        <b>{screen.label}</b>
        <small>{ago(screen.at)}</small>
      </div>
      <pre>{screen.text}</pre>
      {screen.tree && <small>Revision {screen.tree.slice(0, 10)}</small>}
      {screen.room && (
        <button className="btn primary" onClick={() => fullRun(item.id, screen.room)}>
          <MonitorPlay />
          Watch live
        </button>
      )}
    </div>
  )
}
