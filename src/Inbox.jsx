import { Remember } from './ProjectRules'
import { Decision } from './Today'
import { inInbox, brokenPR } from './attention'
import { Findings, VerificationReport } from './Review'
import { Preview } from './Preview'
import { Discussion, Exchange, feedbackLabel, useDraft } from './Discussion'
import Markdown from './Markdown'
import React, { useEffect, useState } from 'react'
import {
  ArrowBendUpLeft,
  ArrowRight,
  ArrowUpRight,
  ChatsCircle,
  CheckCircle,
  Clock,
  GitPullRequest,
  LockSimple,
  PaperPlaneTilt,
  Tray,
  WarningCircle,
} from '@phosphor-icons/react'
import { api, useApp, ago, Select, statusIcons } from './common'
import { shades } from './Machines'
import AgentAvatar from './AgentAvatar'
import { needsPr } from './delivery'
import { group } from './groups'
import './inbox.css'

function Time({ at }) {
  if (!at) return null
  const date = new Date(at)
  return (
    <time dateTime={date.toISOString()} title={date.toLocaleString()}>
      {ago(at)}
    </time>
  )
}

function Question({ q, agent, at, index, count, children }) {
  const color = q.step % shades.length
  return (
    <div className="ask" style={{ '--agent': shades[color] }}>
      <div className="threadSprite">
        <AgentAvatar name={q.agent || agent.name} />
      </div>
      <div className="messageBody">
        <div className="messageText">
          <div className="askMeta">
            <b>{q.agent || agent?.name}</b>
            <span>{q.stage || agent?.stage}</span>
            <Time at={at} />
            {count > 1 && (
              <small>
                {index + 1} of {count}
              </small>
            )}
          </div>
          <div className="questionTitle">
            <Markdown>{q.question}</Markdown>
          </div>
          {q.evidence && <Markdown>{q.evidence}</Markdown>}
          {q.recommendation && (
            <div className="askAdvice">
              <b>Recommendation</b> <Markdown>{q.recommendation}</Markdown>
            </div>
          )}
        </div>
        {children && <div className="threadReply">{children}</div>}
      </div>
    </div>
  )
}

