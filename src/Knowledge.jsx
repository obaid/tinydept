import React, { useState } from 'react'
import { GitBranch, Plus, Trash, BookOpen, Check, PencilSimple, ArrowRight } from '@phosphor-icons/react'
import { api, useApp, Select } from './common'
import AgentAvatar from './AgentAvatar'
import { Bindings } from './Team'
import { Learning, RunLearning } from './Learning'
import './knowledge.css'

const primary = { alias: 'primary' }
function initial(f) {
  const saved = f.knowledge
  const stages = f.config.agents
  const grants = saved?.managed
    ? saved.grants.flatMap((g) => {
        const a = stages.find((a) => a.stage === g.stage)
        return a ? [{ ...g, access: a.write ? g.access : 'read' }] : []
      })
    : stages.map((a) => ({ stage: a.stage, repo: 'primary', access: a.write ? 'write' : 'read' }))
  return {
    version: saved?.version || 0,
    configVersion: f.version || 0,
    repositories: saved?.repositories || [],
    grants,
    notes: saved?.notes || [],
  }
}
function RepoEditor({ add, cancel }) {
  const [alias, setAlias] = useState('')
  const [path, setPath] = useState('')
  return (
    <form
      className="libEdit"
      onSubmit={(e) => {
        e.preventDefault()
        add({ alias: alias.trim(), path: path.trim() })
      }}
    >
      <div className="libInputs">
        <label>
          Alias
          <input
            autoFocus
            required
            pattern="[a-z][a-z0-9_\-]{0,30}"
            placeholder="api"
            value={alias}
            onChange={(e) => setAlias(e.target.value)}
          />
        </label>
        <label>
          Git checkout on this host
          <input
            required
            placeholder="/srv/projects/api"
            value={path}
            onChange={(e) => setPath(e.target.value)}
          />
        </label>
      </div>
      <p>
        Use a trusted local clone with a commit. Each run pins the current commit and ignores local
        edits. Agents start with no access to this repo.
      </p>
      <div className="actions">
        <button className="btn primary" disabled={!alias.trim() || !path.trim()}>
          Add to matrix
        </button>
        <button type="button" className="btn" onClick={cancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
function NoteEditor({ initial, save, cancel, repos }) {
  const [draft, change] = useState(initial || { title: '', text: '', stages: [] })
  const set = (values) => change({ ...draft, ...values })
  return (
    <form
      className="libEdit"
      onSubmit={(e) => {
        e.preventDefault()
        save(draft)
      }}
    >
      <div className="libInputs">
        <label>
          Source
          <Select
            label="Source"
            value={draft.repo || ''}
            onChange={(repo) =>
              change({
                title: draft.title,
                stages: draft.stages,
                ...(repo ? { repo, file: '' } : { text: '' }),
              })
            }
          >
            <option value="">Written note</option>
            {repos.map((x) => (
              <option key={x.alias} value={x.alias}>
                File · {x.alias}
              </option>
            ))}
          </Select>
        </label>
        <label>
          Title
          <input
            autoFocus
            required
            maxLength={80}
            placeholder="API conventions"
            value={draft.title}
            onChange={(e) => set({ title: e.target.value })}
          />
        </label>
      </div>
      {draft.repo ? (
        <label>
          Path from the repo root
          <input
            required
            value={draft.file}
            placeholder="docs/contract.md"
            onChange={(e) => set({ file: e.target.value })}
          />
          <small>
            Tracked UTF-8 text up to 8,000 characters. Each selected stage needs read access.
          </small>
        </label>
      ) : (
        <label>
          Note
          <textarea
            rows={5}
            required
            maxLength={8000}
            placeholder="Use stable request IDs across the web app and API."
            value={draft.text}
            onChange={(e) => set({ text: e.target.value })}
          />
        </label>
      )}
      <div>Include in these stages</div>
      <Bindings value={draft.stages} set={(stages) => set({ stages })} />
      <div className="actions">
        <button className="btn primary" disabled={!draft.stages.length}>
          {initial ? 'Update source' : 'Add source'}
        </button>
        <button type="button" className="btn" onClick={cancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
export function Knowledge() {
  const { f, root, refresh, notify, go } = useApp()
  const owner = root.actor.owner
  const [draft, update] = useState(() => initial(f))
  const [editing, edit] = useState(null)
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  const { grants, repositories, notes } = draft
  const repos = [{ ...primary, path: f.repo }, ...repositories]
  const dirty = JSON.stringify(initial(f)) !== JSON.stringify(draft)
  const change = (values) => {
    update({ ...draft, ...values })
    fail('')
    edit(null)
  }
  function add(x) {
    if (repos.some((r) => r.alias === x.alias))
      return fail('Choose a unique alias. The project is already called primary.')
    change({ repositories: [...repositories, x] })
  }
  function remove(alias) {
    if (notes.some((n) => n.repo === alias))
      return fail('Remove the knowledge sources using ' + alias + ' first.')
    change({
      repositories: repositories.filter((r) => r.alias !== alias),
      grants: grants.filter((g) => g.repo !== alias),
    })
  }
  function grant(stage, repo, access) {
    const next = grants.filter((g) => g.stage !== stage || g.repo !== repo)
    if (access) next.push({ stage, repo, access })
    change({ grants: next })
  }
  async function save() {
    wait(true)
    fail('')
    try {
      await api(f.id + '/knowledge', draft)
      await refresh()
      notify('Saved for new runs')
    } catch (e) {
      fail(e.message)
    } finally {
      wait(false)
    }
  }
  const agents = f.config.agents
  return (
    <div className="knowledge">
      <section className="panel pad">
        <div className="between wrap">
          <h2>Repositories</h2>
          {owner && (
            <button
              className="btn"
              disabled={busy || editing !== null || repos.length >= 7}
              onClick={() => edit('repo')}
            >
              <Plus /> Add repository
            </button>
          )}
        </div>
        {repos.map((r) => (
          <div className="libRow" key={r.alias}>
            <GitBranch size={19} />
            <div>
              <b>{r.alias}</b>
              <small>{r.path}</small>
            </div>
            {owner && r.alias !== 'primary' && (
              <button
                className="btn"
                aria-label={'Disconnect ' + r.alias}
                disabled={busy || editing !== null}
                onClick={() => remove(r.alias)}
              >
                <Trash />
              </button>
            )}
          </div>
        ))}
        {editing === 'repo' && (
          <RepoEditor
            add={add}
            cancel={() => {
              fail('')
              edit(null)
            }}
          />
        )}
      </section>
      <section className="panel pad">
        <div className="between wrap">
          <h2>Agent access</h2>
          <button
            type="button"
            className="link"
            disabled={dirty || editing !== null}
            onClick={() => go('Blueprint')}
          >
            Blueprint <ArrowRight />
          </button>
        </div>
        <p>
          Permissions follow the stage. Write includes read and allows edits in a run worktree. Enable
          edits in Blueprint to give a read-only stage write access.
        </p>
        <div className="matrixScroll" role="region" aria-label="Repository permissions" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col">Agent · Stage</th>
                {repos.map((r) => (
                  <th key={r.alias} scope="col">
                    {r.alias}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {agents.map((a) => (
                <tr key={a.stage}>
                  <th scope="row">
                    <div className="libAgent">
                      <AgentAvatar name={a.name} size={27} />
                      <div>
                        {a.name}
                        <small>
                          {a.stage}
                          {!a.enabled ? ' · Off' : ''}
                        </small>
                      </div>
                    </div>
                  </th>
                  {repos.map((r) => {
                    const value =
                      grants.find((g) => g.stage === a.stage && g.repo === r.alias)?.access || ''
                    return (
                      <td key={r.alias} data-repo={r.alias} data-access={value}>
                        <select
                          aria-label={a.stage + ' access to ' + r.alias}
                          value={value}
                          disabled={!owner || busy || editing !== null}
                          onChange={(e) => grant(a.stage, r.alias, e.target.value)}
                        >
                          <option value="">No access</option>
                          <option value="read">Read</option>
                          {a.write && <option value="write">Write</option>}
                        </select>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {agents
          .filter(
            (a) =>
              a.write && a.enabled && !grants.some((g) => g.stage === a.stage && g.access === 'write'),
          )
          .map((a) => (
            <p role="alert" key={a.stage} className="warning">
              Choose a writable repository for {a.stage} or turn off edits in Blueprint.
            </p>
          ))}
        <p>
          With linked repos or restricted access, agents use scoped file tools. Stage reports and the
          Inbox are shared. External MCP tools have their own permissions.
        </p>
        {repositories.length > 0 && (
          <p>
            Previews and automated checks use primary. Runs that edit a linked repo deliver separate
            patches for manual review and publishing.
          </p>
        )}
      </section>
      <section className="panel pad">
        <div className="between wrap">
          <h2>Knowledge sources</h2>
          {owner && (
            <button
              className="btn"
              disabled={busy || editing !== null || notes.length >= 24}
              onClick={() => edit(notes.length)}
            >
              <Plus /> Add source
            </button>
          )}
        </div>
        <p>
          Give selected stages a note or a committed file, such as an API contract. Keep secrets out.
          Workspace members can see this material.
        </p>
        {notes.some((n) => !n.stages.length) && (
          <p className="warning" role="alert">
            A stage was renamed or removed. Assign each unused source to a stage or remove the source
            before saving.
          </p>
        )}
        {notes.map((n, i) => (
          <React.Fragment key={i}>
            {editing === i ? (
              <NoteEditor
                initial={n}
                repos={repos}
                save={(v) => change({ notes: notes.map((x, j) => (i === j ? v : x)) })}
                cancel={() => edit(null)}
              />
            ) : (
              <div className="libRow">
                <BookOpen size={19} />
                <div>
                  <b>{n.title}</b>
                  <small>
                    {n.repo ? n.repo + '/' + n.file : 'Note'} · {n.stages.join(', ') || 'Unassigned'}
                  </small>
                  {n.text && (
                    <details>
                      <summary>Read note</summary>
                      <p>{n.text}</p>
                    </details>
                  )}
                </div>
                {owner && (
                  <>
                    <button
                      className="btn"
                      aria-label={'Edit ' + n.title}
                      disabled={busy || editing !== null}
                      onClick={() => edit(i)}
                    >
                      <PencilSimple />
                    </button>
                    <button
                      className="btn"
                      aria-label={'Remove ' + n.title}
                      disabled={busy || editing !== null}
                      onClick={() => change({ notes: notes.filter((_, j) => j !== i) })}
                    >
                      <Trash />
                    </button>
                  </>
                )}
              </div>
            )}
          </React.Fragment>
        ))}
        {editing === notes.length && (
          <NoteEditor
            repos={repos}
            save={(v) => change({ notes: [...notes, v] })}
            cancel={() => edit(null)}
          />
        )}
      </section>
      <div className={'libSave panel pad' + ((dirty && editing === null) || error ? ' pending' : '')}>
        {error && (
          <p className="warning" role="alert">
            {error}
          </p>
        )}
        <div className="between wrap">
          <small>
            {!owner
              ? 'Only the owner can change access.'
              : dirty
                ? 'Unsaved changes · Applies to new runs only'
                : draft.version
                  ? 'Saved · Version ' + draft.version
                  : 'New runs use the current blueprint.'}
          </small>
          {owner && (
            <div className="actions">
              {dirty && (
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() => {
                    edit(null)
                    update(initial(f))
                    fail('')
                  }}
                >
                  Discard
                </button>
              )}
              <button
                className="btn primary"
                onClick={save}
                disabled={!dirty || busy || editing !== null || notes.some((n) => !n.stages.length)}
              >
                <Check /> Save knowledge
              </button>
            </div>
          )}
        </div>
      </div>
      <Learning />
    </div>
  )
}
export function RunKnowledge({ run: r }) {
  return (
    <>
      {r.knowledge && <RunSources run={r} />}
      <RunLearning run={r} />
    </>
  )
}
function RunSources({ run: r }) {
  const k = r.knowledge
  return (
    <details className="entry libSnapshot">
      <summary>Repositories &amp; knowledge · v{k.version}</summary>
      {[{ alias: 'primary', base: r.base, worktree: r.worktree }, ...r.repositories].map((x) => (
        <div key={x.alias}>
          <b>
            {x.alias} · {x.base?.slice(0, 10) || 'Pending'}
          </b>
          {x.worktree && <code>{x.worktree}</code>}
          <small>
            {k.grants
              .filter((g) => g.repo === x.alias)
              .map((g) => g.stage + ' · ' + g.access)
              .join(' / ') || 'No stage access'}
          </small>
        </div>
      ))}
      {k.notes.map((n, i) => (
        <details key={i}>
          <summary>{n.title}</summary>
          <small>
            {n.stages.join(', ')}
            {n.repo ? ' · ' + n.repo + '/' + n.file : ''}
          </small>
          <p>{n.text}</p>
        </details>
      ))}
    </details>
  )
}
