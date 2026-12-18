import React from 'react'
import { ChatsCircle, PaperPlaneTilt, SpinnerGap } from '@phosphor-icons/react'
import { api, useApp, ago, Select } from './common'
import { group } from './groups'
import { shades } from './Machines'
import AgentAvatar from './AgentAvatar'
import Markdown from './Markdown'

// Browser memory only. A stage transition invalidates the entire draft,
// but read-only turns and navigation between views leave it intact.
export function useDraft(run) {
  const { drafts, setDrafts } = useApp()
  const current = (d) => (d[run.id]?.updated === run.updated ? d[run.id] : {})
  function save(changes) {
    setDrafts((prev) => {
      const next = { ...prev }
      if (changes) next[run.id] = { ...current(prev), updated: run.updated, ...changes }
      else delete next[run.id]
      return next
    })
  }
  return [current(drafts), save]
}

export function Exchange({ turn, agent }) {
  const { displayName } = useApp()
  return (
    <div className="exchange">
      <div className="sentReply">
        <div className="askMeta">
          <b>{displayName(turn.author)}</b> · Follow-up · {ago(turn.at)}
        </div>
        <Markdown>{turn.question}</Markdown>
      </div>
      {turn.error && <p className="warning">{turn.error}</p>}
      {turn.reply && (
        <div className="agentReply" style={{ '--agent': shades[turn.step % 5] }}>
          <div className="threadSprite">
            <AgentAvatar name={agent.name} />
          </div>
          <div>
            <div className="askMeta">
              <b>{agent.name}</b>
              <span>{agent.stage}</span>
              {ago(turn.finished)}
            </div>
            <Markdown>{turn.reply}</Markdown>
          </div>
        </div>
      )}
    </div>
  )
}

export function Discussion({ run, refresh }) {
  const { f, busy, perform, root } = useApp()
  const [draft, save] = useDraft(run)
  if (run.intake || run.benchmark || run.status !== 'Waiting' || !run.base) return null
  const steps = group(run)
  const turns = (run.discussion || []).filter((t) => t.pause === run.updated)
  const last = turns.at(-1)
  const step = draft.step ?? last?.step ?? run.questions[0]?.step ?? steps[0]
  const agent = run.config.agents[step]
  const text = draft.message || ''
  const editable = root.actor.role !== 'viewer'
  if (!agent || (!editable && !turns.length)) return null
  function submit(action) {
    perform(
      () =>
        api(f.id + '/runs/' + run.id, {
          action,
          expected: run.updated,
          turn: run.discussion?.length || 0,
          step,
          question: text,
        }),
      () => {
        if (action === 'ask') save({ message: '', composing: false, step })
        refresh?.()
      },
    )
  }
  return (
    <section className="discussion" aria-label="Follow-up discussion" aria-live="polite">
      {turns.map((turn, i) => (
        <Exchange key={i} turn={turn} agent={run.config.agents[turn.step]} />
      ))}
      {run.asking ? (
        <div className="between wrap">
          <span className="flex small" role="status">
            <SpinnerGap className="spin" />{' '}
            {run.asking === 'queued'
              ? 'Waiting for an available runner…'
              : run.config.agents[last.step].name + ' is replying…'}
          </span>
          {editable && (
            <button className="btn" disabled={busy} onClick={() => submit('stop-asking')}>
              Stop follow-up
            </button>
          )}
        </div>
      ) : (
        editable &&
        (draft.composing ? (
          <>
            {steps.length > 1 ? (
              <Select
                label="Agent to ask"
                value={step}
                onChange={(value) => save({ step: Number(value) })}
              >
                {steps.map((i) => (
                  <option key={i} value={i}>
                    {run.config.agents[i].name} · {run.config.agents[i].stage}
                  </option>
                ))}
              </Select>
            ) : (
              <b>Ask {agent.name}</b>
            )}
            <textarea
              autoFocus
              rows={3}
              disabled={busy}
              aria-label="Follow-up question"
              maxLength={4000}
              placeholder="What would you like to clarify?"
              value={text}
              onChange={(e) => save({ message: e.target.value })}
            />
            <div className="between wrap">
              <span className="small">Read-only. The run stays paused.</span>
              <div className="actions">
                <button className="link" disabled={busy} onClick={() => save({ composing: false })}>
                  Close question
                </button>
                <button className="btn" disabled={busy || !text.trim()} onClick={() => submit('ask')}>
                  <PaperPlaneTilt />
                  Send question
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex wrap">
            <button className="btn" onClick={() => save({ composing: true })}>
              <ChatsCircle />
              {text ? 'Continue question' : steps.length > 1 ? 'Ask agent' : 'Ask ' + agent.name}
            </button>
            <span className="small">Ask a follow-up without resuming the run.</span>
          </div>
        ))
      )}
    </section>
  )
}