// An agent may ask about a discussion from a previous review. Reuse only
// what the reviewer selects, as an editable answer, never as a stage retry.
function ReplyBox({ question, value, update, earlier, agents, busy }) {
  const field = React.useRef(null)
  const [selected, select] = useState(null)
  const reply = earlier[selected]
  const name = (turn) => agents[turn.step].name
  const over = value.length > 2000
  function insert() {
    update((value.trim() ? value + '\n\n' : '') + reply.reply)
    select(null)
    field.current.focus()
  }
  return (
    <>
      <div className="replyBox">
        <ArrowBendUpLeft size={17} />
        <textarea
          ref={field}
          aria-label={'Answer to ' + question}
          rows={1}
          value={value}
          maxLength={2000}
          aria-invalid={over}
          disabled={busy}
          onChange={(e) => update(e.target.value)}
          placeholder="Write a reply…"
        />
      </div>
      {over && (
        <p className="warning" role="alert">
          Shorten this reply by {value.length - 2000} characters before sending.
        </p>
      )}
      {earlier.length > 0 && (
        <div className="reuseFeedback">
          <button
            className="link"
            type="button"
            aria-expanded={!!reply}
            onClick={() => select(reply ? null : 0)}
          >
            <ChatsCircle /> {reply ? 'Hide earlier feedback' : 'Use earlier feedback'}
          </button>
          {reply && (
            <div className="feedbackEditor">
              <Select label="Earlier reply" value={selected} onChange={select}>
                {earlier.map((turn, i) => (
                  <option key={i} value={i}>
                    {name(turn)} · {agents[turn.step].stage} · {turn.question}
                  </option>
                ))}
              </Select>
              <Markdown>{reply.reply}</Markdown>
              <div className="between wrap">
                <span className="small">Edit your answer before sending.</span>
                <button className="btn" type="button" disabled={busy} onClick={insert}>
                  {value.trim() ? 'Append ' : 'Use '}
                  {name(reply)}’s reply
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  )
}

export function Questions({ run, after, children, detail = run }) {
  const { f, perform, busy, root } = useApp()
  const [draft, save] = useDraft(run)
  const editable = root.actor.role !== 'viewer' && run.reviewRouting?.allowed !== false
  const answers = run.questions.map((_, i) => draft.values?.[i] || '')
  const stages = run.stages ?? group(run).map((i) => run.config.agents[i].stage)
  const ready = answers.filter((v) => v.trim() && v.length <= 2000).length
  const earlier =
    detail?.id === run.id && detail.updated === run.updated
      ? (detail.discussion || [])
          .filter((t) => t.pause !== run.updated && t.reply && !t.error && detail.config.agents[t.step])
          .reverse()
      : []
  const update = (i, value) => save({ values: answers.with(i, value) })
  const path = f.id + '/runs/' + run.id
  const submit = () =>
    perform(
      () => api(path, { action: 'answer', expected: run.updated, answers }),
      () => {
        save(null)
        after?.()
      },
      'Answers saved. The stage will run again.',
    )
  return (
    <section className="questions" aria-label="Agent questions">
      {run.questions.map((q, i) => (
        <Question
          key={i}
          q={q}
          agent={run.config?.agents[q.step]}
          at={run.updated}
          index={i}
          count={answers.length}
        >
          {editable && (
            <>
              {!!q.options.length && (
                <div className="choices">
                  {q.options.map((option, n) => (
                    <button
                      key={n}
                      className="btn"
                      disabled={busy}
                      aria-pressed={answers[i] === option}
                      onClick={() => update(i, option)}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              )}
              <ReplyBox
                question={q.question}
                value={answers[i]}
                update={(value) => update(i, value)}
                earlier={earlier}
                agents={detail?.config?.agents}
                busy={busy}
              />
            </>
          )}
        </Question>
      ))}
      {children}
      {editable ? (
        <div className="askFooter">
          <div>
            <b aria-live="polite">
              {ready === answers.length && <CheckCircle weight="fill" />}
              {ready} of {answers.length} {answers.length === 1 ? 'reply' : 'replies'} ready
            </b>
            <p>Sending restarts {stages.join(' + ') || 'the current stage group'}.</p>
          </div>
          <button
            className="btn primary"
            onClick={submit}
            disabled={busy || run.asking || ready !== answers.length}
          >
            <PaperPlaneTilt /> Send answers
          </button>
        </div>
      ) : (
        <p>Only operators and admins can answer.</p>
      )}
    </section>
  )
}

// Fetch only the selected run. Keep the factory polling response small.
function useThread(run) {
  const { f } = useApp()
  const [detail, setDetail] = useState()
  const [retry, setRetry] = useState(0)
  // Running stages stream log updates that don't change the conversation.
  const version = run.status === 'Running' ? run.answered : run.updated
  useEffect(() => {
    let active = true
    api(f.id + '/runs/' + run.id).then(
      (data) => {
        if (active) setDetail(data)
      },
      () => {
        if (active) setDetail(null)
      },
    )
    return () => {
      active = false
    }
  }, [f.id, run.id, version, run.turns, run.asking, retry])

  return [detail, () => setRetry(retry + 1)]
}
function History({ run, detail, retry }) {
  const { displayName, activityText } = useApp()
  if (detail === null)
    return (
      <button className="link historyRetry" onClick={retry}>
        Couldn’t load earlier messages. Retry
      </button>
    )
  if (!detail) return run.answered ? <p role="status">Loading replies…</p> : null
  const entries = [
    ...(detail.discussion || []).filter((t) => t.pause !== run.updated),
    ...detail.history.filter((h) => h.user),
    ...(detail.activity || []).filter((a) => ['github', 'outcome'].includes(a.kind)),
  ].sort((a, b) => a.at - b.at)
  if (!entries.length) return null
  const messages = (
    <section className="threadHistory" aria-label="Earlier messages">
      {entries.map((h, i) =>
        h.question ? (
          <Exchange key={i} turn={h} agent={detail.config.agents[h.step]} />
        ) : h.decisions ? (
          h.decisions.map((q, j) => (
            <Question
              key={i + '-' + j}
              q={q}
              agent={detail.config.agents[q.step]}
              index={j}
              count={h.decisions.length}
            >
              <div className="sentReply">
                <div className="askMeta">
                  <b>{displayName(h.author) || 'Operator'}</b>
                  <Time at={h.at} />
                </div>
                <Markdown>{q.answer}</Markdown>
                <Remember key={run.id + h.at + j} run={detail} entry={h} index={j} />
              </div>
            </Question>
          ))
        ) : (
          <div key={i} className="threadNote">
            {h.approvedGroup ? <CheckCircle weight="fill" color="var(--lime)" /> : <ChatsCircle />}
            <div>
              <b>{displayName(h.author || h.by) || 'Tiny Dept.'}</b>{' '}
              {h.feedbackTurn != null && <span className="small">· {feedbackLabel(detail, h)}</span>}
              {h.approvedGroup ? 'approved ' + h.approvedGroup : <Markdown>{activityText(h)}</Markdown>}
            </div>
            <Time at={h.at} />
          </div>
        ),
      )}
    </section>
  )
  const count = entries.reduce((n, h) => n + (h.decisions?.length || 1), 0)
  if (!inInbox(run)) return messages
  return (
    <details className="earlierThread">
      <summary>View {count} earlier messages</summary>
      {messages}
    </details>
  )
}

const categories = [
  'For you',
  'All',
  'Questions',
  'Approvals',
  'Evidence',
  'Blocked',
  'Failures',
  'Answered',
]
function category(r) {
  if (r.status === 'Blocked') return 'Blocked'
  if (r.questions?.length) return 'Questions'
  if (r.status === 'Failed' || r.shipError || brokenPR(r)) return 'Failures'
  if (r.verificationHold) return 'Evidence'
  return 'Approvals'
}

function request(r) {
  if (!inInbox(r))
    return {
      icon: statusIcons[r.status] || CheckCircle,
      label: r.status,
      action: 'Open run',
      tone: r.status === 'Completed' ? 'done' : 'inactive',
    }
  switch (category(r)) {
    case 'Evidence':
      return { icon: WarningCircle, label: r.verificationHold, action: 'Review evidence' }
    case 'Blocked':
      return {
        icon: LockSimple,
        label: 'Blocked by ' + r.blockers.map((b) => '#' + b.run).join(', '),
        action: 'Manage blockers',
      }
    case 'Questions':
      return { icon: ChatsCircle, label: 'Needs answers', action: 'Open run' }
    case 'Failures':
      return {
        icon: WarningCircle,
        label: 'Needs attention',
        action: 'Inspect failure',
        tone: 'fail',
        body:
          r.shipError ||
          r.error ||
          (brokenPR(r) ? 'Check the linked pull request before continuing.' : 'This run failed.'),
      }
    default: {
      if (r.intake && r.proposal) return { icon: Clock, label: 'Follow-up approval', action: 'Open run' }
      if (needsPr(r)) {
        const label = 'PR #' + r.pr.split('/').at(-1)
        return {
          icon: GitPullRequest,
          label,
          action: 'Review ' + label,
          body: 'Check the current revision and CI results before approving.',
        }
      }
      return {
        icon: Clock,
        label: r.intake ? 'Intake approval' : (r.stages || [r.stage]).join(' + ') + ' approval',
        action: 'Review',
        body: r.intake
          ? 'Review the external request before starting agents.'
          : (r.reviewers?.join(' + ') || 'The team') + ' submitted work for review.',
      }
    }
  }
}

function Threads({ rows, selected, select, drafts }) {
  return (
    <>
      <nav className="threadList" aria-label="Run threads">
        {rows.map((r) => {
          const { icon: Icon, label, tone } = request(r)
          return (
            <button
              key={r.id}
              aria-current={r === selected ? 'true' : undefined}
              onClick={() => select(r.id)}
            >
              <span className="threadNumber">
                Run #{r.number}
                <Time at={r.updated} />
              </span>
              <strong>{r.title}</strong>
              <span className={'inboxLabel ' + (tone || '')}>
                <Icon weight="fill" />
                {label}
                {!!r.agentNames?.length && !r.intake && (
                  <span className="clip"> · {r.agentNames.join(' + ')}</span>
                )}
              </span>
              {r.reviewRouting && <small>Review · {r.reviewRouting.name}</small>}
              {drafts[r.id]?.updated === r.updated &&
                (drafts[r.id].revision ||
                  drafts[r.id].message ||
                  drafts[r.id].values?.some(Boolean)) && <small>Draft</small>}
            </button>
          )
        })}
      </nav>
      <div className="threadPicker">
        <Select label="Run thread" value={selected.id} onChange={select}>
          {rows.map((r) => (
            <option key={r.id} value={r.id}>
              #{r.number} · {r.title} · {request(r).label}
            </option>
          ))}
        </Select>
      </div>
    </>
  )
}

function BlockingRuns({ run }) {
  const { f, open, displayName } = useApp()
  return (
    <div className="blockingRuns">
      {run.blockers.map((b) => {
        const parent = f.runs.find((r) => r.id === b.id)
        const merged = b.until === 'merged'
        const state =
          parent?.status === 'Waiting'
            ? parent.questions?.length
              ? 'Needs answers'
              : parent?.verificationHold || 'Needs approval'
            : parent?.status
        const condition = merged
          ? !parent?.pr
            ? 'Waiting for a draft PR. This dependency clears after the merge.'
            : 'Waiting for PR #' + parent.pr.split('/').at(-1) + ' to merge.'
          : b.until === 'confirmed'
            ? 'Requires manual confirmation.'
            : 'Clears when this run succeeds.'
        return (
          <section className="blockingRun" key={b.id}>
            <div className="between">
              <span>Run #{b.run}</span>
              <span>{state || 'Unavailable'}</span>
            </div>
            <h3>{parent?.title || 'Run unavailable'}</h3>
            <Markdown>{b.reason}</Markdown>
            <p>{merged && run.blockers.length === 1 && run.mergeWait ? run.mergeWait : condition}</p>
            <div className="between">
              {parent && (
                <button type="button" className="btn primary" onClick={() => open('Run', parent.id)}>
                  Review blocking run{run.blockers.length > 1 ? ' #' + b.run : ''} <ArrowUpRight />
                </button>
              )}
              <span>Added by {b.source === 'triage' ? b.by : displayName(b.by, true)}</span>
            </div>
          </section>
        )
      })}
    </div>
  )
}

function Proposal({ run, detail }) {
  const { f, open, perform, busy, root } = useApp()
  const p = run.proposal
  const decide = (action) =>
    perform(
      () => api(f.id + '/runs/' + run.id, { action, expected: run.updated }),
      null,
      action === 'approve'
        ? 'Follow-up approved. Track run #' + run.number + ' in Runs.'
        : 'Follow-up declined.',
    )
  const ready = detail?.id === run.id && detail.updated === run.updated
  return (
    <>
      <section className="proposalBody">
        <div className="askMeta">
          <AgentAvatar name={p.agent} size={30} />
          <b>{p.agent}</b>
          {p.stage && <span>{p.stage}</span>}
          {p.parentId && (
            <button className="link" onClick={() => open('Run', p.parentId)}>
              Run #{p.parentNumber} <ArrowUpRight />
            </button>
          )}
          <Time at={run.created} />
        </div>
        <h3>Why this matters</h3>
        <Markdown>{p.reason}</Markdown>
        <h3>Proposed task</h3>
        {ready ? (
          <div className="proposalTask">{detail.prompt.slice(run.title.length).trim()}</div>
        ) : (
          <p role="status">{detail === null ? 'Task unavailable.' : 'Loading task…'}</p>
        )}
        {p.dependsOn && <p>Waits for run #{p.dependsOn} to complete. Its changes are not copied.</p>}
      </section>
      <footer className="askFooter">
        <span>Approval queues {run.stage} in a new worktree. Your review gates still apply.</span>
        {root.actor.role !== 'viewer' && run.reviewRouting?.allowed !== false && (
          <div className="actions wrap">
            <button className="btn" disabled={busy || !ready} onClick={() => decide('cancel')}>
              Decline
            </button>
            <button className="btn primary" disabled={busy || !ready} onClick={() => decide('approve')}>
              <CheckCircle />
              Approve follow-up
            </button>
          </div>
        )}
      </footer>
    </>
  )
}

function Thread({ run }) {
  const { open } = useApp()
  const { icon: Icon, label, action, body, tone } = request(run)
  const [detail, refresh] = useThread(run)
  const ready =
    detail &&
    detail.updated === run.updated &&
    !run.intake &&
    run.status === 'Waiting' &&
    !run.questions?.length
  const discussion = detail && detail.updated === run.updated && (
    <Discussion run={detail} refresh={refresh} inThread />
  )
  return (
    <article className="panel inboxItem" aria-label={'Run #' + run.number + ' thread'}>
      <div className="inboxHeader">
        <div>
          <div className="threadNumber">
            Run #{run.number}
            <span className={'inboxLabel ' + (tone || '')}>
              <Icon size={16} weight="fill" />
              {label}
            </span>
          </div>
          <h2>{run.title}</h2>
        </div>
        <button className="btn" onClick={() => open('Run', run.id)}>
          {action} <ArrowUpRight />
        </button>
      </div>
      {run.proposal && run.intake && run.status === 'Waiting' && <Proposal run={run} detail={detail} />}
      {run.status === 'Blocked' && run.blockers?.length > 0 && <BlockingRuns run={run} />}
      {body && (
        <div className="threadNote">
          <Icon />
          <Markdown>{body}</Markdown>
          <Time at={run.updated} />
        </div>
      )}
      {inInbox(run) && <Decision run={run} detail={detail} />}
      {detail?.id === run.id && detail.updated === run.updated && (ready || needsPr(run)) && (
        <VerificationReport run={detail} />
      )}
      {ready && <Findings run={detail} />}
      {category(run) === 'Questions' ? (
        <Questions key={run.id + run.updated} run={run} detail={detail}>
          {discussion}
        </Questions>
      ) : (
        discussion
      )}
      <Preview
        key={run.id}
        run={
          (run.status === 'Blocked' || run.intake) &&
          detail?.id === run.id &&
          detail.updated === run.updated
            ? detail
            : run
        }
        refresh={refresh}
      />
      <History run={run} detail={detail} retry={refresh} />
    </article>
  )
}

export function Inbox() {
  const { f, drafts, filters, setFilters, day } = useApp()
  const selected = filters.thread
  const filter = categories.includes(filters.filter)
    ? filters.filter
    : selected && day.all.some((r) => r.id === selected) && !day.decisions.some((r) => r.id === selected)
      ? 'All'
      : 'For you'
  const select = (thread, replace = false) =>
    setFilters({ filter: filter === 'For you' ? '' : filter, thread }, replace)
  const show = (k) =>
    setFilters(
      { filter: k === 'For you' ? '' : k, thread: list(k).find((r) => r.id === selected)?.id },
      false,
    )
  const items = day.all
  const list = (k) =>
    k === 'For you'
      ? day.decisions
      : k === 'Answered'
        ? f.runs.filter((r) => r.answered)
        : k === 'All'
          ? items
          : items.filter((r) => category(r) === k)
  const rows = list(filter)
  const current = rows.find((r) => r.id === selected) || rows[0]
  // A new incoming run must not replace a conversation in progress.
  useEffect(() => {
    if (current?.id !== selected) select(current?.id, true)
  }, [current?.id, selected, filter])
  return (
    <div className="inbox">
      <div className="inboxTabs" role="group" aria-label="Filter inbox">
        {categories.map((k) => (
          <button key={k} aria-pressed={filter === k} onClick={() => show(k)}>
            {k}
            <span>{list(k).length}</span>
          </button>
        ))}
      </div>
      {current ? (
        <div className={'inboxContent' + (rows.length > 1 ? ' multiple' : '')}>
          {rows.length > 1 && <Threads rows={rows} selected={current} select={select} drafts={drafts} />}
          <Thread key={current.id} run={current} />
        </div>
      ) : (
        <div className="panel inboxEmpty">
          <Tray size={36} />
          <h2>
            {filter === 'All' || filter === 'For you'
              ? 'You’re all caught up'
              : filter === 'Answered'
                ? 'No answers yet'
                : 'No pending ' + filter.toLowerCase()}
          </h2>
          <p>
            {filter === 'For you' && day.delegated.length
              ? 'Open All to see reviews assigned to teammates.'
              : filter === 'For you' && day.automatic.length
                ? 'Open Blocked to inspect dependencies or Today for automatic waits.'
                : filter === 'Answered'
                  ? 'Runs with your answers will appear here.'
                  : 'Agent questions, approval requests and failed runs appear here.'}
          </p>
        </div>
      )}
    </div>
  )
}

export function QueueInfo() {
  const { f, open, go, root } = useApp()
  const limit = f.config.maxConcurrentRuns
  const blocked = f.runs.filter((r) => r.status === 'Blocked')
  const queued = f.runs.filter((r) => r.status === 'Queued')
  const held = f.config.holdForReview && f.runs.find((r) => r.status === 'Waiting' && !r.intake)
  const running = f.runs.filter(
    (r) => r.status === 'Running' || r.shipping || r.asking === 'running',
  ).length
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
