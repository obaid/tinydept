import React, { useEffect, useState } from 'react'
import { ArrowUpRight, Stack } from '@phosphor-icons/react'
import { useApp, api, Select } from './common'
import './ownership.css'

function ManageFactory({ row, done, original }) {
  const [name, setName] = useState(row.name)
  const [state, select] = useState(row.state)
  const [error, fail] = useState('')
  const [saving, setSaving] = useState(false)
  async function save(e) {
    e.preventDefault()
    setSaving(true)
    fail('')
    try {
      await api(row.id + '/manage', { name, state, version: row.version })
      done(true)
    } catch (e) {
      fail(e.message)
    } finally {
      setSaving(false)
    }
  }
  return (
    <form className="manageFactory" onSubmit={save}>
      <label>
        Factory name
        <input
          autoFocus
          maxLength={42}
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label>
        Factory status
        <Select label="Factory status" value={state} onChange={select}>
          <option value="active">Active</option>
          <option value="paused">Paused</option>
          {!original && <option value="archived">Archived</option>}
        </Select>
      </label>
      <small>
        {state === 'archived'
          ? 'Hides this factory from the switcher. Runs and settings are kept. Finish outstanding work first.'
          : state === 'paused'
            ? 'Active work can finish. New runs, polling, schedules and queued work stop until you resume. Incoming webhooks may be missed.'
            : row.state !== 'active'
              ? 'Queued work and automations will resume, including overdue schedules.'
              : original
                ? 'The original factory is the default for CLI commands. You can pause it.'
                : 'This factory accepts new runs.'}
      </small>
      {error && (
        <p role="alert" className="warning">
          {error}
        </p>
      )}
      <div className="actions wrap">
        <button
          className="btn primary"
          disabled={saving || !name.trim() || (state === row.state && name.trim() === row.name)}
        >
          {state === row.state
            ? 'Save name'
            : state === 'active'
              ? 'Resume factory'
              : state === 'paused'
                ? 'Pause factory'
                : 'Archive factory'}
        </button>
        <button type="button" className="btn" onClick={() => done(false)} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  )
}
export function Portfolio() {
  const { root, change, refresh, notify } = useApp()
  const [editing, edit] = useState(null)
  const [generation, reload] = useState(0)
  const [archived, showArchived] = useState(false)
  const [rows, set] = useState()
  const [error, fail] = useState('')
  useEffect(() => {
    let disposed = false,
      timer
    async function check() {
      try {
        const data = await api('portfolio')
        if (disposed) return
        set(data)
        fail('')
      } catch (e) {
        if (!disposed) {
          set(null)
          fail(e.message)
        }
      }
      if (!disposed) timer = setTimeout(check, 4000)
    }
    check()
    return () => {
      disposed = true
      clearTimeout(timer)
    }
  }, [generation])
  const hidden = rows?.filter((x) => x.state === 'archived').length || 0
  return (
    <section aria-label="All factories" className="portfolio">
      {hidden > 0 && (
        <div className="flex">
          <button className="btn" aria-pressed={archived} onClick={() => showArchived(!archived)}>
            {archived ? 'Hide archived' : 'Show archived'} · {hidden}
          </button>
        </div>
      )}
      {error ? (
        <p role="alert">{error}</p>
      ) : !rows ? (
        <p role="status">Loading factories…</p>
      ) : (
        root.workspaces
          .flatMap((w) =>
            [...new Set(root.list.filter((f) => f.workspace === w.id).map((f) => f.repo))].map(
              (repo) => ({ ...w, repo }),
            ),
          )
          .map((w) => {
            const items = rows.filter(
              (x) =>
                (archived || x.state !== 'archived') &&
                x.workspace === w.id &&
                root.list.some((f) => f.id === x.id && f.workspace === w.id && f.repo === w.repo),
            )
            if (!items.length) return null
            return (
              <section key={w.id + w.repo}>
                <h3 className="flex">
                  <Stack />
                  {root.project?.name || (
                    <span title={w.repo}>
                      {w.name} / {w.repo.split('/').pop()}
                    </span>
                  )}
                </h3>
                <div className="factoryGrid">
                  {items.map((x) => (
                    <article className="panel" key={x.id} aria-label={x.name}>
                      <div className="factoryHeading">
                        <span className={'factoryState ' + x.state}>{x.state}</span>
                        {root.actor.owner && !x.definitionError && editing?.id !== x.id && (
                          <button className="link" onClick={() => edit(x)}>
                            Manage
                          </button>
                        )}
                      </div>
                      {x.definitionError && <p className="warning">{x.definitionError}</p>}
                      {editing?.id === x.id ? (
                        <ManageFactory
                          row={editing}
                          original={root.project?.primaryId === x.id}
                          done={(saved) => {
                            if (saved) {
                              refresh()
                              reload((v) => v + 1)
                              notify('Factory updated.')
                            }
                            edit(null)
                          }}
                        />
                      ) : (
                        <>
                          <button className="factoryLink" onClick={() => change(x.id, w.id)}>
                            {x.name} <ArrowUpRight />
                          </button>
                          <small className="factoryMeta">
                            {root.project?.primaryId === x.id ? 'Default factory · ' : ''}Reviews ·{' '}
                            {x.reviewer || 'Team'}
                          </small>
                          <button
                            className="factoryRoute"
                            title="Open blueprint"
                            onClick={() => change(x.id, w.id, 'Blueprint')}
                          >
                            {x.stages?.join(' → ') || 'Open blueprint'} <ArrowUpRight size={14} />
                          </button>
                          <dl>
                            {[
                              ['Working', x.working],
                              ['Queued', x.queued],
                              ['Auto waits', x.waiting],
                            ].map(([label, value]) => (
                              <div key={label}>
                                <dt>{label}</dt>
                                <dd>{value}</dd>
                              </div>
                            ))}
                          </dl>
                          <div className="actions wrap">
                            <button className="btn" onClick={() => change(x.id, w.id, 'Inbox')}>
                              {root.actor.role === 'viewer' ? 'Inbox' : 'For you'} · {x.decisions}{' '}
                              <ArrowUpRight />
                            </button>
                            {x.team > 0 && (
                              <button
                                className="link"
                                onClick={() => change(x.id, w.id, 'Inbox', { filter: 'All' })}
                              >
                                Other reviews · {x.team}
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            )
          })
      )}
    </section>
  )
}

export function ReviewOwner({ run, onChange }) {
  const { f, root, refresh, notify } = useApp()
  const value = run || f
  const [choices, set] = useState()
  const [editing, edit] = useState()
  const [error, fail] = useState('')
  const [busy, loading] = useState(false)
  if (root.nativeServer || root.actor.local) return null
  const route = value.reviewRouting
  const editable = root.actor.owner && !run?.asking
  if (!editable && !route) return null
  async function choose() {
    loading(true)
    fail('')
    try {
      const options = await api(f.id + '/reviewers')
      set(options)
      edit({
        reviewer: route?.fallback ? 'owner' : value.reviewOwner?.id || 'team',
        expected: run ? run.updated : f.reviewVersion || 0,
      })
    } catch (e) {
      fail(e.message)
    } finally {
      loading(false)
    }
  }
  async function save() {
    loading(true)
    fail('')
    try {
      await api(f.id + '/reviewer', { ...editing, run: run?.id })
      edit(null)
      onChange?.()
      await refresh()
      notify(run ? 'Review reassigned' : 'Default reviewer saved')
    } catch (e) {
      fail(e.message)
    } finally {
      loading(false)
    }
  }
  return (
    <section className="panel pad reviewOwner">
      <div className="between wrap">
        <h3>{run ? 'Review owner' : 'Default review owner'}</h3>
        <b>{route?.name || 'Team'}</b>
      </div>
      {route?.fallback && (
        <p>The assigned key was revoked. The runner owner now handles these decisions.</p>
      )}
      {!route?.allowed && route && (
        <p>Only the assigned reviewer or runner owner can decide. You can still read the evidence.</p>
      )}
      {editable && (
        <>
          <small>
            {run
              ? 'Applies to this run, including later stages.'
              : 'Applies to new runs in this factory.'}{' '}
            Assigned reviews require a dashboard decision. Publishing stays with the runner owner.
          </small>
          {editing ? (
            <>
              <label>
                Reviewer
                <Select
                  label="Reviewer"
                  value={editing.reviewer}
                  onChange={(reviewer) => edit({ ...editing, reviewer })}
                >
                  <option value="team">Team · Any authorized reviewer</option>
                  <option value="owner">Runner owner only</option>
                  {choices.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} · {m.role} · {m.id.slice(0, 6)}
                    </option>
                  ))}
                </Select>
              </label>
              {!choices.length && (
                <small>Add an operator or administrator in workspace access to delegate a review.</small>
              )}
              <div className="actions wrap">
                <button type="button" disabled={busy} className="btn primary" onClick={save}>
                  Save reviewer
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className="btn"
                  onClick={() => {
                    edit(null)
                    fail('')
                  }}
                >
                  Cancel
                </button>
              </div>
            </>
          ) : (
            <button type="button" disabled={busy} className="btn" onClick={choose}>
              {run ? 'Assign review' : 'Choose default reviewer'}
            </button>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
