import React, { useState } from 'react'
import { Plus, TerminalWindow, CaretDown, Trash } from '@phosphor-icons/react'
import { Select } from './common'
import { suiteBindings, suiteDefaultStep } from './suites.js'
import { verificationEnvironments, environmentFor } from './groups.js'
import './suites.css'

function Mode({ suite, policy = [], set, disabled }) {
  const entry = policy.find((x) => x.id === suite.id)
  return (
    <Select
      label={(suite.name || 'New suite') + ' policy'}
      value={entry?.mode || 'off'}
      disabled={disabled}
      onChange={(mode) =>
        set(
          mode === 'off'
            ? policy.filter((x) => x.id !== suite.id)
            : entry
              ? policy.map((x) => (x.id === suite.id ? { ...x, mode } : x))
              : [...policy, { id: suite.id, mode }],
        )
      }
    >
      <option value="off">Off</option>
      <option value="required" disabled={!entry && policy.length >= 8}>
        Required
      </option>
      <option value="advisory" disabled={!entry && policy.length >= 8}>
        Advisory
      </option>
    </Select>
  )
}

export function TestSuites({ config: c, set, owner, confirm, authorize, confirmed }) {
  const suites = c.testSuites || []
  const [editing, edit] = useState(null)
  const lead = suiteDefaultStep({ config: c })
  const stage = c.agents[lead]
  const add = () => {
    const suite = { id: crypto.randomUUID(), name: '', commands: [''] }
    set({ ...c, testSuites: [...suites, suite] })
    edit(suite.id)
  }
  return (
    <section className="panel pad suitePanel" id="settings-suites" tabIndex={-1}>
      <div className="between wrap">
        <h2>Test suites</h2>
        {owner && (
          <button type="button" className="btn" onClick={add} disabled={suites.length >= 12}>
            <Plus />
            Add suite
          </button>
        )}
      </div>
      <p>
        Save commands once and reuse them across stages in Blueprint. Each command starts in a fresh copy
        of the same revision. Include setup on the same line and keep secrets out of commands.
      </p>
      <div className="suiteDefault">
        <b>Factory policy</b>
        <span>
          {stage
            ? stage.stage + ' · ' + verificationEnvironments[environmentFor(c, stage)]
            : 'No active stages'}
        </span>
        <p>
          {Array.isArray(stage?.suitePolicy)
            ? 'This stage has a custom policy. Edit it in Blueprint to restore the default.'
            : 'Runs once at this stage unless overridden in Blueprint.'}{' '}
          Required failures stop the run. Advisory failures stay in the report. The required test in Run
          settings stays separate.
        </p>
      </div>
      {!owner && <p>Only the runner owner can edit test suites.</p>}
      {!suites.length && <small>No suites yet. Try a quick smoke test or a regression check.</small>}
      {suites.map((s) => {
        const active = editing === s.id
        const direct = c.agents.filter(
          (a) => Array.isArray(a.suitePolicy) && a.suitePolicy.some((x) => x.id === s.id),
        )
        const used = c.agents.filter(
          (a, j) => a.enabled && suiteBindings({ config: c }, j).some((x) => x.id === s.id),
        )
        const locked = direct.length > 0 || c.suitePolicy?.some((x) => x.id === s.id)
        const patch = (values) =>
          set({ ...c, testSuites: suites.map((x) => (x === s ? { ...s, ...values } : x)) })
        const replace = (commands) => patch({ commands })
        return (
          <div key={s.id} className="suiteCard">
            <div className="suiteHead">
              <button type="button" aria-expanded={active} onClick={() => edit(active ? null : s.id)}>
                <TerminalWindow size={19} />
                <span>
                  <b>{s.name || 'New suite'}</b>
                  <small>
                    {s.commands.length} {s.commands.length === 1 ? 'command' : 'commands'} ·{' '}
                    {used.map((a) => a.stage).join(', ') || 'Not assigned'}
                  </small>
                </span>
                <CaretDown size={14} />
              </button>
              <Mode
                suite={s}
                policy={c.suitePolicy}
                disabled={!owner}
                set={(suitePolicy) => set({ ...c, suitePolicy })}
              />
            </div>
            <div className="suiteEdit" hidden={!active}>
              <label>
                Suite name
                <input
                  autoFocus={!s.name}
                  disabled={!owner}
                  required
                  maxLength={60}
                  value={s.name}
                  onFocus={() => edit(s.id)}
                  onInvalid={() => edit(s.id)}
                  onChange={(e) => patch({ name: e.target.value })}
                  placeholder="Relay smoke test"
                />
              </label>
              {s.commands.map((command, j) => (
                <div key={j} className="suiteField">
                  <label htmlFor={s.id + '-command-' + j}>Command {j + 1}</label>
                  <span className="suiteCommand">
                    <input
                      id={s.id + '-command-' + j}
                      required
                      disabled={!owner}
                      spellCheck="false"
                      maxLength={512}
                      value={command}
                      onInvalid={() => edit(s.id)}
                      onChange={(e) => replace(s.commands.map((v, k) => (k === j ? e.target.value : v)))}
                      placeholder="npm ci && npm test"
                    />
                    {owner && s.commands.length > 1 && (
                      <button
                        type="button"
                        className="btn"
                        aria-label={'Remove command ' + (j + 1)}
                        onClick={() => replace(s.commands.filter((_, k) => k !== j))}
                      >
                        <Trash />
                      </button>
                    )}
                  </span>
                </div>
              ))}
              {owner && (
                <div className="between wrap">
                  <button
                    type="button"
                    className="btn"
                    disabled={s.commands.length >= 6}
                    onClick={() => replace([...s.commands, ''])}
                  >
                    <Plus />
                    Add command
                  </button>
                  <button
                    type="button"
                    className="btn danger"
                    disabled={locked}
                    onClick={() => {
                      if (!s.name || window.confirm('Delete ' + s.name + ' from this factory?'))
                        set({ ...c, testSuites: suites.filter((x) => x !== s) })
                    }}
                  >
                    Delete suite
                  </button>
                </div>
              )}
              {owner && locked && (
                <small>
                  To delete, turn it off in{' '}
                  {[
                    c.suitePolicy?.some((x) => x.id === s.id) && 'the factory policy',
                    ...direct.map((a) => a.stage),
                  ]
                    .filter(Boolean)
                    .join(' and ')}{' '}
                  first.
                </small>
              )}
            </div>
          </div>
        )
      })}
      {confirm && owner && suites.length > 0 && (
        <label className="suiteConsent">
          <input type="checkbox" checked={confirmed} onChange={(e) => authorize(e.target.checked)} /> I
          reviewed the imported commands and authorize this factory to run them.
        </label>
      )}
      <small>Saving affects new runs only. Existing runs keep their original checks.</small>
    </section>
  )
}

