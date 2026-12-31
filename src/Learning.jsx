import React, { useState, useEffect } from 'react'
import { ArrowUpRight, Plus, ClipboardText, Check, ArrowsClockwise } from '@phosphor-icons/react'
import { api, useApp, Select } from './common'
import './learning.css'

const fields = [
  ['entry', 'Entry point', 'Open a queue with three items.', 400],
  ['behavior', 'Expected behavior', 'Keyboard focus stays inside the queue at both ends.', 700],
  [
    'steps',
    'Verification steps',
    'Tab to Next. Press Enter twice. Check focus. Repeat in reverse.',
    1400,
  ],
  [
    'pitfalls',
    'Misleading signals (optional)',
    'Updating the item count alone can look like a pass.',
    500,
  ],
  [
    'evidence',
    'Required evidence',
    'Record the focused control after each step on the current revision.',
    500,
  ],
]
const versionLabel = (c) =>
  'v' +
  c.version +
  (c.archived ? ' · Archived' : '') +
  ' · ' +
  (c.stages.join(', ') || 'No stage assigned')

function Sources({ refs }) {
  const { open } = useApp()
  if (!refs?.length) return null
  return (
    <div className="actions wrap">
      {refs.map((ref) => (
        <button
          type="button"
          className="link"
          key={ref.run + '_' + ref.index}
          onClick={() => open('Run', ref.run)}
          title={new Date(ref.at).toLocaleString()}
        >
          Run #{ref.number}
          {ref.stage && ' · ' + ref.stage}
          {ref.tree && ' · ' + ref.tree.slice(0, 8)} <ArrowUpRight />
        </button>
      ))}
    </div>
  )
}

function Instructions({ row }) {
  return (
    <dl className="behaviorSteps">
      {fields.map(
        ([name, label]) =>
          row[name] && (
            <div key={name}>
              <dt>{label.replace(' (optional)', '')}</dt>
              <dd>{row[name]}</dd>
            </div>
          ),
      )}
    </dl>
  )
}

