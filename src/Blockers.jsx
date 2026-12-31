import Markdown from './Markdown'
import React, { useState } from 'react'
import { LockSimple, ArrowUpRight, Plus } from '@phosphor-icons/react'
import { api, Select, useApp } from './common'
import { groups } from './groups'

export function BlockerPicker({ current, items, add, drafting }) {
  const { f, busy } = useApp()
  const [editing, setEditing] = useState(false)
  const [number, setNumber] = useState('')
  const [reason, setReason] = useState('')
  const [until, setUntil] = useState('completed')
  const choices = f.runs.filter(
    (r) => !r.intake && !r.benchmark && r.id !== current?.id && !items.some((b) => b.run === r.number),
  )
  const parent = choices.find((r) => r.number === Number(number))
  const finished = parent?.status === 'Completed'
  const cancelled = parent?.status === 'Cancelled'
  const mode = cancelled || (finished && until !== 'merged') ? 'confirmed' : until
  function toggle(value) {
    setEditing(value)
    drafting?.(value)
    setNumber('')
    setReason('')
    setUntil('completed')
  }
  if (!choices.length || items.length >= 12) return null
  if (!editing)
    return (
      <button type="button" className="link" onClick={() => toggle(true)}>
        <Plus />
        Add blocker
      </button>
    )
  return (
    <section className="blockerPicker">
      <label>
        Wait for run
        <Select label="Wait for run" value={number} onChange={setNumber}>
          <option value="">Choose a run…</option>
          {choices.map((r) => (
            <option value={r.number} key={r.id}>
              #{r.number} · {r.title} · {r.status}
            </option>
          ))}
        </Select>
      </label>
      <label>
        Reason
        <input
          aria-label="Blocker reason"
          placeholder="What must happen first?"
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      <label>
        Release condition
        <Select label="Release condition" value={mode} onChange={setUntil}>
          <option value="completed" disabled={finished || cancelled}>
            When the run succeeds
          </option>
          {!cancelled && f.github && !current?.base && current?.status !== 'Running' && (
            <option value="merged">When the PR merges</option>
          )}
          <option value="confirmed">When I confirm it’s ready</option>
        </Select>
      </label>
      <p>
        {cancelled
          ? 'This run was cancelled. Only manual confirmation can release this dependency.'
          : mode === 'merged'
            ? 'Start automatically on the fetched target branch after verifying the linked PR merge.'
            : mode === 'completed'
              ? 'Use for ordering only. A completed run can still have an unmerged patch.'
              : 'Someone must clear this blocker. Check that the required changes are available first.'}
        {current?.base ? ' This run keeps its current Git revision.' : ''}
        {current?.status === 'Running' ? ' The current stage group will finish before pausing.' : ''}
      </p>
      <div className="actions">
        <button type="button" className="btn" onClick={() => toggle(false)}>
          Discard
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={busy || !parent || !reason.trim()}
          onClick={() =>
            add({ run: parent.number, reason: reason.trim(), until: mode }, () => toggle(false))
          }
        >
          Set blocker
        </button>
      </div>
    </section>
  )
}
export function Dependencies({ run, refresh }) {
  const { f, root, perform, open, busy, displayName } = useApp()
  const downstream = f.runs.filter((other) => other.blockers?.some((item) => item.id === run.id))
  const items = run.blockers || []
  const operator = root.actor.role !== 'viewer' && (!run.shiftHold || run.status === 'Waiting')
  const editable =
    operator &&
    !run.benchmark &&
    !run.intake &&
    (['Queued', 'Waiting', 'Blocked'].includes(run.status) ||
      (run.status === 'Running' && !groups(run).at(-1).includes(run.step)))
  const update = (body, done) =>
    perform(
      () => api(f.id + '/runs/' + run.id, { ...body, expected: run.updated }),
      () => {
        done?.()
        refresh()
      },
    )
  if (!editable && !items.length && !downstream.length) return null
  return (
    <div className="dependencies">
      {items.length > 0 && (
        <h3>
          <LockSimple /> {run.status === 'Running' ? 'Pauses after this stage' : 'Blocked by'}
        </h3>
      )}
      {items.map((b) => {
        const parent = f.runs.find((other) => other.id === b.id)
        const refreshBase =
          b.source === 'triage' &&
          b.until === 'confirmed' &&
          run.base &&
          !run.hasPatch &&
          !run.linkedChanges &&
          groups(run)[0].includes(run.step) &&
          !run.history.some((h) => h.approvedGroup)
        const cancelled = parent?.status === 'Cancelled'
        const note = cancelled
          ? 'This prerequisite was cancelled. Check that the work is available before clearing the blocker.'
          : b.until === 'merged'
            ? run.mergeWait || 'Automatically starts from the merged branch once all blockers clear.'
            : refreshBase
              ? 'Triage will restart from the latest local commit.'
              : run.base
                ? 'This run keeps its current Git revision.'
                : 'Work starts from the local commit at launch.'
        return (
          <div className="dependency" key={b.id}>
            <button className="link" onClick={() => open('Run', b.id)}>
              #{b.run} · {parent?.title || 'Run unavailable'} <ArrowUpRight />
            </button>
            <Markdown>{b.reason}</Markdown>
            <span>
              {b.source === 'triage' ? b.by : displayName(b.by)} · {parent?.status} ·{' '}
              {b.until === 'merged'
                ? 'Wait for PR merge'
                : b.until === 'confirmed'
                  ? 'Manual confirmation'
                  : 'Wait for success'}
            </span>
            <p>{note}</p>
            {operator &&
              !cancelled &&
              f.github &&
              !run.base &&
              run.status === 'Blocked' &&
              b.until !== 'merged' && (
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() => update({ action: 'wait-merge', run: b.run })}
                >
                  Wait for PR merge
                </button>
              )}
            {operator && ['Running', 'Blocked'].includes(run.status) && (
              <button
                className="btn"
                disabled={busy}
                onClick={() => {
                  if (
                    confirm(
                      'Clear blocker #' +
                        b.run +
                        '? ' +
                        (b.until === 'merged' ? 'This bypasses merge verification.' : note) +
                        ' No patch will be applied automatically.',
                    )
                  )
                    update({ action: 'unblock', run: b.run })
                }}
              >
                Clear blocker #{b.run}
              </button>
            )}
          </div>
        )
      })}
      {editable && (
        <BlockerPicker
          current={run}
          items={items}
          add={(b, done) => update({ action: 'block', blockers: [b] }, done)}
        />
      )}
      {!!downstream.length && (
        <div className="route">
          Blocks{' '}
          {downstream.map((r) => (
            <button className="link" key={r.id} onClick={() => open('Run', r.id)}>
              #{r.number} · {r.title} <ArrowUpRight />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
