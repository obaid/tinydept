import React, { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  ChatsCircle,
  CheckCircle,
  Clock,
  GitPullRequest,
  PaperPlaneTilt,
  WarningCircle,
  Tray,
} from '@phosphor-icons/react'
import { api, useApp, ago } from './common'
import { needsAttention, needsPr } from './delivery'
import './inbox.css'

export function Questions({ run, after }) {
  const { f, perform, busy, root } = useApp()
  const [values, set] = useState({})
  const editable = root.actor.role !== 'viewer'
  const answers = run.questions.map((_, i) => values[i] || '')
  const update = (i, value) => set((previous) => ({ ...previous, [i]: value }))
  const path = f.id + '/runs/' + run.id
  const submit = () =>
    perform(
      () => api(path, { action: 'answer', expected: run.updated, answers }),
      after || (() => {}),
      'Answers saved. The stage will run again.',
    )
  return (
    <section className="questions" aria-label="Agent questions">
      {run.questions.map((q, i) => {
        const agent = run.config?.agents[q.step]
        return (
          <div className="ask" key={i}>
            <div className="askMeta">
              {q.agent || agent?.name} · {q.stage || agent?.stage}{' '}
              <span>
                {i + 1} of {answers.length}
              </span>
            </div>
            <h3>{q.question}</h3>
            {q.evidence && <p className="askEvidence">{q.evidence}</p>}
            {q.recommendation && (
              <p className="askAdvice">
                <b>Recommendation</b> {q.recommendation}
              </p>
            )}
            {editable && (
              <>
                {!!q.options.length && (
                  <div className="choices">
                    {q.options.map((option, n) => (
                      <button
                        key={n}
                        className="btn"
                        aria-pressed={answers[i] === option}
                        onClick={() => update(i, option)}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                )}
                <textarea
                  aria-label={'Answer to ' + q.question}
                  rows={2}
                  value={answers[i]}
                  maxLength={2000}
                  disabled={busy}
                  onChange={(e) => update(i, e.target.value)}
                  placeholder="Write your answer…"
                />
              </>
            )}
          </div>
        )
      })}
      {editable ? (
        <div className="askFooter">
          <span>
            Answers are saved to this run. The current stage will run again. Parallel stages repeat
            together.
          </span>
          <button
            className="btn primary"
            onClick={submit}
            disabled={busy || answers.some((v) => !v.trim())}
          >
            <PaperPlaneTilt />
            Send answers
          </button>
        </div>
      ) : (
        <p>Only operators and admins can answer.</p>
      )}
    </section>
  )
}

const categories = ['All', 'Questions', 'Approvals', 'Blocked', 'Failures', 'Answered']
function category(r) {
  if (r.status === 'Blocked') return 'Blocked'
  if (r.questions?.length) return 'Questions'
  if (r.status === 'Failed' || r.shipError) return 'Failures'
  return 'Approvals'
}
export function Inbox() {
  const { f, open } = useApp()
  const [filter, show] = useState('All')
  const items = f.runs.filter(needsAttention).sort((a, b) => a.number - b.number)
  const answered = filter === 'Answered'
  const list = (k) =>
    k === 'Answered'
      ? f.runs.filter((r) => r.answered)
      : k === 'All'
        ? items
        : items.filter((r) => category(r) === k)
  const rows = list(filter)
  return (
    <div className="inbox">
      <div className="inboxTabs" aria-label="Filter inbox">
        {categories.map((k) => (
          <button key={k} aria-pressed={filter === k} onClick={() => show(k)}>
            {k}
            <span>{list(k).length}</span>
          </button>
        ))}
      </div>
      {rows.length === 0 && (
        <div className="panel inboxEmpty">
          <Tray size={36} />
          <h2>
            {filter === 'All'
              ? 'You’re all caught up'
              : answered
                ? 'No answers yet'
                : 'No pending ' + filter.toLowerCase()}
          </h2>
          <p>
            {answered
              ? 'Runs with your answers will appear here.'
              : 'Agent questions, approval requests and failed runs appear here.'}
          </p>
        </div>
      )}
      {rows.map((r) => {
        const blocked = !answered && r.status === 'Blocked',
          ask = !answered && category(r) === 'Questions',
          failed = !answered && category(r) === 'Failures',
          pr = needsPr(r)
        const Icon = answered
          ? CheckCircle
          : ask
            ? ChatsCircle
            : failed
              ? WarningCircle
              : pr
                ? GitPullRequest
                : Clock
        const label = blocked
          ? 'Blocked by ' + r.blockers.map((b) => '#' + b.run).join(', ')
          : answered
            ? 'Answered'
            : ask
              ? 'Needs answers'
              : failed
                ? 'Needs attention'
                : pr
                  ? 'PR #' + r.pr.split('/').at(-1)
                  : r.intake
                    ? 'Intake approval'
                    : (r.stages || [r.stage]).join(' + ') + ' approval'
        return (
          <article className="panel inboxItem" key={r.id}>
            <div className="inboxHeader">
              <div>
                <div className={'inboxLabel ' + (failed ? 'fail' : answered ? 'done' : '')}>
                  <Icon size={17} weight="fill" />
                  {label}
                  <span>
                    Run #{r.number} · {ago(r.updated)}
                  </span>
                </div>
                <h2>{r.title}</h2>
              </div>
              <button className="btn" onClick={() => open('Run', r.id)}>
                {blocked
                  ? 'Manage blockers'
                  : ask || answered
                    ? 'Open run'
                    : failed
                      ? 'Inspect failure'
                      : pr
                        ? 'Review PR #' + r.pr.split('/').at(-1)
                        : 'Review'}{' '}
                <ArrowUpRight />
              </button>
            </div>
            {ask ? (
              <Questions key={r.updated} run={r} />
            ) : (
              <p>
                {blocked
                  ? r.blockers
                      .map(
                        (b) =>
                          '#' +
                          b.run +
                          ' · ' +
                          b.reason +
                          ' · ' +
                          b.by +
                          ' · ' +
                          (b.until === 'confirmed' ? 'Manual confirmation' : 'Wait for success'),
                      )
                      .join('\n')
                  : answered
                    ? r.answered + ' answered request' + (r.answered === 1 ? '' : 's') + ' · ' + r.status
                    : failed
                      ? r.shipError || r.error
                      : pr
                        ? 'Check the current revision and CI results before approving.'
                        : r.intake
                          ? 'Review the external request before starting agents.'
                          : r.reviewers?.join(' + ') + ' submitted work for review.'}
              </p>
            )}
          </article>
        )
      })}
    </div>
  )
}

export function QueueInfo() {
  const { f, open, go, root } = useApp()
  const limit = f.config.maxConcurrentRuns
  const blocked = f.runs.filter((r) => r.status === 'Blocked')
  const queued = f.runs.filter((r) => r.status === 'Queued')
  const held = f.config.holdForReview && f.runs.find((r) => r.status === 'Waiting' && !r.intake)
  const running = f.runs.filter((r) => r.status === 'Running' || r.shipping).length
  return (
    <div className="queueInfo">
      <span>
        {running} of {limit} running · {queued.length} queued
      </span>
      {!!blocked.length && (
        <button className="link" onClick={() => go('Runs', { status: 'Blocked' })}>
          {blocked.length} blocked <ArrowRight />
        </button>
      )}
      {!!queued.length && held && (
        <button className="link" onClick={() => open('Run', held.id)}>
          Run #{held.number} needs input <ArrowRight />
        </button>
      )}
      {root.actor.role === 'admin' && (
        <button className="link" onClick={() => go('Settings')}>
          Run settings <ArrowUpRight />
        </button>
      )}
    </div>
  )
}
