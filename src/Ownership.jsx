import React, { useEffect, useState } from 'react'
import { ArrowUpRight, Stack } from '@phosphor-icons/react'
import { useApp, api, Select } from './common'
import './ownership.css'

export function Portfolio() {
  const { root, change } = useApp()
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
  }, [])
  return (
    <section aria-label="All factories" className="portfolio">
      {error ? (
        <p role="alert">{error}</p>
      ) : !rows ? (
        <p role="status">Loading factories…</p>
      ) : (
        root.workspaces.map((w) => {
          const items = rows.filter(
            (x) => x.workspace === w.id && root.list.some((f) => f.id === x.id && f.workspace === w.id),
          )
          if (!items.length) return null
          return (
            <section key={w.id}>
              <h3 className="flex">
                <Stack />
                {w.name}
              </h3>
              <div className="factoryGrid">
                {items.map((x) => (
                  <article className="panel" key={x.id} aria-label={x.name}>
                    <button className="factoryLink" onClick={() => change(x.id, w.id)}>
                      {x.name} <ArrowUpRight />
                    </button>
                    <small>Reviews · {x.reviewer || 'Team'}</small>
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
