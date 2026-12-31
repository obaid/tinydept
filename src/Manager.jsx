import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Clock,
  FileAudio,
  HandPalm,
  Microphone,
  Pause,
  Play,
  Plus,
  ShieldCheck,
  Stop,
} from '@phosphor-icons/react'
import { api, useApp, Select, Toggle } from './common'
import ModelPicker from './ModelPicker'
import AgentAvatar from './AgentAvatar'
import { transcribe } from './Designer'
import './manager.css'

const displayTime = (time, zone) =>
  new Date(time).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: zone,
  })
const localTime = (time) =>
  new Date(time - new Date(time).getTimezoneOffset() * 60000).toISOString().slice(0, 16)
const lines = (s) =>
  s
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)
const provider = { rules: 'Rules only', codex: 'Codex', claude: 'Claude Code' }
const stateLabel = {
  ready: 'Ready',
  eligible: 'Can start',
  waiting: 'Needs you',
  blocked: 'Blocked',
  risk: 'Check first',
  failed: 'Failed',
  working: 'Working',
}
const actionLabel = { ask: 'Ask a reviewer', recheck: 'Recheck', escalate: 'Needs you', hold: 'Hold' }
const count = (n) => n + (n === 1 ? ' run' : ' runs')

function ShiftBanner({ name, title, children }) {
  return (
    <header className="shiftBanner">
      <AgentAvatar name={name || 'Atlas'} size={52} />
      <div>
        <h2>{title}</h2>
        <p>{children}</p>
      </div>
    </header>
  )
}

function BriefInput({ goal, edit, recording, setRecording }) {
  const { notify } = useApp()
  const [ready, setReady] = useState(false)
  const file = useRef()
  useEffect(() => {
    api('blueprint/voice')
      .then((r) => setReady(r.ready))
      .catch(() => {})
  }, [])
  async function load(e) {
    const note = e.target.files[0]
    e.target.value = ''
    if (!note) return
    setRecording(true)
    try {
      const value = [goal, await transcribe(note)].filter(Boolean).join('\n')
      if (value.length > 2000) throw Error('The brief can hold 2,000 characters. Try a shorter note.')
      edit({ goal: value })
    } catch (e) {
      notify(e.message, true)
    } finally {
      setRecording(false)
    }
  }
  return (
    <div className="shiftObjective">
      <label>
        What should be ready when you return?
        <textarea
          rows={4}
          value={goal}
          required
          maxLength={2000}
          disabled={recording}
          onChange={(e) => edit({ goal: e.target.value })}
          placeholder="Get both keyboard fixes ready for review. Check focus in both directions and flag anything that needs a decision."
        />
      </label>
      {ready ? (
        <div className="flex wrap">
          <input
            type="file"
            aria-label="Shift voice note"
            hidden
            ref={file}
            accept="audio/*"
            onChange={load}
          />
          <button
            type="button"
            className="link"
            disabled={recording}
            onClick={() => file.current.click()}
          >
            <FileAudio />
            {recording ? 'Transcribing…' : 'Add voice note'}
          </button>
          <small>Up to 3 min · Transcribed on this host</small>
        </div>
      ) : (
        <small className="flex">
          <Microphone />
          Type or use keyboard dictation. Keep secrets out of the brief.
        </small>
      )}
    </div>
  )
}