export function StageSuites({ config, step, set, owner }) {
  const agent = config.agents[step]
  const value = agent.suitePolicy
  const isDefault = suiteDefaultStep({ config }) === step
  const selection = Array.isArray(value) ? 'custom' : value || 'auto'
  const suites = config.testSuites || []
  const active = suiteBindings({ config }, step)
  if (!suites.length)
    return <small>To reuse test commands here, add a suite in Settings → Test suites.</small>
  return (
    <div className="suiteStage">
      <label>
        Verification policy
        <Select
          label="Verification policy"
          value={selection}
          disabled={!owner}
          onChange={(v) => set(v === 'auto' ? undefined : v === 'custom' ? [...active] : v)}
        >
          <option value="auto">Automatic · {isDefault ? 'factory policy' : 'no suites'}</option>
          <option value="factory">Always use factory policy</option>
          <option value="custom">Customize for this stage</option>
        </Select>
      </label>
      {selection === 'custom' ? (
        <>
          <small>
            Choose which suites to run here. Turn all off to skip suites. Required failures stop the run.
          </small>
          {suites.map((s) => (
            <div className="suiteHead" key={s.id}>
              <span>
                <b>{s.name}</b>
                <small>
                  {s.commands.length} {s.commands.length === 1 ? 'command' : 'commands'}
                </small>
              </span>
              <Mode suite={s} policy={active} set={set} disabled={!owner} />
            </div>
          ))}
        </>
      ) : (
        <small>
          {active.length
            ? active.map((x) => suites.find((s) => s.id === x.id)?.name + ' · ' + x.mode).join(' / ')
            : 'No suites assigned here.'}
        </small>
      )}
    </div>
  )
}

export function SuiteResults({ run: r }) {
  if (!r.suiteRuns?.length) return null
  const live = (batch) =>
    batch.tree === r.previewTree && batch === r.suiteRuns.findLast((x) => x.step === batch.step)
  const rows = (batch) =>
    batch.results.map((x, i) => (
      <details
        key={batch.at + '-' + batch.step + '-' + i}
        open={live(batch) && x.exit !== 0 && x.mode === 'required' ? true : undefined}
      >
        <summary>
          <span
            className="proofFlag"
            data-state={x.exit === 0 ? 'pass' : x.mode === 'advisory' ? 'warning' : 'fail'}
          >
            {x.exit === 0
              ? 'Passed'
              : x.exit === null
                ? 'Unavailable'
                : x.mode === 'advisory'
                  ? 'Warning'
                  : 'Failed'}
          </span>
          {x.name} · {x.stage} · {x.mode} · check {x.index + 1}
        </summary>
        <p>
          {verificationEnvironments[x.environment]} · {batch.tree.slice(0, 10)} ·{' '}
          {x.exit === null ? 'No exit code' : 'Exit ' + x.exit} · {(x.duration / 1000).toFixed(1)}s
        </p>
        <pre>{'$ ' + x.command + '\n' + (x.output || 'No console output')}</pre>
      </details>
    ))
  const past = r.suiteRuns.filter((b) => !live(b))
  return (
    <div className="proofList suiteResults">
      <b>Test suites</b>
      {r.suiteRuns.filter(live).map(rows)}
      {!!past.length && (
        <details>
          <summary>Earlier suite checks ({past.reduce((n, b) => n + b.results.length, 0)})</summary>
          {past.map(rows)}
        </details>
      )}
    </div>
  )
}
