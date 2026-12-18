import Markdown from './Markdown'
import React, { useState } from 'react'
import { Check, Trash } from '@phosphor-icons/react'
import { api, Form, Modal, Select, useApp } from './common'
import { groups } from './groups'

const route = (t) => t.groups.map((g) => g.join(' + ')).join(' → ')
export function StartingLoop({ workspace: w, value, set }) {
  const { root } = useApp()
  const loops = [...root.starters, ...w.loops]
  const current = loops.find((t) => t.id === value)
  return (
    <div className="loopPreview">
      <label>
        Starting pipeline
        <Select label="Starting pipeline" value={value} onChange={set}>
          {loops.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
              {w.defaultLoop === t.id ? ' · Workspace default' : ''}
            </option>
          ))}
        </Select>
      </label>
      {current ? (
        <>
          <p>{route(current)}</p>
          <small>
            {current.gates} approval{current.gates === 1 ? '' : 's'} ·{' '}
            {root.starters.includes(current)
              ? 'Editable in Blueprint'
              : 'Copies saved agents, models, skills, tools and scorers'}
          </small>
        </>
      ) : (
        <p className="warning">This loop was removed. Select another pipeline.</p>
      )}
    </div>
  )
}
export function Loops() {
  const { root, f, busy, perform } = useApp()
  const w = root.workspaces.find((w) => w.id === f.workspace)
  const [name, set] = useState('')
  const path = 'workspaces/' + w.id
  const choose = (t) =>
    perform(
      () => api(path + '/default-loop', { template: t.id }, 'PUT'),
      () => {},
      'New factories will start with ' + t.name,
    )
  return (
    <Modal title="Workspace loops" wide>
      <p>
        Choose the starting pipeline for new factories in <b>{w.name}</b>. Each project gets an
        independent copy. Existing factories keep their blueprints.
      </p>
      <section className="panel">
        {[...root.starters, ...w.loops].map((t) => (
          <div className="loopItem" key={t.id}>
            <div className="grow">
              <b>{t.name}</b>
              <p>{route(t)}</p>
            </div>
            {t.id === w.defaultLoop ? (
              <span className="status Completed">
                <Check /> Default
              </span>
            ) : (
              <button
                className="btn"
                aria-label={'Make ' + t.name + ' default'}
                disabled={busy}
                onClick={() => choose(t)}
              >
                Make default
              </button>
            )}
            {!root.starters.includes(t) && t.id !== w.defaultLoop && (
              <button
                className="icon"
                disabled={busy}
                aria-label={'Remove ' + t.name}
                onClick={() => {
                  if (
                    confirm(
                      'Remove ' +
                        t.name +
                        ' from saved loops? Existing factories will keep their copies.',
                    )
                  )
                    perform(
                      () => api(path + '/loops/' + t.id, null, 'DELETE'),
                      () => {},
                      'Loop removed',
                    )
                }}
              >
                <Trash />
              </button>
            )}
          </div>
        ))}
      </section>
      <Form
        submit={() =>
          perform(
            () => api(f.id + '/loops', { name, version: f.version || 0 }),
            () => set(''),
            'Saved to ' + w.name,
          )
        }
      >
        <h3>Save current blueprint</h3>
        <p>
          {route({
            groups: groups({ config: f.config }).map((g) => g.map((i) => f.config.agents[i].stage)),
          })}
        </p>
        <p>
          Includes stage settings, skills, tool bindings, scorers and project instructions. Check for
          project-specific details before sharing. Repositories, logins, triggers and run history stay
          separate.
        </p>
        <label>
          Loop name
          <input
            required
            value={name}
            maxLength={48}
            placeholder="Web release"
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <footer>
          <button disabled={!name.trim() || busy} className="btn primary">
            Save loop
          </button>
        </footer>
      </Form>
    </Modal>
  )
}

export function Outcome({ run, path, refresh }) {
  const { root, open, perform, busy, displayName } = useApp()
  const [note, setNote] = useState('')
  const [kind, select] = useState('Local verification')
  const operator = root.actor.role !== 'viewer'
  const results = run.activity?.filter((e) => e.kind === 'outcome') || []
  return (
    <details className="entry">
      <summary>Outcome and follow-up</summary>
      {results.map((o) => (
        <div key={o.at}>
          <b>
            {o.result} · {displayName(o.by)}
          </b>
          <Markdown>{o.note}</Markdown>
        </div>
      ))}
      {operator && (
        <>
          <p>
            Record local evidence or an observed result after release. A follow-up opens a new task for
            review before it runs.
          </p>
          <Form
            submit={() =>
              perform(
                () =>
                  api(path, { action: 'outcome', expected: run.updated, result: kind, feedback: note }),
                () => {
                  setNote('')
                  refresh()
                },
                'Outcome recorded',
              )
            }
          >
            <label>
              Outcome
              <Select label="Outcome" value={kind} onChange={select}>
                {(run.pr && !run.release
                  ? ['Local verification']
                  : ['Local verification', 'Improved after release', 'No improvement', 'Regression']
                ).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
            </label>
            <label>
              Evidence
              <textarea
                required
                rows={3}
                maxLength={2000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            <button className="btn" disabled={busy || !note.trim()}>
              Record outcome
            </button>
          </Form>
          {results.length > 0 && (
            <button
              className="link"
              onClick={() =>
                open(
                  'New run',
                  'Follow up on run #' +
                    run.number +
                    ' · ' +
                    run.title +
                    (run.pr ? '\n' + run.pr : '') +
                    (results.at(-1).release ? '\nReleased ' + results.at(-1).release : '') +
                    '\n' +
                    results.at(-1).text,
                )
              }
            >
              Draft follow-up task
            </button>
          )}
        </>
      )}
    </details>
  )
}