function ShiftPlan({ send, back }) {
  const { f, root, busy, open, notify } = useApp()
  const [fields, set] = useState(() => ({
    name: f.shifts?.[0]?.plan.name || 'Atlas',
    goal: '',
    cli: 'rules',
    model: '',
    mode: f.runs.some((r) => !r.benchmark && !['Completed', 'Cancelled'].includes(r.status))
      ? 'observe'
      : 'coordinate',
    until: localTime(Date.now() + 8 * 3600000),
    slots: Math.min(2, f.config.maxConcurrentRuns),
    calls: 6,
    readyLimit: 5,
    allowAsk: false,
    allowEvidence: false,
    paths: '',
    newTasks: '',
  }))
  const [selected, choose] = useState([])
  const [query, search] = useState('')
  const [recording, setRecording] = useState(false)
  const [preview, show] = useState()
  const edit = (change) => set((previous) => ({ ...previous, ...change }))
  const { until, paths, newTasks, ...settings } = fields
  const coordinate = settings.mode === 'coordinate'
  const tasks = coordinate ? lines(newTasks) : []
  const roster = f.runs.filter(
    (r) =>
      !r.benchmark &&
      r.status !== 'Cancelled' &&
      (!coordinate || (!r.shiftId && !r.shipDraft && !r.shipping && r.status !== 'Completed')),
  )
  const stale = selected.some((id) => !roster.some((r) => r.id === id))
  const matches = roster.filter((r) =>
    ('#' + r.number + ' ' + r.title).toLowerCase().includes(query.trim().toLowerCase()),
  )
  const total = selected.length + tasks.length
  const cliReady = settings.cli === 'rules' || root.runners[settings.cli]?.ready
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  function submit(e) {
    e.preventDefault()
    if (
      !settings.name.trim() ||
      !settings.goal.trim() ||
      !total ||
      total > 20 ||
      stale ||
      busy ||
      recording ||
      !cliReady
    )
      return
    const deadline = new Date(until).getTime()
    if (!deadline || deadline <= Date.now() || deadline > Date.now() + 86400000)
      return notify('Choose a future deadline within 24 hours.', true)
    if (tasks.some((t) => t.length > 10000))
      return notify('Limit each new task to 10,000 characters.', true)
    const protectedPaths = coordinate ? lines(paths) : []
    if (
      protectedPaths.length > 40 ||
      protectedPaths.some(
        (path) =>
          path.length > 300 || path.startsWith('/') || path.includes('..') || /[?*\\]/.test(path),
      )
    )
      return notify(
        'Use up to 40 relative path prefixes of 300 characters each. Omit wildcards, backslashes and parent directories.',
        true,
      )
    const plan = {
      ...settings,
      deadline,
      zone,
      protectedPaths,
      calls: settings.cli === 'rules' ? 0 : Number(settings.calls),
      slots: Number(settings.slots),
      readyLimit: Number(settings.readyLimit),
      allowAsk: coordinate && settings.allowAsk,
      allowEvidence: coordinate && settings.allowEvidence,
    }
    send({ action: 'plan', plan, runs: selected, tasks }, (result) => {
      show(result)
      window.scrollTo(0, 0)
    })
  }
  if (preview)
    return (
      <div className="shiftLayout">
        <section className="panel shiftBlock">
          <ShiftBanner name={preview.plan.name} title="Review your shift">
            No work has started from this plan. Check the scope and expected stops.
          </ShiftBanner>
          <div className="shiftBody">
            <h3>Shift brief</h3>
            <p className="shiftGoal">{preview.plan.goal}</p>
            <Assessment assessment={preview.assessment} preview />
            {!!tasks.length && (
              <details>
                <summary>New task descriptions ({tasks.length})</summary>
                <ol>
                  {tasks.map((task, i) => (
                    <li key={i}>{task}</li>
                  ))}
                </ol>
              </details>
            )}
          </div>
        </section>
        <section className="panel shiftBody">
          <h2>Before you start</h2>
          <Bounds plan={preview.plan} />
          <p>
            {coordinate
              ? 'Starting queues any new tasks. Existing runs may already be moving.'
              : 'Observing leaves the queue and its timing unchanged.'}{' '}
            Keep this runner awake. Existing approvals still apply.
          </p>
          <div className="actions wrap">
            <button
              className="btn primary"
              disabled={busy}
              onClick={() => send({ action: 'start', id: preview.id })}
            >
              <Play weight="fill" />
              Start shift
            </button>
            <button className="btn" disabled={busy} onClick={() => show(null)}>
              <ArrowLeft />
              Edit plan
            </button>
          </div>
        </section>
      </div>
    )
  return (
    <form className="shiftLayout" inert={busy || undefined} onSubmit={submit}>
      <section className="panel shiftBlock">
        <ShiftBanner name={settings.name} title="Plan a shift">
          Choose a fixed batch for {settings.name.trim() || 'your manager'}. You keep control of
          approvals and publishing.
        </ShiftBanner>
        <div className="shiftBody">
          <BriefInput
            goal={settings.goal}
            edit={edit}
            recording={recording}
            setRecording={setRecording}
          />
          <fieldset className="shiftModes">
            <legend>How much can the manager do?</legend>
            {[
              ['observe', 'Observe', 'Track existing runs and suggest next steps.'],
              ['coordinate', 'Coordinate', 'Start new tasks and manage this batch within limits.'],
            ].map(([id, label, help]) => (
              <label key={id}>
                <input
                  type="radio"
                  name="shift-mode"
                  checked={settings.mode === id}
                  onChange={() => edit({ mode: id })}
                />
                <span>
                  <strong>{label}</strong>
                  <small>{help}</small>
                </span>
              </label>
            ))}
          </fieldset>
          <div className="between wrap">
            <h3>Choose runs</h3>
            <small aria-live="polite">{total} / 20 selected</small>
          </div>
          {roster.length > 0 ? (
            <div>
              {roster.length > 5 && (
                <input
                  type="search"
                  aria-label="Find a run"
                  placeholder="Find by task or run number"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              )}
              <div className="shiftPicker">
                {matches.map((r) => {
                  const checked = selected.includes(r.id)
                  return (
                    <label key={r.id}>
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!checked && total >= 20}
                        onChange={() =>
                          choose(checked ? selected.filter((x) => x !== r.id) : [...selected, r.id])
                        }
                      />
                      <span>
                        #{r.number} · {r.title}
                        <small>{r.intake ? 'Needs intake approval' : r.status + ' · ' + r.stage}</small>
                      </span>
                    </label>
                  )
                })}
                {!matches.length && <p>No matching runs.</p>}
              </div>
              {selected.length > 0 && (
                <button type="button" className="link shiftClear" onClick={() => choose([])}>
                  Clear selected runs
                </button>
              )}
            </div>
          ) : (
            <p>
              {coordinate
                ? 'No open runs to select. Add a task below.'
                : 'No runs to observe. Choose Coordinate to start with a new task.'}
            </p>
          )}
          {stale && (
            <div className="warning" role="alert">
              Some selections are no longer eligible.{' '}
              <button
                type="button"
                className="link"
                onClick={() => choose(selected.filter((id) => roster.some((r) => r.id === id)))}
              >
                Remove unavailable runs
              </button>
            </div>
          )}
          {coordinate && (
            <label>
              New tasks · one per line
              <textarea
                value={newTasks}
                onChange={(e) => edit({ newTasks: e.target.value })}
                placeholder="Keep focus on Previous at the end of the queue"
              />
              <small>
                Each line starts a separate run with this factory’s blueprint when you start the shift.
              </small>
            </label>
          )}
          {total > 20 && <p className="warning">Choose up to 20 runs and tasks.</p>}
        </div>
      </section>
      <section className="panel shiftBody">
        <h2>Shift settings</h2>
        <label>
          Manager name
          <input
            value={settings.name}
            maxLength={50}
            required
            onChange={(e) => edit({ name: e.target.value })}
          />
        </label>
        <label>
          Manager provider
          <Select
            label="Manager provider"
            value={settings.cli}
            onChange={(cli) => edit({ cli, model: '' })}
          >
            {Object.entries(provider).map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </Select>
        </label>
        {settings.cli === 'rules' ? (
          <p>
            Use run status and evidence without manager model calls. Pipeline agents still use their
            configured providers.
          </p>
        ) : (
          <>
            <ModelPicker
              key={settings.cli}
              factory={f.id}
              cli={settings.cli}
              value={settings.model}
              label="Manager model"
              onChange={(model) => edit({ model })}
            />
            {!cliReady && (
              <p className="warning">
                Connect {provider[settings.cli]} in{' '}
                <button type="button" className="link" onClick={() => open('Local runner')}>
                  CLI sign-ins
                </button>
                .
              </p>
            )}
            <p>
              The manager receives the brief and run context. Calls use your connected CLI subscription.
            </p>
            <label>
              Manager call limit
              <input
                type="number"
                required
                min="1"
                max="20"
                value={settings.calls}
                onChange={(e) => edit({ calls: e.target.value })}
              />
            </label>
          </>
        )}
        <label>
          Stop by
          <input
            type="datetime-local"
            required
            value={until}
            onChange={(e) => edit({ until: e.target.value })}
          />
          <small>{zone} · Within 24 hours</small>
        </label>
        {coordinate && (
          <>
            <div className="shiftLimits">
              <label>
                Run slots
                <input
                  required
                  type="number"
                  min="1"
                  max={f.config.maxConcurrentRuns}
                  value={settings.slots}
                  onChange={(e) => edit({ slots: e.target.value })}
                />
              </label>
              <label>
                Stop at ready count
                <input
                  type="number"
                  required
                  min="1"
                  max="20"
                  value={settings.readyLimit}
                  onChange={(e) => edit({ readyLimit: e.target.value })}
                />
              </label>
            </div>
            <Toggle value={settings.allowAsk} set={(allowAsk) => edit({ allowAsk })}>
              Allow reviewer follow-ups
            </Toggle>
            <Toggle value={settings.allowEvidence} set={(allowEvidence) => edit({ allowEvidence })}>
              Allow supplemental checks
            </Toggle>
            <p>
              Each action can run once per run and may use the stage provider’s subscription, even with
              Rules only.
            </p>
            <label>
              Protected paths · optional
              <textarea
                placeholder={'src/billing/\nsrc/auth/'}
                value={paths}
                onChange={(e) => edit({ paths: e.target.value })}
              />
              <small>
                One repository path prefix per line. Use existing access controls to limit writes.
              </small>
            </label>
          </>
        )}
        <div className="shiftSubmit">
          {!total && (
            <small>{coordinate ? 'Choose a run or add a task.' : 'Select a run to observe.'}</small>
          )}
          <div className="actions wrap">
            <button
              className="btn primary"
              disabled={
                recording ||
                busy ||
                stale ||
                !cliReady ||
                !settings.goal.trim() ||
                !settings.name.trim() ||
                !total ||
                total > 20
              }
            >
              Preview shift <ArrowRight />
            </button>
            {back && (
              <button type="button" className="link" disabled={busy} onClick={back}>
                Cancel
              </button>
            )}
          </div>
        </div>
      </section>
    </form>
  )
}
function Bounds({ plan: p, callsUsed }) {
  const coordinate = p.mode === 'coordinate'
  const powered = p.cli !== 'rules'
  return (
    <dl className="shiftBounds">
      <div>
        <dt>Manager</dt>
        <dd>{p.name}</dd>
      </div>
      <div>
        <dt>Mode</dt>
        <dd>{coordinate ? 'Coordinate' : 'Observe'}</dd>
      </div>
      <div>
        <dt>Provider</dt>
        <dd>
          {provider[p.cli]}
          {p.model && ' · ' + p.model}
        </dd>
      </div>
      <div>
        <dt>Deadline</dt>
        <dd>
          {displayTime(p.deadline, p.zone)}
          <small>{p.zone}</small>
        </dd>
      </div>
      {powered && (
        <div>
          <dt>Manager calls</dt>
          <dd>
            {callsUsed != null ? callsUsed + ' of ' : ''}
            {p.calls}
          </dd>
        </div>
      )}
      {coordinate && (
        <>
          <div>
            <dt>Run slots</dt>
            <dd>{p.slots}</dd>
          </div>
          <div>
            <dt>Ready limit</dt>
            <dd>{p.readyLimit}</dd>
          </div>
          <div>
            <dt>Ask reviewers</dt>
            <dd>{p.allowAsk ? 'Allowed' : 'Off'}</dd>
          </div>
          <div>
            <dt>Extra checks</dt>
            <dd>{p.allowEvidence ? 'Allowed' : 'Off'}</dd>
          </div>
          {p.protectedPaths.length > 0 && (
            <div>
              <dt>Protected paths</dt>
              <dd>{p.protectedPaths.join(', ')}</dd>
            </div>
          )}
        </>
      )}
    </dl>
  )
}

