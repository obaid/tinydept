import React, { useState } from 'react'
import { ArrowUpRight, ClipboardText } from '@phosphor-icons/react'
import { useApp, ago } from './common'
import { suiteFailures, suiteSummary } from './suites.js'
import { decisionTitle } from './attention'
import { deliveryStatus } from './delivery'
import AgentAvatar from './AgentAvatar'
import './today.css'

function Lane({ label, rows, describe, decide = false }) {
  const { go, fullRun, day } = useApp()
  const [expanded, set] = useState(false)
  return (
    <section className="dayLane">
      <h3>
        {label} <small>{rows.length}</small>
      </h3>
      {!rows.length && <small>{decide ? 'No open decisions' : 'Nothing here yet'}</small>}
      {rows.slice(0, expanded ? undefined : 3).map((r) => {
        const waiting = day.dependents.get(r.id)
        return (
          <button
            className="dayRun"
            key={r.id}
            onClick={() => (decide ? go('Inbox', { thread: r.id }) : fullRun(r.id))}
          >
            <AgentAvatar name={r.agentNames?.[0] || 'Scout'} size={26} />
            <span>
              <b>
                #{r.number} · {r.title}
              </b>
              <span>{describe(r)}</span>
              {decide && waiting?.length > 0 && (
                <small>
                  {waiting.length} waiting · {waiting.map((w) => '#' + w.number).join(', ')}
                </small>
              )}
            </span>
            <ArrowUpRight />
          </button>
        )
      })}
      {rows.length > 3 && (
        <button className="link" onClick={() => set(!expanded)}>
          {expanded ? 'Show less' : 'Show all ' + rows.length}
        </button>
      )}
    </section>
  )
}

export function Today() {
  const { f, day, go, root } = useApp()
  const shift = f.shifts?.[0]
  if (!f.runs.length && !shift) return null
  const { decisions, working, automatic, handled } = day
  return (
    <section className="panel today" aria-label="Today">
      <div className="between wrap">
        <h2>Today</h2>
        <div className="actions wrap">
          {!shift && root.actor.owner && !f.factoryState && (
            <button className="link" onClick={() => go('Manager', { view: 'plan' })}>
              <ClipboardText /> Plan a shift
            </button>
          )}
          <button className="link" onClick={() => go('Inbox')}>
            View inbox <ArrowUpRight />
          </button>
        </div>
      </div>
      {shift && (
        <button className="dayRun" onClick={() => go('Manager', { shift: shift.id })}>
          <AgentAvatar name={shift.plan.name} size={26} />
          <span>
            <b>
              {shift.plan.name} · {shift.status === 'ended' ? 'Shift handoff' : 'Shift ' + shift.status}
            </b>
            <span>{shift.assessment.summary}</span>
          </span>
          <ArrowUpRight />
        </button>
      )}
      {!!day.delegated.length && (
        <button
          className="link"
          onClick={() => go('Inbox', { filter: 'All', thread: day.delegated[0].id })}
        >
          {day.delegated.length} assigned to others <ArrowUpRight />
        </button>
      )}
      <div className="dayGrid">
        <Lane
          label={root.actor.role === 'viewer' ? 'Needs the team' : 'Needs you'}
          rows={decisions}
          describe={decisionTitle}
          decide
        />
        <Lane
          label="Working now"
          rows={working}
          describe={(r) =>
            r.shipping
              ? 'Publishing draft'
              : (r.agentNames || []).join(' + ') + ' · ' + (r.stages || [r.stage]).join(' + ')
          }
        />
        <Lane label="Waiting automatically" rows={automatic} describe={(r) => day.reasons.get(r.id)} />
        <Lane
          label="Handled today"
          rows={handled}
          describe={(r) => (deliveryStatus(r) || 'Completed') + ' · ' + ago(r.updated)}
        />
      </div>
    </section>
  )
}

function WorkHistory({ run }) {
  const { go } = useApp()
  const events = (run.activity || []).filter(
    (e) =>
      ['revision', 'test', 'visual'].includes(e.kind) ||
      (e.kind === 'stage' && / (failed|finished|paused for input)$/.test(e.text)),
  )
  if (!events.length) return null
  return (
    <details>
      <summary>Work history ({events.length})</summary>
      <ol>
        {events.slice(-12).map((event, i) => (
          <li key={i}>
            <small>
              {new Date(event.at).toLocaleString()} {event.agent}
            </small>{' '}
            {event.text}
          </li>
        ))}
      </ol>
      <button className="link" onClick={() => go('Activity', { run: run.id })}>
        All run activity <ArrowUpRight />
      </button>
    </details>
  )
}

export function Decision({ run: r, detail }) {
  const { day, fullRun } = useApp()
  const downstream = day.dependents.get(r.id) || []
  const ready = detail?.id === r.id && detail.updated === r.updated
  const test = ready && detail.checks?.at(-1)
  const suites = ready ? suiteSummary(detail) : []
  const failure = ready && !r.intake && !r.questions?.length && suiteFailures(detail)[0]
  const current = test && detail.previewTree && test.tree === detail.previewTree
  const reason = day.reasons.get(r.id)
  const pr = r.pr && r.pull
  return (
    <div className="decision">
      <strong>{reason || decisionTitle(r)}</strong>
      {r.reviewRouting && (
        <small>
          Review owner · {r.reviewRouting.name}
          {r.reviewRouting.fallback ? ' · Previous key revoked' : ''}
        </small>
      )}
      {!r.questions?.length &&
        r.approvalRules?.map((x) => (
          <p key={x.id}>
            Approval required after {x.stage} · {x.text}
          </p>
        ))}
      {pr && (
        <p>
          {r.branch} · {pr.head?.slice(0, 10)} · {deliveryStatus(r)}. Marking ready does not merge the
          PR.
        </p>
      )}
      {ready && detail.hasPatch && (
        <small>
          Revision {detail.previewTree?.slice(0, 10) || 'unavailable'} · Tests{' '}
          {current ? 'exit ' + test.exit : test ? 'from an earlier revision' : 'not run'}
          {suites.length > 0 && ' · ' + suites.length + ' suite checks'}
          {' · '}Agent reports are separate.
        </small>
      )}
      {failure && <small className="warning">{failure}</small>}
      {ready && <WorkHistory run={detail} />}
      {!!downstream.length && (
        <div>
          <small>Dependent runs</small>
          {downstream.map((w) => (
            <button key={w.id} className="link" onClick={() => fullRun(w.id)}>
              #{w.number} · {w.title} <ArrowUpRight />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