// Keep assignment and review separate. Only export the current approved text,
// never the observations, decision history or original scope.
function skillFile(row) {
  const name = row.title.replace(/[\r\n]+/g, ' ').slice(0, 60)
  const content = [
    '---\nname: ' + JSON.stringify(name) + '\n---',
    '# ' + name + ' · v' + row.version,
    ...fields.flatMap(([key, label]) =>
      row[key] ? ['## ' + label.replace(' (optional)', ''), row[key]] : [],
    ),
  ].join('\n\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([content], { type: 'text/markdown' }))
  link.download = 'behavior-check-v' + row.version + '.md'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export function RunLearning({ run }) {
  if (!run.learned?.length) return null
  return (
    <details className="entry libSnapshot">
      <summary>Behavior checks · {run.learned.length}</summary>
      {run.learned.map((c) => (
        <details key={c.id}>
          <summary>
            {c.title} · {versionLabel(c)}
          </summary>
          <Instructions row={c} />
        </details>
      ))}
    </details>
  )
}

function CheckEditor({ editor, stages, submit, busy, cancel }) {
  const { row, initial = row, candidate } = editor
  const [draft, set] = useState(() => ({
    title: initial?.title || '',
    ...Object.fromEntries(fields.map(([name]) => [name, initial?.[name] || ''])),
    stages: initial?.stages.filter((s) => stages.includes(s)) || [],
  }))
  const change = (update) => set({ ...draft, ...update })
  return (
    <form
      className="libEdit"
      onSubmit={(e) => {
        e.preventDefault()
        submit({ action: 'save', check: draft, id: row?.id, suggestion: candidate?.id })
      }}
    >
      <b>{initial ? 'Review ' + initial.title + ' · v' + initial.version : 'New behavior check'}</b>
      <label>
        Check name
        <input
          maxLength={80}
          required
          value={draft.title}
          onChange={(e) => change({ title: e.target.value })}
          placeholder="Queue navigation"
        />
      </label>
      {fields.map(([name, label, example, limit]) => (
        <label key={name}>
          {label}
          <textarea
            rows={name === 'steps' ? 4 : 2}
            maxLength={limit}
            required={name !== 'pitfalls'}
            value={draft[name]}
            placeholder={example}
            onChange={(e) => change({ [name]: e.target.value })}
          />
        </label>
      ))}
      <fieldset>
        <legend>Share with these stages</legend>
        <div className="bindings">
          {stages.map((stage) => (
            <button
              type="button"
              key={stage}
              aria-pressed={draft.stages.includes(stage)}
              onClick={() =>
                change({
                  stages: draft.stages.includes(stage)
                    ? draft.stages.filter((s) => s !== stage)
                    : [...draft.stages, stage],
                })
              }
            >
              {stage}
            </button>
          ))}
        </div>
      </fieldset>
      <p>
        Workspace members can see these instructions. They follow the stage even if you change its agent
        or provider. Existing runs keep their original checks.
      </p>
      <div className="actions">
        <button type="submit" disabled={busy || !draft.stages.length} className="btn primary">
          <Check /> Approve check
        </button>
        <button type="button" className="btn" onClick={cancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  )
}

function SuggestionEditor({ editor, stages, submit, busy, cancel }) {
  const { open } = useApp()
  const { candidate } = editor
  const [kind, change] = useState('check')
  const [text, write] = useState('')
  const [stage, assign] = useState('')
  const [source, scope] = useState('any')
  const ticket = kind === 'ticket'
  const policy = kind === 'approval'
  return (
    <>
      <div className="behaviorQuote">
        <b>Review the original evidence</b>
        <p>{candidate.text}</p>
        {candidate.truncated && <small>Excerpt · Open the source run for the full request.</small>}
        <Sources refs={candidate.refs} />
      </div>
      <label>
        What should change?
        <Select
          label="What should change?"
          value={kind}
          onChange={(k) => {
            change(k)
            write('')
          }}
        >
          <option value="check">Add a behavior check</option>
          <option value="memory">Save a project preference</option>
          <option value="ticket">Draft a regression test or lint task</option>
          <option value="approval">Require a human decision</option>
        </Select>
      </label>
      {kind === 'check' ? (
        <CheckEditor {...{ editor, stages, submit, busy, cancel }} />
      ) : (
        <form
          className="libEdit"
          onSubmit={(e) => {
            e.preventDefault()
            if (ticket) open('New run', text.trim())
            else submit({ action: 'rule', suggestion: candidate.id, kind, text, stage, source })
          }}
        >
          <label>
            {ticket
              ? 'Test or lint task'
              : policy
                ? 'Reason for approval'
                : 'What should this stage remember?'}
            <textarea
              rows={4}
              required
              maxLength={1000}
              value={text}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          <button className="link" type="button" onClick={() => write(candidate.text)}>
            Use original wording
          </button>
          {!ticket && (
            <div className="libInputs">
              <label>
                {policy ? 'Pause after' : 'Share with stage'}
                <Select label="Rule stage" value={stage} onChange={assign}>
                  <option value="" disabled>
                    Choose a stage
                  </option>
                  {stages.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </Select>
              </label>
              <label>
                Scope
                <Select label="Rule scope" value={source} onChange={scope}>
                  <option value="any">All runs</option>
                  <option value="manual">Manual runs</option>
                  <option value="external">Automations and agent runs</option>
                </Select>
              </label>
            </div>
          )}
          <p>
            Remove confidential details before sharing.{' '}
            {ticket
              ? 'Review and submit the task separately in New run. This suggestion remains open.'
              : (policy
                  ? 'A new rule pauses future runs for human approval. '
                  : 'Future runs receive this preference. ') +
                'Edit or archive it in Settings → Project rules.'}
          </p>
          <div className="actions">
            <button className="btn primary" disabled={busy || (!ticket && !stage) || !text.trim()}>
              {ticket ? 'Review in New run' : policy ? 'Save approval rule' : 'Save memory'}
            </button>
            <button type="button" className="btn" onClick={cancel} disabled={busy}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </>
  )
}

function SavedCheck({ row, owner, busy, edit, submit }) {
  const { displayName } = useApp()
  return (
    <details className="behaviorRow">
      <summary>
        {row.title} <small>{versionLabel(row)}</small>
      </summary>
      <Instructions row={row} />
      {owner && (
        <>
          <small>
            {displayName(row.by)} · {new Date(row.at).toLocaleString()}
          </small>
          <Sources refs={row.origin} />
          <div className="actions wrap">
            <button type="button" className="btn" onClick={() => edit({ row })} disabled={busy}>
              {row.archived ? 'Review and restore' : 'Edit check'}
            </button>
            {!row.archived && (
              <button type="button" className="btn" disabled={busy} onClick={() => skillFile(row)}>
                Download skill
              </button>
            )}
            {!row.archived && (
              <button
                type="button"
                className="link"
                disabled={busy}
                onClick={() => submit({ action: 'archive', id: row.id })}
              >
                Archive check
              </button>
            )}
          </div>
          {!row.archived && (
            <p>
              Import the Markdown in Skills &amp; MCP to reuse this version in another factory. Assign
              stages there before saving.
            </p>
          )}
          {!!row.history?.length && (
            <details className="behaviorVersions">
              <summary>Version history</summary>
              {row.history.map((prior) => (
                <div key={prior.version}>
                  <b>
                    {prior.title} · {versionLabel(prior)}
                  </b>
                  <small>
                    {displayName(prior.by)} · {new Date(prior.at).toLocaleString()}
                  </small>
                  <Instructions row={prior} />
                  <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    onClick={() => edit({ row, initial: prior })}
                  >
                    Review version {prior.version}
                  </button>
                </div>
              ))}
            </details>
          )}
        </>
      )}
    </details>
  )
}

function Suggestions({ model, edit, submit, busy }) {
  const { f, go } = useApp()
  return (
    <>
      <details className="behaviorRow">
        <summary>Review suggestions · {model.suggestions.length}</summary>
        <p>
          From change requests and matching review findings across runs or revisions in the latest 100
          runs. Only owners see these suggestions. Nothing is saved automatically.
        </p>
        {model.suggestions.map((s) => (
          <div className="behaviorQuote" key={s.id}>
            <b>{s.kind === 'correction' ? 'Requested change' : 'Repeated finding'}</b>
            <p>{s.text}</p>
            {s.truncated && <small>Excerpt · Open the source run for the full request.</small>}
            <Sources refs={s.refs} />
            <div className="actions wrap">
              <button
                type="button"
                className="btn"
                onClick={() => edit({ candidate: s })}
                disabled={busy}
              >
                Review suggestion
              </button>
              <button
                type="button"
                className="link"
                onClick={() => submit({ action: 'dismiss', suggestion: s.id })}
                disabled={busy}
              >
                Dismiss
              </button>
            </div>
          </div>
        ))}
      </details>
      {!!model.decisions.length && (
        <details className="behaviorRow">
          <summary>Suggestion history · {model.decisions.length}</summary>
          {model.decisions.map((d) => {
            const check = model.checks.find((c) => c.id === d.target)
            const rule = f.rules?.find((r) => r.id === d.target)
            return (
              <div className="behaviorQuote" key={d.id}>
                <b>
                  {check
                    ? 'Check · ' + check.title
                    : rule
                      ? (rule.kind === 'memory' ? 'Memory' : 'Approval') + ' · ' + rule.stage
                      : 'Dismissed'}
                </b>
                <small>{new Date(d.at).toLocaleString()}</small>
                <Sources refs={d.refs} />
                {d.outcome === 'dismiss' && (
                  <button
                    type="button"
                    className="link"
                    disabled={busy}
                    onClick={() => submit({ action: 'reopen', suggestion: d.id })}
                  >
                    Reopen suggestion
                  </button>
                )}
                {rule && (
                  <button type="button" className="link" onClick={() => go('Settings')}>
                    Manage project rules <ArrowUpRight />
                  </button>
                )}
              </div>
            )
          })}
        </details>
      )}
    </>
  )
}

export function Learning() {
  const { f, root, refresh, notify } = useApp()
  const [model, show] = useState()
  const [editor, edit] = useState()
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const [revision, load] = useState(0)
  const owner = root.actor.owner && !root.actor.control
  const stages = f.config.agents.filter((a) => a.enabled).map((a) => a.stage)
  useEffect(() => {
    let current = true
    fail('')
    api(f.id + '/learning')
      .then((value) => {
        if (current) show(value)
      })
      .catch((e) => {
        if (current) fail(e.message)
      })
    return () => {
      current = false
    }
  }, [f.id, revision])
  const cancel = () => {
    edit(null)
    fail('')
  }
  async function submit(payload) {
    wait(true)
    fail('')
    try {
      const updated = await api(f.id + '/learning', {
        ...payload,
        version: model.version,
        configVersion: model.configVersion,
      })
      show(updated)
      edit(null)
      await refresh()
      notify(
        {
          dismiss: 'Suggestion dismissed',
          reopen: 'Suggestion reopened',
          archive: 'Archived for new runs',
        }[payload.action] || 'Saved for new runs',
      )
    } catch (e) {
      fail(e.message)
    } finally {
      wait(false)
    }
  }
  const props = { editor, cancel, stages, submit, busy }
  return (
    <section className="panel pad behavior">
      <div className="between wrap">
        <h2>
          <ClipboardText /> Behavior checks
        </h2>
        {!editor && (
          <div className="actions">
            <button
              type="button"
              className="btn"
              title="Refresh behavior checks"
              aria-label="Refresh behavior checks"
              disabled={busy}
              onClick={() => {
                show(undefined)
                load((v) => v + 1)
              }}
            >
              <ArrowsClockwise />
            </button>
            {owner && (
              <button type="button" className="btn" disabled={!model || busy} onClick={() => edit({})}>
                <Plus /> Add check
              </button>
            )}
          </div>
        )}
      </div>
      <p>
        Give agents a repeatable way to verify a feature. These checks guide selected stages. They don’t
        run commands or replace required tests. Changes save separately.
      </p>
      {model &&
        (!editor ? (
          <>
            {owner && <Suggestions {...{ model, edit, submit, busy }} />}
            {model.checks.map((row) => (
              <SavedCheck key={row.id} {...{ row, owner, busy, edit, submit }} />
            ))}
            {!model.checks.length && <p>No behavior checks yet.</p>}
          </>
        ) : editor.candidate ? (
          <SuggestionEditor {...props} />
        ) : (
          <CheckEditor {...props} />
        ))}
      {error && (
        <p className="warning" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