function GroupAnswer({ group, shift, send }) {
  const { f, busy } = useApp()
  const [answer, type] = useState('')
  const [selected, set] = useState([])
  const rows = group.runs
    .map((id) => f.runs.find((r) => r.id === id))
    .filter((r) => r && !shift.released.includes(r.id))
  function eligible(r) {
    return (
      r.questions?.length === 1 &&
      r.questions[0].question.trim().replace(/\s+/g, ' ').toLowerCase() ===
        group.question.trim().replace(/\s+/g, ' ').toLowerCase() &&
      !r.reviewOwner &&
      !r.paused &&
      !r.asking &&
      !r.shiftHold &&
      (!r.shiftId || r.shiftId === shift.id) &&
      shift.assessment.items.some(
        (item) => item.id === r.id && item.version === r.updated && !item.protected,
      )
    )
  }
  const current = selected.filter((s) =>
    rows.some((r) => s.id === r.id && s.updated === r.updated && eligible(r)),
  )
  if (!rows.some(eligible))
    return (
      <p>
        <b>Shared question · {count(group.runs.length)}</b>
        <br />
        {group.question}
        <br />
        <small>Review any remaining decisions individually in the Inbox.</small>
      </p>
    )
  return (
    <form
      className="shiftQuestion"
      onSubmit={(e) => {
        e.preventDefault()
        if (current.length === selected.length && current.length && answer.trim())
          send(
            {
              action: 'answer',
              id: shift.id,
              runs: current,
              question: group.question,
              answer: answer.trim(),
            },
            () => {
              type('')
              set([])
            },
          )
      }}
    >
      <h3>{group.question}</h3>
      <p>
        Choose the runs that should receive this answer.{' '}
        {shift.status === 'ended'
          ? 'Sending returns selected runs to the regular queue.'
          : 'Sending resumes selected runs within the shift.'}
      </p>
      <div className="shiftPicker">
        {rows.map((r) => (
          <label key={r.id}>
            <input
              type="checkbox"
              disabled={!eligible(r)}
              checked={current.some((x) => x.id === r.id)}
              onChange={(e) =>
                set(
                  e.target.checked
                    ? [...current, { id: r.id, updated: r.updated }]
                    : current.filter((x) => x.id !== r.id),
                )
              }
            />
            <span>
              #{r.number} · {r.title}
              {!eligible(r) && <small>Review separately in the Inbox</small>}
            </span>
          </label>
        ))}
      </div>
      {current.length !== selected.length && (
        <p className="warning">
          A run changed.{' '}
          <button type="button" className="link" onClick={() => set([])}>
            Review selections again
          </button>
        </p>
      )}
      <label>
        Shared answer
        <textarea required maxLength={2000} value={answer} onChange={(e) => type(e.target.value)} />
      </label>
      <div>
        <button
          className="btn"
          disabled={busy || !answer.trim() || !current.length || current.length !== selected.length}
        >
          Send to {count(current.length)}
        </button>
      </div>
    </form>
  )
}

