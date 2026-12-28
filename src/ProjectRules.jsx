import React, { useState } from 'react'
import { api, Select, useApp } from './common'
import './projectRules.css'

const sources = { any: 'All runs', manual: 'Manual runs', external: 'Automations and agent runs' }
const blank = { kind: 'memory', stage: '', text: '', version: 0, archived: false, source: 'any' }
function Scope({ value: r }) {
  return (
    <small>
      {r.kind === 'approval' ? 'Approval after ' + r.stage : 'Memory · ' + (r.stage || 'All stages')} ·{' '}
      {sources[r.source]} · v{r.version}
      {r.archived ? ' · Archived' : ''}
    </small>
  )
}
function RuleEditor({ initial, cancel }) {
  const { f, refresh, notify } = useApp()
  const [draft, update] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')
  const stages = f.config.agents.filter((a) => a.enabled).map((a) => a.stage)
  const set = (key, value) => update({ ...draft, [key]: value })
  const policy = draft.kind === 'approval'
  const missing = draft.stage && !stages.includes(draft.stage)
  async function save(archived = false) {
    const { id, version, kind, text, source, stage, answer } = archived ? initial : draft
    setBusy(true)
    fail('')
    try {
      await api(f.id + '/rules', { id, version, kind, text, source, stage, answer, archived })
      await refresh()
      notify(archived ? 'Rule archived' : 'Saved for future runs')
      cancel()
    } catch (e) {
      fail(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="ruleForm">
      <b>{policy ? 'Require a human review' : 'Project memory'}</b>
      {draft.answer && (
        <small>
          Review this answer before sharing it with future agents. Remove any private information.
        </small>
      )}
      <label>
        {policy ? 'Reason for approval' : 'What should agents remember?'}
        <textarea
          maxLength={1000}
          rows={3}
          value={draft.text}
          onChange={(e) => set('text', e.target.value)}
        />
      </label>
      <div className="actions wrap">
        <label>
          {policy ? 'Pause after' : 'Apply to stage'}
          <Select label="Rule stage" value={draft.stage} onChange={(v) => set('stage', v)}>
            {!policy && <option value="">All stages</option>}
            {missing && (
              <option disabled value={draft.stage}>
                {draft.stage} (unavailable)
              </option>
            )}
            {stages.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </label>
        <label>
          Source
          <Select label="Rule source" value={draft.source} onChange={(v) => set('source', v)}>
            {Object.entries(sources).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <small>
        {policy
          ? 'Parallel stages pause together. This review is required even if the stage is optional.'
          : 'Agents receive this text as guidance. It grants no permission to approve or publish.'}
      </small>
      {error && <p role="alert">{error}</p>}
      <div className="actions wrap">
        <button
          type="button"
          className="btn primary"
          disabled={busy || !!missing || !draft.text.trim() || (policy && !draft.stage)}
          onClick={() => save()}
        >
          {draft.archived ? 'Restore rule' : policy ? 'Save approval rule' : 'Save memory'}
        </button>
        <button type="button" className="btn" disabled={busy} onClick={cancel}>
          Cancel
        </button>
        {!!draft.id && !draft.archived && (
          <button type="button" disabled={busy} className="link red" onClick={() => save(true)}>
            Archive rule
          </button>
        )}
      </div>
    </div>
  )
}

export function Remember({ run, entry, index }) {
  const { root, f } = useApp()
  const [editing, set] = useState(false)
  if (!root.actor.owner) return null
  const q = entry.decisions[index]
  const stage = run.config.agents[q.step].stage
  const previous = f.rules?.find(
    (r) => r.origin?.run === run.id && r.origin.at === entry.at && r.origin.index === index,
  )
  if (previous)
    return (
      <small>Saved to project memory · {previous.archived ? 'Archived' : 'v' + previous.version}</small>
    )
  return editing ? (
    <RuleEditor
      initial={{ ...blank, stage, text: q.answer, answer: { run: run.id, at: entry.at, index } }}
      cancel={() => set(false)}
    />
  ) : (
    <button type="button" className="link" onClick={() => set(true)}>
      Remember for future runs
    </button>
  )
}

function Rule({ row }) {
  const { fullRun, root, f, displayName } = useApp()
  const [editing, set] = useState(false)
  const [history, list] = useState(null)
  const [error, fail] = useState('')
  async function inspect() {
    if (history) return list(null)
    fail('')
    try {
      list((await api(f.id + '/rules/' + row.id)).history)
    } catch (e) {
      fail(e.message)
    }
  }
  if (editing) return <RuleEditor initial={row} cancel={() => set(false)} />
  return (
    <div className="projectRule">
      <Scope value={row} />
      <span>{row.text}</span>
      <small>
        {displayName(row.by)} · {new Date(row.at).toLocaleString()}
      </small>
      <div className="actions wrap">
        {row.origin && (
          <button type="button" className="link" onClick={() => fullRun(row.origin.run)}>
            From run #{row.origin.number}
          </button>
        )}
        {root.actor.owner && (
          <>
            <button type="button" className="link" onClick={() => set(true)}>
              {row.archived ? 'Review and restore' : 'Edit rule'}
            </button>
            {row.version > 1 && (
              <button type="button" className="link" onClick={inspect}>
                {history ? 'Hide history' : 'Version history'}
              </button>
            )}
          </>
        )}
      </div>
      {error && <span role="alert">{error}</span>}
      {history?.map((h) => (
        <div key={h.version}>
          <Scope value={h} /> · {displayName(h.by)} · {new Date(h.at).toLocaleString()}
          <p>{h.text}</p>
        </div>
      ))}
    </div>
  )
}

export function ProjectRules() {
  const { root, f } = useApp()
  const [creating, set] = useState(null)
  const rules = f.rules || []
  const archived = rules.filter((r) => r.archived)
  const show = (r) => <Rule key={r.id + '-' + r.version} row={r} />
  return (
    <section className="panel pad" id="settings-rules" tabIndex={-1}>
      <h2>Project rules</h2>
      <p>
        Save preferences and require approvals for future runs in this factory. Changes save separately.
        Current runs keep their original rules.
      </p>
      {root.actor.owner ? (
        creating ? (
          <RuleEditor initial={creating} cancel={() => set(null)} />
        ) : (
          <div className="actions wrap">
            <button type="button" className="btn" onClick={() => set(blank)}>
              Add memory
            </button>
            <button
              type="button"
              className="btn"
              onClick={() =>
                set({ ...blank, kind: 'approval', stage: f.config.agents.find((a) => a.enabled)?.stage })
              }
            >
              Add approval rule
            </button>
          </div>
        )
      ) : (
        <small>The runner owner manages these rules.</small>
      )}
      {rules.filter((r) => !r.archived).map(show)}
      {!!archived.length && (
        <details>
          <summary>Archived rules ({archived.length})</summary>
          {archived.map(show)}
        </details>
      )}
    </section>
  )
}
