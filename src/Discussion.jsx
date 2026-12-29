import React from 'react'
import { ArrowBendUpLeft, ChatsCircle, PaperPlaneTilt, SpinnerGap } from '@phosphor-icons/react'
import { api, useApp, ago, Select } from './common'
import { group, revisionGroup } from './groups'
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

export function feedbackLabel(run, entry) {
  if (entry.feedbackTurn == null) return 'Feedback'
  const source = run.discussion?.[entry.feedbackTurn]
  const from = run.config.agents[source?.step]?.name
  const recipients = group({ ...run, step: entry.step })
    .map((step) => run.config.agents[step].name)
    .join(' + ')
  return from && recipients ? 'Feedback for ' + recipients + ' from ' + from + '’s reply' : 'Feedback'
}

export function Exchange({ turn, agent, children }) {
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
            {children}
          </div>
        </div>
      )}
    </div>
  )
}

function FeedbackEditor({ run, draft, save, refresh, editorRef }) {
  const { f, busy, perform } = useApp()
  const { from, count, feedback } = draft
  const steps = revisionGroup(run)
  const agents = steps.map((i) => run.config.agents[i])
  const names = agents.map((a) => a.name).join(' + ')
  const stages = agents.map((a) => a.stage).join(' + ')
  const same = steps.includes(run.step)
  const stale = count !== (run.discussion?.length || 0)
  const over = feedback.length > 8000
  const reply = from !== null && run.discussion[from]
  function send() {
    perform(
      () =>
        api(f.id + '/runs/' + run.id, {
          action: 'retry',
          expected: run.updated,
          handoff: { from, count },
          feedback: feedback.trim(),
        }),
      () => {
        save(null)
        refresh?.()
      },
      'Run #' + run.number + ' queued for ' + names + '.',
    )
  }
  return (
    <section className="feedbackEditor" aria-label="Review change request">
      <div className="askMeta">
        <ArrowBendUpLeft size={18} />
        <b>Feedback for {names}</b>
        <span>{stages}</span>
      </div>
      <p className="small">
        {reply && 'Drafted from ' + run.config.agents[reply.step].name + '’s reply. '}
        Edit before sending. Run #{run.number} will {same ? 'repeat ' : 'return to '}
        {stages}
        {steps.length > 1 ? ' in parallel' : ''}. Review gates still apply.
      </p>
      <textarea
        ref={editorRef}
        autoFocus
        aria-label={'Feedback for ' + names}
        placeholder="What should change and how should it be checked?"
        rows={reply ? 10 : 4}
        value={feedback}
        disabled={busy}
        onChange={(e) => save({ revision: { ...draft, feedback: e.target.value } })}
      />
      {stale && (
        <div role="alert" className="warning">
          The thread changed. Check the latest messages before sending.{' '}
          {!run.asking && (
            <button
              className="link"
              onClick={() => save({ revision: { ...draft, count: run.discussion?.length || 0 } })}
            >
              I’ve reviewed the updates
            </button>
          )}
        </div>
      )}
      {over && (
        <p role="alert" className="warning">
          Shorten this draft by {feedback.length - 8000} characters before sending.
        </p>
      )}
      <div className="between wrap">
        <span className="small">{feedback.length.toLocaleString()} / 8,000</span>
        <div className="actions wrap">
          <button className="btn" disabled={busy} onClick={() => save({ revision: null })}>
            Cancel
          </button>
          <button
            className="btn primary"
            disabled={busy || !!run.asking || stale || over || !feedback.trim()}
            onClick={send}
          >
            <PaperPlaneTilt /> {same ? 'Send to ' : 'Send back to '}
            {names}
          </button>
        </div>
      </div>
    </section>
  )
}

export function Discussion({ run, refresh, inThread = false, editorRef }) {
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
  const review =
    editable && !run.paused && !run.questions?.length && run.reviewRouting?.allowed !== false
  const revision = review && draft.revision
  function compose(from) {
    save({
      revision: {
        from,
        count: run.discussion?.length || 0,
        feedback: from === null ? '' : run.discussion[from].reply,
      },
    })
  }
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
      {turns.map((turn) => {
        const index = run.discussion.indexOf(turn)
        return (
          <React.Fragment key={index}>
            <Exchange turn={turn} agent={run.config.agents[turn.step]}>
              {review && !turn.error && !revision && !run.asking && !draft.composing && (
                <button className="btn reviewFeedback" disabled={busy} onClick={() => compose(index)}>
                  <ArrowBendUpLeft /> Review feedback
                </button>
              )}
            </Exchange>
            {revision?.from === index && (
              <FeedbackEditor
                run={run}
                draft={revision}
                save={save}
                refresh={refresh}
                editorRef={editorRef}
              />
            )}
          </React.Fragment>
        )
      })}
      {revision?.from === null && (
        <FeedbackEditor run={run} draft={revision} save={save} refresh={refresh} editorRef={editorRef} />
      )}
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
        !revision &&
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
            {review && inThread && (
              <button className="btn" disabled={busy} onClick={() => compose(null)}>
                <ArrowBendUpLeft /> Request changes
              </button>
            )}
            <span className="small">Asking a question keeps the run paused.</span>
          </div>
        ))
      )}
    </section>
  )
}