function Confirm({ title, details, disabled, onConfirm, children }) {
  const [pending, ask] = useState(false)
  const trigger = useRef()
  const next = useRef()
  const restore = useRef(false)
  useEffect(() => {
    if (pending) next.current?.focus()
    else if (restore.current) trigger.current?.focus()
    restore.current = pending
  }, [pending])
  if (!pending)
    return (
      <button type="button" className="btn" ref={trigger} disabled={disabled} onClick={() => ask(true)}>
        {children}
      </button>
    )
  return (
    <div
      className="shiftConfirm"
      onKeyDown={(e) => {
        if (e.key === 'Escape') ask(false)
      }}
    >
      <p>{details}</p>
      <div className="actions wrap">
        <button className="btn" ref={next} disabled={disabled} onClick={() => ask(false)}>
          Cancel
        </button>
        <button className="btn" disabled={disabled} onClick={onConfirm}>
          {title}
        </button>
      </div>
    </div>
  )
}

function Assessment({ assessment, preview = false, shift, send }) {
  const { f, root, go, open, busy, filters } = useApp()
  const focusRun = !preview && filters.run
  const target = useRef(null)
  useEffect(() => {
    target.current?.focus({ preventScroll: true })
    target.current?.scrollIntoView({ block: 'center' })
  }, [focusRun])
  const coordinate = shift?.plan.mode === 'coordinate'
  const { items, summary, shared, risks } = assessment
  const advice = shift?.advice
  return (
    <>
      <div className="shiftSummary">
        <h3>{preview ? 'Expected stops' : shift.status === 'ended' ? 'At handoff' : 'Briefing'}</h3>
        <p>{summary}</p>
        {risks.length > 0 && (
          <ul>
            {risks.map((risk, i) => (
              <li key={i}>{risk}</li>
            ))}
          </ul>
        )}
      </div>
      {advice && (advice.summary !== summary || advice.priority.length > 1 || advice.usage) && (
        <section className="shiftSummary">
          <h3>{shift.plan.name} recommends</h3>
          {advice.summary !== summary && <p>{advice.summary}</p>}
          {advice.priority.length > 0 && (
            <small>
              Priority ·{' '}
              {advice.priority
                .map((id) => items.find((r) => r.id === id)?.number)
                .filter(Boolean)
                .map((n) => '#' + n)
                .join(' → ')}
            </small>
          )}
          {advice.usage && (
            <small>
              Last call · {advice.usage.tokens.toLocaleString()} tokens ·{' '}
              {advice.usage.cost == null ? 'Unpriced' : '$' + advice.usage.cost.toFixed(3) + ' est.'}
            </small>
          )}
        </section>
      )}
      {shared.map((group) =>
        coordinate && shift.status !== 'paused' && root.actor.owner && !f.factoryState ? (
          <GroupAnswer key={group.question} group={group} shift={shift} send={send} />
        ) : (
          <p key={group.question}>
            <strong>Shared question · {count(group.runs.length)}</strong>
            <br />
            {group.question}
          </p>
        ),
      )}
      <div className="shiftItems">
        {items.map((item) => {
          const run = f.runs.find((r) => r.id === item.id)
          const released = shift?.released.includes(item.id)
          const managed = coordinate && !released && run?.shiftId === shift.id
          const canRelease = managed && root.actor.owner
          const hold = managed && run.shiftHold
          const detail =
            advice?.proposals.filter((a) => a.run === item.id && a.text !== item.recommendation) || []
          return (
            <section
              className="shiftItem"
              key={item.id}
              ref={focusRun === item.id ? target : null}
              tabIndex={-1}
            >
              <div className="shiftItemTop">
                <h3>
                  {'#' + item.number} · {item.title}
                </h3>
                <span className={'shiftState ' + (hold ? 'blocked' : item.state)}>
                  {released ? 'Taken over' : hold ? 'On hold' : stateLabel[item.state]}
                </span>
              </div>
              <p>{hold || item.reason}</p>
              {!released && (!hold || hold === item.reason) && item.recommendation && (
                <p className="shiftTip">{item.recommendation}</p>
              )}
              {detail.map((a, i) => (
                <p key={i}>
                  <b>{actionLabel[a.action]} · </b>
                  {a.text}
                </p>
              ))}
              {item.protected && (
                <small className="flex">
                  <ShieldCheck />
                  Protected work
                </small>
              )}
              {(item.evidence.length > 0 || item.tree) && (
                <details>
                  <summary>Evidence {item.tree && '· ' + item.tree.slice(0, 10)}</summary>
                  {item.evidence.length > 0 && (
                    <ul>
                      {item.evidence.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  )}
                  {run && (
                    <button type="button" className="link" onClick={() => open('Run', item.id)}>
                      Inspect run <ArrowUpRight />
                    </button>
                  )}
                </details>
              )}
              {run && (
                <div className="actions wrap">
                  <button type="button" className="link" onClick={() => open('Run', item.id)}>
                    Open run <ArrowUpRight />
                  </button>
                  {!preview && ['Waiting', 'Failed', 'Blocked'].includes(run.status) && (
                    <button
                      className="link"
                      onClick={() => go('Inbox', { thread: item.id, filter: 'All' })}
                    >
                      Inbox <ArrowUpRight />
                    </button>
                  )}
                  {canRelease && (
                    <Confirm
                      disabled={busy}
                      title="Confirm takeover"
                      details={
                        'Remove #' +
                        run.number +
                        ' from shift control. Any shift hold lifts and the normal queue can continue. Existing approvals still apply.'
                      }
                      onConfirm={() => send({ action: 'takeover', id: shift.id, run: item.id })}
                    >
                      <HandPalm />
                      Take over
                    </Confirm>
                  )}
                </div>
              )}
            </section>
          )
        })}
      </div>
    </>
  )
}

function Journal({ shift }) {
  const { f, open } = useApp()
  return (
    <details className="shiftJournal">
      <summary>Decision journal ({shift.journal.length})</summary>
      <ol>
        {[...shift.journal].reverse().map((event, i) => {
          const run = f.runs.find((r) => r.id === event.run)
          return (
            <li key={i}>
              <small>
                {displayTime(event.at, shift.plan.zone)} · {event.kind}
              </small>
              <p>{event.text}</p>
              {run && (
                <button className="link" onClick={() => open('Run', event.run)}>
                  #{run.number}
                  {event.tree && ' · ' + event.tree.slice(0, 10)} <ArrowUpRight />
                </button>
              )}
            </li>
          )
        })}
      </ol>
    </details>
  )
}

function Shift({ shift, send }) {
  const { busy, root, f } = useApp()
  const { status, reason, plan, started, ended, id } = shift
  return (
    <div className="shiftLayout">
      <section className="panel shiftBlock">
        <ShiftBanner
          name={plan.name}
          title={plan.name + (status === 'ended' ? ' · Handoff' : ' · Shift ' + status)}
        >
          {count(shift.runs.length)} · {displayTime(started, plan.zone)} –{' '}
          {displayTime(ended || plan.deadline, plan.zone)} · {plan.zone}
        </ShiftBanner>
        <div className="shiftBody">
          {root.actor.owner && status !== 'ended' && (
            <div className="actions wrap">
              {status === 'active' ? (
                <button className="btn" disabled={busy} onClick={() => send({ action: 'pause', id })}>
                  <Pause />
                  Pause shift
                </button>
              ) : (
                <button
                  className="btn primary"
                  disabled={busy || !!f.factoryState}
                  onClick={() => send({ action: 'resume', id })}
                >
                  <Play />
                  Resume shift
                </button>
              )}
              <Confirm
                key={status}
                disabled={busy}
                title="Confirm stop"
                details={
                  plan.mode === 'coordinate'
                    ? 'Stop coordinating these runs. Active work may finish its current step. Take over held runs to continue them.'
                    : 'Stop observing these runs. Pipeline work continues.'
                }
                onConfirm={() => send({ action: 'stop', id })}
              >
                <Stop />
                Stop shift
              </Confirm>
            </div>
          )}
          {reason && <p role="status">{reason}</p>}
          <p className="shiftGoal">{plan.goal}</p>
          <Assessment assessment={shift.assessment} shift={shift} send={send} />
        </div>
      </section>
      <section className="panel shiftBody">
        <h2 className="flex">
          <Clock />
          Shift settings
        </h2>
        <Bounds plan={plan} callsUsed={shift.callsUsed} />
        {status !== 'ended' && (
          <p>
            {plan.mode === 'coordinate'
              ? 'Responding in the Inbox takes that run out of the shift. Other work can continue.'
              : 'The manager observes only. Pausing this shift leaves the queue running.'}
          </p>
        )}
        <Journal shift={shift} />
      </section>
    </div>
  )
}

export default function Manager() {
  const { f, root, filters, setFilters, perform, busy } = useApp()
  const history = f.shifts || []
  const current = history.find((s) => s.status !== 'ended')
  const selected = history.find((s) => s.id === filters.shift) || history[0]
  const canPlan = root.actor.owner && !f.factoryState && !current
  const planning = canPlan && (!selected || filters.view === 'plan')
  function send(body, after) {
    perform(
      () => api(f.id + '/shifts', body),
      (result) => {
        if (body.action === 'start') {
          setFilters({ shift: body.id })
          window.scrollTo(0, 0)
        }
        after?.(result)
      },
    )
  }
  return (
    <div className="shiftPage">
      {history.length > 0 && !planning && (
        <div className="shiftHistory between wrap">
          <Select label="Shift history" value={selected.id} onChange={(shift) => setFilters({ shift })}>
            {history.map((s, i) => (
              <option key={s.id} value={s.id}>
                Shift {history.length - i} · {displayTime(s.started, s.plan.zone)} · {s.plan.name} ·{' '}
                {s.status}
              </option>
            ))}
          </Select>
          {canPlan && (
            <button className="btn primary" disabled={busy} onClick={() => setFilters({ view: 'plan' })}>
              <Plus />
              Plan a shift
            </button>
          )}
          {current && current !== selected && (
            <button className="link" onClick={() => setFilters({ shift: current.id })}>
              Current shift <ArrowRight />
            </button>
          )}
        </div>
      )}
      {planning ? (
        <ShiftPlan send={send} back={selected ? () => setFilters({ shift: selected.id }) : null} />
      ) : selected ? (
        <Shift key={selected.id} shift={selected} send={send} />
      ) : (
        <div className="panel pad">
          <h2>No shifts yet</h2>
          <p>
            {f.factoryState
              ? 'Resume the factory to plan a shift.'
              : 'The runner owner can plan a shift and share its briefing here.'}
          </p>
        </div>
      )}
    </div>
  )
}
