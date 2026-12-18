import { TaskInput, RunReferences, withReferences } from './References'
import { Preview, CheckFields, defaultCheck } from './Preview'
import { Discussion, Exchange } from './Discussion'
import AgentAvatar, { suggestName } from './AgentAvatar'
import Markdown from './Markdown'
import { BlockerPicker, Dependencies } from './Blockers'
import { Questions } from './Inbox'
import { Shipping } from './Shipping'
import { beforeShip } from './delivery.js'
import { StartingLoop, Loops, Outcome } from './Loops'
import { Signins } from './Signins'
import { groups, group, clarifies, together } from './groups'
import React, { useState, useEffect } from 'react'
import { parse, stringify } from 'yaml'
import {
  ArrowUp,
  ArrowDown,
  CaretRight,
  ArrowRight,
  ArrowUpRight,
  Check,
  Plus,
  Lightning,
  Clock,
  Flask,
  Target,
  Trash,
  DownloadSimple,
  Play,
  Code,
  Copy,
  GitBranch,
  DiceFive,
} from '@phosphor-icons/react'
import {
  api,
  useApp,
  Modal,
  Form,
  Submit,
  Toggle,
  Select,
  Empty,
  Status,
  Source,
  icons,
  money,
  ago,
  duration,
} from './common'
import { Workspaces, NewWorkspace, EnableSignIn } from './Workspaces'
import { Team, Activity, Proof } from './Team'
import { Pipeline } from './Overview'
import { Machine, shades } from './Machines'

const primary = (c) => c.agents.find((a) => a.enabled && a.write) || c.agents.find((a) => a.enabled)
const cliName = (key) => (key === 'claude' ? 'Claude Code' : 'Codex')
function CliSelect({ value, set, label = 'Coding CLI', blueprint }) {
  const { root } = useApp()
  return (
    <label>
      {label}
      <Select label={label} value={value ?? 'codex'} onChange={set}>
        {blueprint && <option value="">Use blueprint · {blueprint}</option>}
        {Object.entries(root.runners).map(([key, r]) => (
          <option key={key} value={key}>
            {r.name} · {r.message}
          </option>
        ))}
      </Select>
    </label>
  )
}

function useConfig(live = false) {
  const { f, perform, close } = useApp()
  const [version, setVersion] = useState(f.version || 0)
  return (config, name = f.name, after = close, deliveryMode) =>
    perform(
      () =>
        api(
          f.id + '/config',
          { config, name, deliveryMode, version: live ? f.version || 0 : version },
          'PUT',
        ),
      () => {
        setVersion(version + 1)
        after?.()
      },
      'Factory settings saved',
    )
}
function Settings() {
  const { f, open, root } = useApp()
  const [delivery, setDelivery] = useState(f.deliveryMode)
  const [name, N] = useState(f.name),
    [c, S] = useState(f.config)
  const save = useConfig()
  return (
    <Form submit={() => root.actor.role === 'admin' && save(c, name, undefined, delivery)}>
      <section className="panel pad">
        <div className="between">
          <h2>Factory settings</h2>
          {!root.project && (
            <button type="button" className="btn" onClick={() => open('Workspaces')}>
              Workspaces <ArrowUpRight />
            </button>
          )}
        </div>
        <label>
          Factory name
          <input required maxLength={42} value={name} onChange={(e) => N(e.target.value)} />
        </label>
        <label>
          Repository<code>{f.repo}</code>
        </label>
        {root.project && (
          <>
            <label>
              Project definition<code>.factory/factory.yaml</code>
            </label>
            <Toggle value={delivery === 'draft'} set={(v) => setDelivery(v ? 'draft' : 'patch')}>
              Allow owner-approved draft pull requests
            </Toggle>
          </>
        )}
        <p>
          Runs start from committed changes in this local repository. Uncommitted files are excluded.
        </p>
        <button type="button" className="btn" onClick={() => open('Local runner')}>
          CLI sign-ins
          <ArrowUpRight />
        </button>
      </section>
      <section className="panel pad">
        <h2>Run settings</h2>
        <label>
          Concurrent runs per factory
          <Select
            label="Concurrent runs per factory"
            value={c.maxConcurrentRuns}
            onChange={(v) => S({ ...c, maxConcurrentRuns: Number(v) })}
          >
            {[1, 2, 3, 4].map((n) => (
              <option key={n} value={n}>
                {n === 1 ? '1 · One at a time' : n + ' in parallel'}
              </option>
            ))}
          </Select>
        </label>
        <Toggle value={c.holdForReview} set={(v) => S({ ...c, holdForReview: v })}>
          Keep a slot while waiting for answers or approval
        </Toggle>
        <p>
          Queued runs start in order. Changing the limit leaves running work alone. Stages in the same
          run can still work in parallel.
        </p>
      </section>
      <section className="panel pad">
        <h2>Run previews</h2>
        <p>
          New runs use this command in a disposable Docker container without network access. Dependencies
          must be in the preview image. The app must listen on PORT.
        </p>
        <label>
          Start command
          <input
            required
            maxLength={512}
            value={c.preview?.command ?? 'npm start'}
            onChange={(e) => S({ ...c, preview: { port: 3000, ...c.preview, command: e.target.value } })}
          />
        </label>
        <label>
          App port
          <input
            required
            type="number"
            min={1024}
            max={65535}
            value={c.preview?.port ?? 3000}
            onChange={(e) =>
              S({ ...c, preview: { command: 'npm start', ...c.preview, port: Number(e.target.value) } })
            }
          />
        </label>
      </section>
      <section className="panel pad">
        <h2>Default CLI</h2>
        <CliSelect
          value={
            new Set([...c.agents, ...c.scorers].map((a) => a.cli || 'codex')).size === 1
              ? c.agents[0].cli || 'codex'
              : ''
          }
          blueprint={
            new Set([...c.agents, ...c.scorers].map((a) => a.cli || 'codex')).size > 1
              ? 'Mixed CLIs'
              : null
          }
          set={(cli) => {
            if (!cli) return
            const switchTo = (a) => ({ ...a, cli, model: (a.cli || 'codex') === cli ? a.model : '' })
            S({ ...c, agents: c.agents.map(switchTo), scorers: c.scorers.map(switchTo) })
          }}
        />
        <p>
          Changing this setting switches every agent and scorer. Models from a different CLI reset to the
          new default. Customize individual stages in Agents.
        </p>
      </section>
      <section className="panel pad">
        <h2>Shared instructions</h2>
        <p>Applied to every agent in new runs. Keep credentials out of instructions.</p>
        <textarea
          value={c.context}
          onChange={(e) => S({ ...c, context: e.target.value })}
          maxLength={10000}
          placeholder="Project conventions, testing commands and release criteria…"
        />
      </section>
      <section className="panel pad">
        <h2>Cost estimates</h2>
        <p>Set blended USD rates per million tokens. Zero for both leaves costs unpriced.</p>
        <div className="columns">
          {['inputPrice', 'outputPrice'].map((key, i) => (
            <label key={key}>
              {i ? 'Output' : 'Input'} rate
              <input
                type="number"
                min="0"
                max="10000"
                step="any"
                required
                value={c[key]}
                onChange={(e) => S({ ...c, [key]: +e.target.value })}
              />
            </label>
          ))}
        </div>
      </section>
      {root.actor.role === 'admin' && (
        <footer>
          <button className="btn primary">Save changes</button>
        </footer>
      )}
    </Form>
  )
}
function Definition() {
  const { f, root } = useApp()
  const [text, T] = useState(() => stringify(f.config))
  const [err, E] = useState()
  const save = useConfig()
  return (
    <Modal wide title="Factory definition">
      <Form
        submit={() => {
          try {
            save(parse(text, { maxAliasCount: 0 }))
          } catch (e) {
            E(e.message)
          }
        }}
      >
        <p>
          Foundry YAML · Changes apply to future runs. Set parallel to true to join the previous stage
          group. Use unique stage names.
        </p>
        <textarea
          className="editor"
          readOnly={root.actor.role !== 'admin'}
          spellCheck={false}
          value={text}
          onChange={(e) => {
            T(e.target.value)
            E('')
          }}
        />
        {err && <p className="warning">{err}</p>}
        <a
          className="link"
          href={'data:text/yaml;charset=utf-8,' + encodeURIComponent(text)}
          download="foundry.yaml"
        >
          <DownloadSimple />
          Download YAML
        </a>
        {root.actor.role === 'admin' && <Submit />}
      </Form>
    </Modal>
  )
}
function Agents({ blueprint }) {
  const { f, open, busy, root } = useApp()
  const save = useConfig(true)
  const admin = root.actor.role === 'admin'
  const agents = f.config.agents
  function reorder(i, j) {
    const copy = [...agents]
    copy.splice(j, 0, copy.splice(i, 1)[0])
    // Execution slots stay together when the agents occupying them change.
    save({ ...f.config, agents: copy.map((item, k) => ({ ...item, parallel: !!agents[k].parallel })) })
  }
  return (
    <>
      {blueprint && <Pipeline edit />}
      <section className="panel">
        <div className="between wrap">
          <h2>{blueprint ? 'Stage configuration' : 'Factory agents'}</h2>
          <div className="actions loopButtons">
            {blueprint && admin && (
              <button className="btn" onClick={() => open('Workspace loops')}>
                Workspace loops
              </button>
            )}
            <button className="btn" onClick={() => open('Factory definition')}>
              <Code />
              Definition
            </button>
            {admin && (
              <button
                disabled={agents.length >= 24}
                className="btn"
                onClick={() => open('Agent', agents.length)}
              >
                <Plus />
                Add stage
              </button>
            )}
          </div>
        </div>
        {agents.map((a, i) => (
          <div key={a.stage} className="stageRow">
            <button className="row" onClick={() => open('Agent', i)}>
              <span className="mini">
                {blueprint ? <Machine i={i % 5} /> : <AgentAvatar name={a.name} size={40} />}
              </span>
              <div className="grow">
                <b>
                  {blueprint ? a.stage : a.name}
                  {!blueprint && <span className="agentRole"> · {a.stage}</span>}
                  {a.visual && (
                    <span className="agentRole"> · Visual check{a.visual.video ? ' + video' : ''}</span>
                  )}
                </b>
                <Markdown compact>
                  {blueprint
                    ? a.name +
                      ' · ' +
                      (a.write ? 'Can edit' : 'Read only') +
                      (a.optional ? ' · Optional' : '') +
                      (together(agents, i)
                        ? ' · Parallel with ' + agents[i - 1].stage
                        : together(agents, i + 1)
                          ? ' · Starts parallel group'
                          : '')
                    : a.instructions}
                </Markdown>
              </div>
              <span className="desktop">
                {cliName(a.cli)}
                {a.model ? ' · ' + a.model : ''}
              </span>
              <small>
                {!a.enabled
                  ? 'Disabled'
                  : a.gate
                    ? 'Approval required'
                    : clarifies(a)
                      ? 'Clarifies scope'
                      : 'Automatic'}
              </small>
              <CaretRight />
            </button>
            {admin && blueprint && (
              <div className="flex order">
                <button
                  className="icon"
                  disabled={i === 0 || busy}
                  aria-label={'Move ' + a.stage + ' up'}
                  onClick={() => reorder(i, i - 1)}
                >
                  <ArrowUp />
                </button>
                <button
                  className="icon"
                  disabled={i === agents.length - 1 || busy}
                  aria-label={'Move ' + a.stage + ' down'}
                  onClick={() => reorder(i, i + 1)}
                >
                  <ArrowDown />
                </button>
              </div>
            )}
          </div>
        ))}
      </section>
      {blueprint && (
        <p>
          Select a stage to run it alongside the previous one. Up to four stages can share a starting
          point. The next group waits for all results and any required approval. Reordering swaps the
          agents in their execution slots.
        </p>
      )}
    </>
  )
}
function EditAgent({ i }) {
  const { f, root, go, busy } = useApp()
  const { agents } = f.config
  const old = agents[i]
  const [a, S] = useState(
    old || {
      name: '',
      stage: '',
      instructions: '',
      cli: primary(f.config).cli,
      model: '',
      enabled: true,
      write: false,
      optional: false,
      gate: false,
    },
  )
  const save = useConfig()
  const admin = root.actor.role === 'admin'
  const stages = agents.slice()
  stages[i] = a
  const separate = clarifies(a) || (i > 0 && agents[i - 1].enabled && clarifies(agents[i - 1]))
  const parallel = together(stages, i) || together(stages, i + 1)
  function commit(remove = false) {
    const c = structuredClone(f.config)
    const stage = a.stage.trim()
    if (remove) {
      if (
        !confirm(
          'Remove ' +
            old.stage +
            ' and detach its skills and tools from this stage? Existing runs keep their configuration.',
        )
      )
        return
      c.agents.splice(i, 1)
      if (!old.parallel && c.agents[i]) c.agents[i].parallel = false
    } else c.agents[i] = { ...a, stage }
    if (old)
      for (const key of ['skills', 'tools', 'mcp']) {
        c[key] = c[key].map((x) => ({
          ...x,
          stages: x.stages.flatMap((s) => (s !== old.stage ? [s] : remove ? [] : [stage])),
        }))
        if (key === 'tools') c[key] = c[key].filter((x) => x.stages.length)
      }
    save(c)
  }
  return (
    <Modal title={old ? old.stage + ' stage' : 'Add stage'}>
      <Form submit={() => admin && commit()}>
        <fieldset disabled={!admin} className="stageFields">
          <div className="between wrap agentPreview">
            <div className="flex">
              <AgentAvatar name={a.name} size={48} />
              <div aria-live="polite">
                <h2>{a.name.trim() || 'New agent'}</h2>
                <span className="small">{a.stage.trim() || 'New stage'}</span>
              </div>
            </div>
            {admin && (
              <button
                type="button"
                className="btn"
                onClick={() => S({ ...a, name: suggestName([...agents, a]) })}
              >
                <DiceFive /> Suggest name
              </button>
            )}
          </div>
          <div className="columns">
            <label>
              Stage name
              <input
                required
                autoFocus={!old}
                maxLength={48}
                value={a.stage}
                onChange={(e) => S({ ...a, stage: e.target.value })}
              />
            </label>
            <label>
              Agent name
              <input
                required
                autoFocus={!!old}
                maxLength={50}
                value={a.name}
                onChange={(e) => S({ ...a, name: e.target.value })}
              />
            </label>
          </div>
          <p>
            Names and avatars appear in Inbox, runs and activity. Existing runs keep their original
            names.
          </p>
          <div className="columns">
            <CliSelect value={a.cli} set={(cli) => S({ ...a, cli, model: '' })} />
            <label>
              Model
              <input
                value={a.model}
                placeholder="CLI default"
                onChange={(e) => S({ ...a, model: e.target.value })}
              />
            </label>
          </div>
          <label>
            Instructions
            <textarea
              rows={5}
              maxLength={8000}
              required
              value={a.instructions}
              onChange={(e) => S({ ...a, instructions: e.target.value })}
            />
          </label>
          <Toggle value={a.enabled} set={(enabled) => S({ ...a, enabled })}>
            Enable stage
          </Toggle>
          {!a.write && (
            <>
              <Toggle value={clarifies(a)} set={(clarify) => S({ ...a, clarify })}>
                Clarify unclear requests in Inbox
              </Toggle>
              {clarifies(a) && (
                <p>
                  This stage runs on its own. If the goal or scope is unclear, the agent asks before
                  handing off. Clear tasks continue automatically unless approval is required.
                </p>
              )}
            </>
          )}
          {i > 0 && !separate && (
            <>
              <Toggle value={!!a.parallel} set={(parallel) => S({ ...a, parallel })}>
                Run in parallel with {agents[i - 1].stage}
              </Toggle>
              {parallel && (
                <p>
                  Each agent gets a separate copy. Give editors distinct files. Approval covers the
                  combined results. A failure or conflict stops the group.
                </p>
              )}
            </>
          )}
          <Toggle value={a.write} set={(write) => S({ ...a, write })}>
            Allow edits in the run checkout
          </Toggle>
          <Toggle value={!!a.visual} set={(v) => S({ ...a, visual: v ? defaultCheck : undefined })}>
            Run a visual check
          </Toggle>
          {a.visual && (
            <>
              <p>
                {a.write
                  ? 'Capture this stage’s edits after the agent finishes.'
                  : 'Start the app before this stage and give the agent a screenshot tool.'}{' '}
                A failed check stops the group.
              </p>
              <CheckFields value={a.visual} set={(visual) => S({ ...a, visual })} />
            </>
          )}
          <Toggle value={a.optional} set={(optional) => S({ ...a, optional })}>
            Allow skipping this stage at launch
          </Toggle>
          <Toggle value={a.gate} set={(gate) => S({ ...a, gate })}>
            {parallel ? 'Require approval after the group' : 'Require approval after this stage'}
          </Toggle>
          <p>
            {a.write ? 'Editing stages must leave a patch. ' : 'Read-only stage. '}
            {a.cli === 'claude' ? 'Claude Code runs without shell access.' : ''}
          </p>
        </fieldset>
        {old && (
          <div className="between">
            <button type="button" className="link" onClick={() => go('Runs', { stage: old.stage })}>
              View runs <ArrowRight />
            </button>
            {admin && (
              <button
                type="button"
                className="btn danger"
                disabled={busy || agents.length === 1}
                onClick={() => commit(true)}
              >
                <Trash />
                Remove stage
              </button>
            )}
          </div>
        )}
        {admin && <Submit>{old ? 'Save changes' : 'Create stage'}</Submit>}
      </Form>
    </Modal>
  )
}
function Automation({ value }) {
  const { f, perform, close, open, notify } = useApp()
  const [a, S] = useState(value || { kind: 'Webhook', name: '', hours: 24, prompt: '', enabled: true })
  const path = f.id + '/automations'
  const provider = !['Webhook', 'Schedule'].includes(a.kind)
  const scope = { GitHub: 'Repository (owner/name)', Linear: 'Team ID', Slack: 'Channel ID' }[a.kind]
  const command = (secret) =>
    'curl -X POST ' +
    location.origin +
    '/api/hooks/' +
    a.id +
    ' -H "Authorization: Bearer ' +
    secret +
    '" -H "Content-Type: application/json" -d \'{"prompt":"Review the API changes"}\''
  return (
    <Modal title={value ? 'Edit automation' : 'New automation'}>
      <Form
        submit={() =>
          perform(
            () => api(path, a),
            (r) => (r.kind !== 'Schedule' && !value ? open('Edit automation', r) : close()),
            'Automation saved',
          )
        }
      >
        <label>
          Name
          <input required value={a.name} onChange={(e) => S({ ...a, name: e.target.value })} />
        </label>
        <label>
          Trigger
          <Select
            label="Trigger"
            value={a.kind}
            onChange={(kind) => S({ ...a, kind, scope: undefined, secretRef: undefined })}
          >
            <option>Webhook</option>
            <option>Schedule</option>
            <option>GitHub</option>
            <option>Linear</option>
            <option>Slack</option>
          </Select>
        </label>
        {provider ? (
          <>
            <p>
              New {a.kind === 'Slack' ? 'app mentions' : 'issues'} require approval before starting.
              Forward only this signed webhook endpoint to the local server.
            </p>
            <label>
              {scope}
              <input
                required
                value={a.scope || ''}
                onChange={(e) => S({ ...a, scope: e.target.value })}
              />
            </label>
            <label>
              Signing secret environment variable
              <input
                required
                placeholder="FOUNDRY_HOOK_TEAM"
                value={a.secretRef || ''}
                onChange={(e) => S({ ...a, secretRef: e.target.value })}
              />
            </label>
            <p>
              Set this variable on the runner before starting Foundry. Enter its name here, never the
              secret.
            </p>
            {a.id && <code>/api/hooks/{a.id}</code>}
          </>
        ) : a.kind === 'Schedule' ? (
          <label>
            Every (hours)
            <input
              type="number"
              min={1}
              max={720}
              required
              value={a.hours}
              onChange={(e) => S({ ...a, hours: +e.target.value })}
            />
          </label>
        ) : (
          <p>
            Accept a JSON prompt from a local integration. Copy the authenticated request after saving.
            Keep the token private.
          </p>
        )}
        <label>
          {a.kind === 'Schedule' ? 'Task' : 'Instructions before incoming prompt'}
          <textarea
            required={a.kind === 'Schedule'}
            value={a.prompt}
            onChange={(e) => S({ ...a, prompt: e.target.value })}
          />
        </label>
        <Toggle value={a.enabled} set={(enabled) => S({ ...a, enabled })}>
          Enabled
        </Toggle>
        {value && a.kind === 'Webhook' && (
          <button
            type="button"
            className="btn"
            onClick={async () => {
              try {
                const data = await api(path + '/' + a.id + '/token', {})
                await navigator.clipboard.writeText(command(data.secret))
                notify('Request copied, including secret token')
              } catch (e) {
                notify(e.message, true)
              }
            }}
          >
            <Copy />
            Copy authenticated curl request
          </button>
        )}
        {value && (
          <button
            type="button"
            className="link danger"
            onClick={() => {
              if (confirm('Delete this automation?'))
                perform(() => api(path + '/' + a.id, null, 'DELETE'))
            }}
          >
            <Trash />
            Delete automation
          </button>
        )}
        <Submit />
      </Form>
    </Modal>
  )
}
function Automations() {
  const { f, open } = useApp()
  return (
    <section className="panel">
      <div className="between">
        <h2>Run triggers</h2>
      </div>
      {f.automations.map((a) => (
        <button className="row" key={a.id} onClick={() => open('Edit automation', a)}>
          {a.kind === 'Schedule' ? <Clock /> : <Lightning />}
          <div className="grow">
            <b>{a.name}</b>
            <p>
              {a.kind === 'Webhook'
                ? 'Authenticated webhook'
                : a.kind !== 'Schedule'
                  ? a.kind + ' · ' + a.scope
                  : 'Every ' +
                    a.hours +
                    'h' +
                    (a.enabled ? ' · Next ' + new Date(a.next).toLocaleString() : '')}
            </p>
          </div>
          <small>{a.enabled ? 'Enabled' : 'Paused'}</small>
          <CaretRight />
        </button>
      ))}
      {!f.automations.length && (
        <Empty>
          <Lightning size={32} />
          Start runs on a schedule or from a webhook.
          <button className="btn" onClick={() => open('New automation')}>
            <Plus />
            Add a trigger
          </button>
        </Empty>
      )}
    </section>
  )
}
function Scorer({ i }) {
  const { f, perform } = useApp()
  const save = useConfig()
  const [s, S] = useState(
    f.config.scorers[i] || {
      cli: primary(f.config).cli || 'codex',
      name: '',
      model: '',
      threshold: 80,
      rubric: '',
      enabled: true,
    },
  )
  const list = [...f.config.scorers]
  return (
    <Modal title={i == null ? 'New scorer' : 'Edit scorer'}>
      <Form
        submit={() => {
          list[i ?? list.length] = s
          save({ ...f.config, scorers: list })
        }}
      >
        <label>
          Name
          <input required value={s.name} onChange={(e) => S({ ...s, name: e.target.value })} />
        </label>
        <label>
          Review rubric
          <textarea
            rows={5}
            required
            placeholder="What should the judge look for in the implementation?"
            value={s.rubric}
            onChange={(e) => S({ ...s, rubric: e.target.value })}
          />
        </label>
        <CliSelect value={s.cli} label="Judge CLI" set={(cli) => S({ ...s, cli, model: '' })} />
        <div className="columns">
          <label>
            Pass threshold (%)
            <input
              type="number"
              min={1}
              max={100}
              required
              value={s.threshold}
              onChange={(e) => S({ ...s, threshold: +e.target.value })}
            />
          </label>
          <label>
            Judge model
            <input
              value={s.model}
              onChange={(e) => S({ ...s, model: e.target.value })}
              placeholder="CLI default"
            />
          </label>
        </div>
        <Toggle value={s.enabled} set={(enabled) => S({ ...s, enabled })}>
          Score implementations at Ship
        </Toggle>
        {i != null && (
          <button
            className="link danger"
            type="button"
            onClick={() => {
              if (confirm('Remove this scorer for new runs?'))
                save({ ...f.config, scorers: list.filter((_, j) => i !== j) })
            }}
          >
            <Trash />
            Remove scorer
          </button>
        )}
        <Submit />
      </Form>
    </Modal>
  )
}
function Scorers() {
  const { f, open } = useApp()
  const [which, W] = useState('')
  const scores = f.runs.flatMap((r) => r.scores.map((s) => ({ ...s, r })))
  const recent = scores.filter((s) => !which || which === s.name)
  return (
    <>
      <section className="panel">
        <div className="between">
          <h2>Quality rubrics</h2>
        </div>
        {f.config.scorers.map((s, i) => {
          const results = scores.filter((t) => t.name === s.name && t.score != null)
          return (
            <button className="row" key={i} onClick={() => open('Edit scorer', i)}>
              <Target />
              <div className="grow">
                <b>{s.name}</b>
                <Markdown compact>{s.rubric}</Markdown>
              </div>
              <small>
                {!s.enabled
                  ? 'Off'
                  : !results.length
                    ? 'No scores'
                    : Math.round(
                        (results.filter((t) => t.score >= t.threshold).length * 100) / results.length,
                      ) + '% pass'}
              </small>
              <CaretRight />
            </button>
          )
        })}
        {!f.config.scorers.length && <Empty>Create a rubric to grade implementations.</Empty>}
      </section>
      <section className="panel">
        <div className="between">
          <h2>Recent evaluations</h2>
          <Select value={which} onChange={W} label="Scorer">
            <option value="">All scorers</option>
            {[...new Set(scores.map((s) => s.name))].map((name) => (
              <option key={name}>{name}</option>
            ))}
          </Select>
        </div>
        {recent.slice(0, 30).map(({ r, ...s }, i) => (
          <button key={i} className="row" onClick={() => open('Run', r.id)}>
            <div className="grow">
              <b>{r.title}</b>
              <Markdown compact>{s.name + ' · ' + s.note}</Markdown>
            </div>
            <Grade s={s} />
            <CaretRight />
          </button>
        ))}
        {!recent.length && <Empty>Results will appear after a scored run.</Empty>}
      </section>
    </>
  )
}
function Grade({ s }) {
  return (
    <span className={'status ' + (s.score >= s.threshold ? 'Completed' : 'Failed')}>
      {s.score == null ? 'Error' : (s.score >= s.threshold ? 'Pass ' : 'Fail ') + s.score + '%'}
    </span>
  )
}
function Benchmark() {
  const { f, perform, open } = useApp()
  const candidates = f.runs.filter((r) => r.status === 'Completed' && !r.benchmark)
  const [runId, R] = useState(candidates[0]?.id),
    [cli, C] = useState(primary(f.config).cli || 'codex'),
    [model, M] = useState(primary(f.config).model)
  return (
    <Modal title="New benchmark">
      {candidates.length ? (
        <Form
          submit={() =>
            perform(
              () => api(f.id + '/runs', { benchmark: { runId, model, cli } }),
              (r) => open('Run', r.id),
            )
          }
        >
          <label>
            Replay task
            <Select label="Replay task" value={runId} onChange={R}>
              {candidates.map((r) => (
                <option value={r.id} key={r.id}>
                  #{r.number} {r.title}
                </option>
              ))}
            </Select>
          </label>
          <CliSelect
            value={cli}
            label="Primary agent CLI"
            set={(v) => {
              C(v)
              M('')
            }}
          />
          <label>
            Primary agent model
            <input placeholder="CLI default" value={model} onChange={(e) => M(e.target.value)} />
          </label>
          <p>
            Replay this task with the current blueprint and scorers in a separate checkout at the
            original revision. Benchmark runs skip approvals and cannot publish. Model usage may incur
            costs.
          </p>
          <Submit>Run benchmark</Submit>
        </Form>
      ) : (
        <Empty>Complete a run before creating a benchmark.</Empty>
      )}
    </Modal>
  )
}
function Benchmarks() {
  const { f, open } = useApp()
  const rows = f.runs.filter((r) => r.benchmark)
  return (
    <section className="panel">
      <div className="between">
        <h2>Task replays</h2>
      </div>
      {rows.map((r) => {
        const base = f.runs.find((b) => b.id === r.benchmark.runId)
        return (
          <div key={r.id} className="pad trial">
            <h3>{r.title}</h3>
            {[base, r].map((t) => (
              <button className="row" key={t.id} onClick={() => open('Run', t.id)}>
                <div className="grow">
                  {t === base ? 'Original' : 'Replay'} · {cliName(t.cli)} ·{' '}
                  {t.benchmark?.model || t.model || 'Default'}
                  <p>
                    {money(t.cost)} · {duration(t)}
                  </p>
                </div>
                {t.scores.map((s) => (
                  <Grade key={s.name} s={s} />
                ))}
                <Status s={t.status} />
                <CaretRight />
              </button>
            ))}
          </div>
        )
      })}
      {!rows.length && (
        <Empty>
          <Flask size={32} />
          Replay a completed task to compare cost, duration and quality.
          <button className="btn" onClick={() => open('New benchmark')}>
            <Play />
            Choose a task
          </button>
        </Empty>
      )}
    </section>
  )
}
export function Page() {
  const { page } = useApp()
  const save = useConfig()
  return {
    Skills: <Team save={save} />,
    Activity: <Activity />,
    Blueprint: <Agents blueprint />,
    Agents: <Agents />,
    Automations: <Automations />,
    Scorers: <Scorers />,
    Benchmarks: <Benchmarks />,
    Settings: <Settings />,
  }[page]
}
function NewFactory() {
  const { f, change, perform, root, modal } = useApp()
  const workspace = modal.value || f.workspace
  const w = root.workspaces.find((w) => w.id === workspace)
  const [template, setTemplate] = useState(w.defaultLoop)
  const saved = w.loops.some((t) => t.id === template)
  const [name, N] = useState(''),
    [repo, R] = useState(''),
    [cli, C] = useState(
      root.runners.codex.ready ? 'codex' : root.runners.claude.ready ? 'claude' : 'codex',
    )
  return (
    <Modal title="New factory">
      <Form
        submit={() =>
          perform(
            () => api('factories', { name, repo, cli: saved ? undefined : cli, workspace, template }),
            (r) => change(r.id),
          )
        }
      >
        <label>
          Factory name
          <input
            autoFocus
            placeholder="Platform"
            required
            maxLength={42}
            value={name}
            onChange={(e) => N(e.target.value)}
          />
        </label>
        <label>
          Workspace<code>{root.workspaces.find((w) => w.id === workspace)?.name}</code>
        </label>
        <label>
          Local Git repository
          {!root.actor.owner ? (
            <Select label="Local Git repository" value={repo} onChange={R}>
              <option value="">Choose an assigned repository</option>
              {[...new Set(root.list.filter((x) => x.workspace === workspace).map((x) => x.repo))].map(
                (x) => (
                  <option key={x}>{x}</option>
                ),
              )}
            </Select>
          ) : (
            <input
              placeholder="/absolute/path/to/repo"
              value={repo}
              onChange={(e) => R(e.target.value)}
              required
            />
          )}
        </label>
        <StartingLoop workspace={w} value={template} set={setTemplate} />
        {!saved && <CliSelect value={cli} set={C} />}
        <p>
          Use a trusted repository with at least one commit. Foundry clones committed files into a
          separate checkout for each run. Agents can read project files, edit code and send context to
          your model provider.
        </p>
        {!saved && !root.runners[cli].ready && (
          <p className="warning">
            Open CLI sign-ins after creating the factory to connect {cliName(cli)} before your first run.
          </p>
        )}
        <Submit disabled={!repo.trim()}>Create factory</Submit>
      </Form>
    </Modal>
  )
}
function RunProvider({ configured, plan, value, set, batch, connect, missing }) {
  const { root, busy } = useApp()
  const mixed = configured.length > 1
  const ordered = mixed
    ? Object.keys(root.runners)
    : [configured[0], ...Object.keys(root.runners).filter((k) => !configured.includes(k))]
  function choice(key, name, account, isDefault) {
    const option = isDefault ? '' : key
    return (
      <label key={key} className={'providerChoice' + (key === 'mixed' ? ' stageChoice' : '')}>
        <input
          type="radio"
          name="runProvider"
          value={option}
          checked={value === option}
          onChange={() => set(option)}
        />
        <span>
          <strong>{name}</strong>
          <small>{account}</small>
        </span>
        {isDefault && <span className="providerDefault">Default</span>}
      </label>
    )
  }
  return (
    <fieldset className="runProvider" disabled={busy}>
      <legend>{batch ? 'Batch uses factory settings' : 'Run with'}</legend>
      {batch ? (
        <div className="batchProviders">
          {configured.map((k) => (
            <span key={k}>
              {cliName(k)} · {root.runners[k].account || 'Sign-in required'}
            </span>
          ))}
        </div>
      ) : (
        <div className="providerChoices">
          {mixed && choice('mixed', 'Use stage settings', configured.map(cliName).join(' + '), true)}
          {ordered.map((k) =>
            choice(
              k,
              cliName(k),
              root.runners[k].account || 'Sign-in required',
              !mixed && k === configured[0],
            ),
          )}
        </div>
      )}
      {mixed && !value && (
        <details className="providerAssignments">
          <summary>Who runs each stage?</summary>
          {configured.map((key) => (
            <p key={key}>
              <b>{cliName(key)}</b> ·{' '}
              {plan
                .filter((a) => (a.cli || 'codex') === key)
                .map((a) => a.stage || a.name)
                .join(', ')}
            </p>
          ))}
        </details>
      )}
      {value && (
        <p className="providerHint" role="status">
          {cliName(value)} will handle all stages{plan.some((a) => !a.stage) ? ' and scoring' : ''} for
          this run only.
        </p>
      )}
      {!!missing.length && (
        <p className="warning" role="alert">
          {missing.map((key) => root.runners[key].name + ' · ' + root.runners[key].message).join(', ')}.{' '}
          <button type="button" className="inline" onClick={connect}>
            Check sign-ins
          </button>
        </p>
      )}
    </fieldset>
  )
}

function NewRun({ value }) {
  const { f, perform, open, root, go } = useApp()
  const [files, setFiles] = useState([])
  const [blockers, setBlockers] = useState([])
  const [drafting, setDrafting] = useState(false)
  const [batch, B] = useState(false)
  const [prompt, P] = useState(value || ''),
    [skipSpec, S] = useState(false),
    [requestId] = useState(() => crypto.randomUUID()),
    [cli, C] = useState('')
  const tasks = prompt
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
  const plan = [
    ...f.config.agents.filter((a, i) => a.enabled && !(a.optional && skipSpec)),
    ...f.config.scorers.filter((s) => s.enabled),
  ]
  const configured = [...new Set(plan.map((a) => a.cli || 'codex'))]
  const override = !batch && (configured.length !== 1 || configured[0] !== cli) ? cli : ''
  const missing = (override ? [override] : configured).filter((key) => !root.runners[key].ready)
  const [connecting, setConnecting] = useState(false)
  if (connecting)
    return (
      <Modal title="CLI sign-ins">
        <Signins />
        <button className="btn" onClick={() => setConnecting(false)}>
          Back to task
        </button>
      </Modal>
    )
  return (
    <Modal title="New run">
      <Form
        submit={() =>
          perform(
            () =>
              api(
                f.id + '/runs',
                withReferences(
                  batch
                    ? { tasks, requestId, blockers }
                    : { prompt, skipSpec, requestId, blockers, cli: override || undefined },
                  files,
                ),
              ),
            (r) => (batch ? go('Runs') : open('Run', r.id)),
          )
        }
      >
        <div className="flex small">
          <GitBranch /> {f.github || f.repo}
        </div>
        <TaskInput files={files} setFiles={setFiles} batch={batch} prompt={prompt} change={P} />
        <Toggle
          value={batch}
          set={(v) => {
            B(v)
            C('')
            S(false)
          }}
        >
          Queue multiple tasks
        </Toggle>
        {batch && (
          <p className={tasks.length > 12 ? 'warning' : ''}>
            Up to 12 tasks. Each uses the saved blueprint and a separate checkout.{' '}
            {f.config.maxConcurrentRuns === 1
              ? 'Tasks run one at a time.'
              : 'Up to ' + f.config.maxConcurrentRuns + ' tasks can run at once.'}
          </p>
        )}
        {blockers.map((b) => (
          <div className="dependency" key={b.run}>
            <strong>
              Blocked by #{b.run} ·{' '}
              {b.until === 'merged'
                ? 'Wait for PR merge'
                : b.until === 'completed'
                  ? 'Wait for success'
                  : 'Manual confirmation'}
            </strong>
            <Markdown>{b.reason}</Markdown>
            <button
              type="button"
              className="link"
              onClick={() => setBlockers((items) => items.filter((item) => item.run !== b.run))}
            >
              Remove blocker #{b.run}
            </button>
          </div>
        ))}
        {batch && blockers.length > 0 && <p>These blockers apply to every task in this batch.</p>}
        <BlockerPicker
          items={blockers}
          drafting={setDrafting}
          add={(b, done) => {
            setBlockers((items) => [...items, b])
            done()
          }}
        />
        <RunProvider
          missing={missing}
          configured={configured}
          plan={plan}
          value={override}
          set={C}
          batch={batch}
          connect={() => setConnecting(true)}
        />
        {!batch && f.config.agents.some((a) => a.enabled && a.optional) && (
          <Toggle value={skipSpec} set={S}>
            Skip optional stages
          </Toggle>
        )}
        <div className="route">
          {groups({ config: f.config, skipSpec: !batch && skipSpec }).map((g, k) => (
            <React.Fragment key={k}>
              {k > 0 && <span aria-hidden>→</span>}
              <span className={g.length > 1 ? 'parallelRoute' : ''}>
                {g.map((i) => f.config.agents[i].stage).join(' + ')}
                {g.some((i) => f.config.agents[i].gate) ? ' *' : ''}
              </span>
            </React.Fragment>
          ))}
        </div>
        {f.config.agents.some((a, i) => a.gate && a.enabled && !(skipSpec && a.optional)) && (
          <p>* Pauses for your approval</p>
        )}
        <p>Plan limits and extra usage settings apply. Publishing is manual.</p>
        <Submit
          disabled={drafting || !prompt.trim() || (batch && tasks.length > 12) || missing.length > 0}
        >
          {batch ? 'Queue ' + tasks.length + (tasks.length === 1 ? ' task' : ' tasks') : 'Start run'}
        </Submit>
      </Form>
    </Modal>
  )
}
function RunFrame({ full, id, number, children }) {
  const { runHref, fullRun } = useApp()
  if (full) return <div className="fullRun">{children}</div>
  return (
    <Modal
      drawer
      title={number ? 'Run #' + number : 'Run'}
      tools={
        <a
          className="btn expandRun"
          href={runHref(id)}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
            e.preventDefault()
            fullRun(id)
          }}
        >
          Full page <ArrowUpRight />
        </a>
      }
    >
      {children}
    </Modal>
  )
}

function Worktree({ path }) {
  const [status, setStatus] = useState('')
  useEffect(() => {
    if (status !== 'copied') return
    const timer = setTimeout(() => setStatus(''), 2000)
    return () => clearTimeout(timer)
  }, [status])

  async function copyPath() {
    try {
      await navigator.clipboard.writeText(path)
      setStatus('copied')
    } catch {
      setStatus('manual')
    }
  }

  return (
    <section className="panel pad worktree" aria-label="Git worktree">
      <div className="between wrap">
        <h3 className="flex">
          <GitBranch color="var(--lime)" /> Git worktree
        </h3>
        <button type="button" className="btn" onClick={copyPath} aria-live="polite">
          {status === 'copied' ? (
            <>
              <Check color="var(--lime)" /> Copied
            </>
          ) : (
            <>
              <Copy /> Copy path
            </>
          )}
        </button>
      </div>
      <code dir="ltr">
        {path.split(/(?<=[/\\])/).map((part, i) => (
          <span key={i}>{part}</span>
        ))}
      </code>
      {status === 'manual' && (
        <p role="status">Clipboard unavailable. Select the path and copy it manually.</p>
      )}
    </section>
  )
}

export function Run({ id, full = false }) {
  const { f, open, perform, busy, notify, root } = useApp()
  const [r, R] = useState(),
    [feedback, F] = useState(''),
    [patch, P] = useState(null),
    [problem, E] = useState('')
  const path = f.id + '/runs/' + id
  const [sequence, setSequence] = useState(0)
  const logRef = React.useRef(null)
  const approvalRef = React.useRef(null)
  useEffect(() => {
    let alive = true,
      t
    async function refresh() {
      try {
        const data = await api(path)
        if (alive) {
          R((old) =>
            old?.updated === data.updated &&
            old?.status === 'Waiting' &&
            old.asking === data.asking &&
            old.evidence?.at(-1)?.id === data.evidence?.at(-1)?.id &&
            old.discussion?.length === data.discussion?.length
              ? old
              : data,
          )
          E('')
          if (['Running', 'Queued', 'Waiting', 'Blocked'].includes(data.status) || data.shipping)
            t = setTimeout(refresh, data.status === 'Waiting' && !data.asking ? 3500 : 1100)
        }
      } catch (err) {
        if (alive) E(err.message)
      }
    }
    refresh()
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [id, path, sequence])
  const action = (action, shipDraft = false) =>
    perform(
      () => api(path, { action, feedback, shipDraft, expected: r.updated }),
      () => {
        P(null)
        F('')
        setSequence((v) => v + 1)
      },
    )
  const save = useConfig()
  if (!r)
    return (
      <RunFrame id={id} full={full}>
        <Empty>{problem || 'Loading run…'}</Empty>
      </RunFrame>
    )
  const steps = group(r)
  const mergeDependents = f.runs
    .filter((other) => other.blockers?.some((b) => b.id === r.id && b.until === 'merged'))
    .map((o) => '#' + o.number)
  const canDraft = root.actor.owner && f.github && f.deliveryMode !== 'patch' && beforeShip(r)
  const preferDraft = canDraft && mergeDependents.length > 0
  const draftButton = canDraft && (
    <button
      className={preferDraft ? 'btn primary' : 'btn'}
      disabled={busy || !!r.asking || !!feedback.trim()}
      onClick={() => {
        if (
          confirm(
            'Approve this patch and allow Ship to push a branch and open a draft PR on ' +
              f.github +
              ' against ' +
              r.branch +
              '? You will review the PR separately.',
          )
        )
          action('approve', true)
      }}
    >
      {preferDraft ? 'Approve and create draft PR' : 'Approve and create draft after Ship'}
    </button>
  )
  const stageLabel = steps.map((i) => r.config.agents[i].stage).join(' + ')
  const operator = root.actor.role !== 'viewer'
  const asking = !!r.questions?.length
  const waiting = operator && !asking && r.status === 'Waiting',
    retry = operator && ['Failed', 'Cancelled'].includes(r.status) && !r.intake,
    finished = r.status === 'Completed',
    canStop = operator && (asking || waiting || ['Running', 'Queued', 'Blocked'].includes(r.status))
  const refresh = () => setSequence((v) => v + 1)
  const discussion = <Discussion run={r} refresh={refresh} />
  const earlier = r.discussion?.filter((t) => t.pause !== r.updated)
  return (
    <RunFrame id={id} number={r.number} full={full}>
      <div className="runSummary">
        <div className="between">
          <Status questions={asking} s={r.status} />
          <span className="flex small">
            <Source s={r.source} />
            {r.source} · {ago(r.created)}
          </span>
        </div>
        <h2 className="runTitle">{r.title}</h2>
        {!full && <Dependencies run={r} refresh={refresh} />}
        {r.pr && finished && r.hasPatch && f.github && r.branch && !r.benchmark && (
          <Shipping run={r} path={path} refresh={() => setSequence((v) => v + 1)} />
        )}

        {r.prompt !== r.title && <Markdown>{r.prompt}</Markdown>}

        <RunReferences run={r} path={path} />
        <div className="stats">
          <div>
            Stage<b>{steps.length > 1 ? steps.length + ' parallel' : stageLabel}</b>
          </div>
          <div>
            Duration<b>{duration(r)}</b>
          </div>
          <div>
            Cost<b>{money(r.cost)}</b>
          </div>
          <div>
            Tokens<b>{r.tokens?.toLocaleString() || '—'}</b>
          </div>
        </div>
        <div className="route runAgents">
          {steps.map((i) => (
            <span className="flex" key={i}>
              <AgentAvatar name={r.config.agents[i].name} />
              <b>{r.config.agents[i].name}</b>
              {steps.length > 1 && ' · ' + r.config.agents[i].stage}
              {r.activeSteps?.includes(i) ? ' · Running' : ''}
            </span>
          ))}
        </div>
        {problem && <p className="warning">{problem}</p>}
        {r.base && (
          <p className="small">
            Base · {r.branch} / {r.base.slice(0, 10)}
          </p>
        )}
      </div>
      <div className="runColumns">
        <div className="runContext">
          {r.status === 'Running' && (
            <section className="runLive" aria-label="Agent activity">
              <div className="between">
                <strong>Live activity</strong>
                {!!r.activity?.length && (
                  <button
                    className="link"
                    onClick={() => {
                      const log = logRef.current
                      log.open = true
                      log.scrollIntoView({ block: 'center' })
                      const pre = log.querySelector('pre')
                      pre.scrollTop = pre.scrollHeight
                    }}
                  >
                    View log <ArrowDown />
                  </button>
                )}
              </div>
              {r.activeSteps?.length ? (
                r.activeSteps.map((step) => {
                  const agent = r.config.agents[step]
                  const event = r.activity?.findLast((e) => e.step === step)
                  return (
                    <div className="liveStep" key={step}>
                      <div className="between">
                        <b>
                          {agent.stage} · {agent.name}
                        </b>
                        {event && <time>{new Date(event.at).toLocaleTimeString()}</time>}
                      </div>
                      <code>{event?.text || 'Starting…'}</code>
                    </div>
                  )
                })
              ) : (
                <div>{r.progress || stageLabel}</div>
              )}
            </section>
          )}
          <Preview key={r.id} run={r} refresh={refresh} />
          {asking ? (
            <Questions key={r.updated} run={r} after={refresh}>
              {discussion}
            </Questions>
          ) : (
            discussion
          )}
          {!!earlier?.length && (
            <details className="entry">
              <summary>Earlier follow-ups ({earlier.length})</summary>
              {earlier.map((t, i) => (
                <Exchange key={i} turn={t} agent={r.config.agents[t.step]} />
              ))}
            </details>
          )}
          {waiting && (
            <div className="runLive between">
              <b>{stageLabel} needs your review</b>
              <button
                className="link"
                onClick={() => approvalRef.current?.scrollIntoView({ block: 'center' })}
              >
                Go to approval <ArrowDown />
              </button>
            </div>
          )}
          {full && <Dependencies run={r} refresh={refresh} />}
          <Proof r={r} />
          {r.worktree && <Worktree key={r.worktree} path={r.worktree} />}
          {r.activity?.length > 0 && (
            <details ref={logRef} className="entry">
              <summary>Command activity</summary>
              <pre>
                {r.activity
                  .map(
                    (a) =>
                      new Date(a.at).toLocaleTimeString() +
                      ' · ' +
                      (a.agent ? a.agent + ' · ' : '') +
                      r.config.agents[a.step].stage +
                      ' · ' +
                      a.text,
                  )
                  .join('\n')}
              </pre>
            </details>
          )}
        </div>
        <div className="runReports">
          {full && <h2>Stage reports</h2>}
          {full && !r.history.length && (
            <p className="small">Reports appear as agents finish each stage.</p>
          )}
          {r.history.map((h, i) => {
            const Icon = icons[h.step % 5]
            return (
              <details className="entry" key={i} open={i === r.history.length - 1 || h.user}>
                <summary>
                  {h.user ? (
                    <Icon color={shades[h.step % 5]} />
                  ) : (
                    <AgentAvatar name={r.config.agents[h.step].name} size={20} />
                  )}{' '}
                  {h.user
                    ? (h.author || 'You') +
                      ' · ' +
                      (h.decisions
                        ? 'Answers'
                        : h.approvedGroup
                          ? 'Approved ' + h.approvedGroup
                          : 'Feedback')
                    : r.config.agents[h.step].name +
                      ' · ' +
                      r.config.agents[h.step].stage +
                      (h.paused ? ' · Paused' : '')}{' '}
                  <span>{new Date(h.at).toLocaleTimeString()}</span>
                </summary>
                {h.duration != null && (
                  <div className="small usage">
                    {h.cli && (
                      <>
                        {cliName(h.cli)}
                        {h.account ? ' · ' + h.account : ''}
                        {h.model ? ' · ' + h.model : ''}
                        <br />
                      </>
                    )}
                    {duration({ elapsed: h.duration })}
                    {h.cost != null ? ' · ' + money(h.cost) : ''}
                    {h.tokens ? ' · ' + h.tokens.toLocaleString() + ' tokens' : ''}
                  </div>
                )}
                {h.outcome && (
                  <div className="scopeQuote">
                    <b>Requested outcome</b>
                    <div>{h.outcome}</div>
                  </div>
                )}
                {h.decisions ? (
                  h.decisions.map((d, j) => (
                    <div key={j} className="decision">
                      <Markdown>{d.question}</Markdown>
                      <Markdown>{d.answer}</Markdown>
                    </div>
                  ))
                ) : (
                  <Markdown>{h.text}</Markdown>
                )}
              </details>
            )
          })}

          {r.error && <div className="warning">{r.error}</div>}
          {r.hasPatch && (
            <>
              <button
                className="btn"
                onClick={() => (patch === null ? perform(() => api(path + '/patch'), P) : P(null))}
              >
                <Code />
                {patch === null ? 'Review changes' : 'Hide changes'}
              </button>
              {patch !== null && (
                <>
                  <pre>
                    {patch.slice(0, 100000)}
                    {patch.length > 100000 ? '\nPreview truncated' : ''}
                  </pre>
                  <a
                    className="link"
                    href={'data:text/plain;charset=utf-8,' + encodeURIComponent(patch)}
                    download={'foundry-' + r.number + '.patch'}
                  >
                    <DownloadSimple />
                    Download patch
                  </a>
                </>
              )}
            </>
          )}
          {r.scores.map((s) => (
            <div key={s.name} className="panel pad">
              <div className="between">
                <h3>{s.name}</h3>
                <Grade s={s} />
              </div>
              <Markdown>{s.note}</Markdown>
              {s.tokens > 0 && (
                <p>
                  {s.tokens.toLocaleString()} tokens · {money(s.cost)}
                </p>
              )}
              {root.actor.role === 'admin' && s.suggestion && s.score < s.threshold && (
                <>
                  <h3>Suggested improvement</h3>
                  <Markdown>{s.suggestion}</Markdown>
                  <button
                    className="link"
                    disabled={busy}
                    onClick={() => {
                      const c = structuredClone(f.config)
                      primary(c).instructions += '\n' + s.suggestion
                      save(c, f.name, () => notify('Agent instructions updated'))
                    }}
                  >
                    Add to primary agent instructions <Plus />
                  </button>
                </>
              )}
            </div>
          ))}
          {!r.pr &&
            f.deliveryMode !== 'patch' &&
            finished &&
            r.hasPatch &&
            f.github &&
            r.branch &&
            !r.benchmark && <Shipping run={r} path={path} refresh={() => setSequence((v) => v + 1)} />}
          {r.intake ? (
            <p className="warning">
              External request. Check the instructions before allowing agents to access your repository.
            </p>
          ) : (
            (waiting || retry) && (
              <>
                <h3>
                  {waiting ? stageLabel + ' approval' : steps.length > 1 ? 'Retry group' : 'Retry stage'}
                </h3>
                <textarea
                  rows={3}
                  placeholder={
                    waiting ? 'Describe requested changes…' : 'Additional instructions (optional)…'
                  }
                  value={feedback}
                  onChange={(e) => F(e.target.value)}
                />
              </>
            )
          )}
          <div ref={approvalRef} className="reviewActions">
            {beforeShip(r) && mergeDependents.length > 0 && (
              <section className="mergeReview">
                <strong>
                  {mergeDependents.length === 1 ? 'Run' : 'Runs'} {mergeDependents.join(', ')}{' '}
                  {mergeDependents.length === 1 ? 'needs' : 'need'} this PR to merge
                </strong>
                <p>
                  {preferDraft
                    ? 'Ship will open a draft PR for your review. Merge it to release this dependency.'
                    : 'The runner owner must publish this patch and the PR must merge to release this dependency.'}
                </p>
                {preferDraft && draftButton}
              </section>
            )}
            <div className="actions wrap">
              {canStop && (
                <button
                  className="btn danger"
                  disabled={busy || !!r.asking}
                  onClick={() => action('cancel')}
                >
                  Cancel run
                </button>
              )}
              {!r.intake && (waiting || retry) && (
                <button
                  className={'btn ' + (retry ? 'primary' : '')}
                  disabled={busy || !!r.asking || (waiting && !feedback.trim())}
                  onClick={() => action('retry')}
                >
                  {retry ? (steps.length > 1 ? 'Retry group' : 'Retry stage') : 'Request changes'}
                </button>
              )}
              {waiting && (
                <button
                  className={preferDraft ? 'btn' : 'btn primary'}
                  disabled={busy || !!r.asking || !!feedback.trim()}
                  onClick={() => action('approve')}
                >
                  <Check />
                  {preferDraft ? 'Approve without PR' : 'Approve'}
                </button>
              )}
              {!preferDraft && draftButton}
              {operator && (finished || retry) && (
                <button className="btn" onClick={() => open('New run', r.prompt)}>
                  Run again
                </button>
              )}
            </div>
          </div>
          {finished && !r.benchmark && (
            <Outcome run={r} path={path} refresh={() => setSequence((v) => v + 1)} />
          )}
          {r.author && <p>Started by {r.author}</p>}
          {r.actions?.length > 0 && (
            <details className="entry">
              <summary>Action history</summary>
              {r.actions.map((a, i) => (
                <p key={i}>
                  {a.by} · {a.action} {a.group} · {new Date(a.at).toLocaleString()}
                </p>
              ))}
            </details>
          )}
          <details className="entry">
            <summary>Run configuration</summary>
            <pre>{stringify(r.config)}</pre>
          </details>
        </div>
      </div>
    </RunFrame>
  )
}
function Help({ runner }) {
  const { root, open, f } = useApp()
  return (
    <Modal title={runner ? 'CLI sign-ins' : 'Documentation'}>
      {runner ? (
        <Signins />
      ) : (
        <>
          <h3>1. Choose a factory</h3>
          <p>
            Use the sidebar to connect a repository or switch workspaces. Each factory has its own
            blueprint and activity history.
          </p>
          <h3>2. Configure the blueprint</h3>
          <p>
            Add stages and choose edit permissions. To run agents together, select a stage and enable Run
            in parallel. A group shares one approval. In Skills, choose whether MCP tools run before a
            stage or on demand during it. Open Definition to edit the YAML.
          </p>
          <h3>3. Run and review</h3>
          <p>
            Start a run with a task or configure a trigger in Automations. Open Inbox to answer questions
            or accept the spec or request changes. Review the patch before publishing. GitHub delivery
            requires Git push access and a signed-in GitHub CLI.
          </p>
          <h3>4. Measure and improve</h3>
          <p>
            Set token prices in Settings. Define a scoring rubric and compare completed tasks in
            Benchmarks. Open a failed evaluation to apply the judge’s suggestion to future runs.
          </p>
        </>
      )}
      {!root.actor.local && (
        <div className="between">
          <span>
            {root.actor.name} · {root.actor.role}
          </span>
          <button
            className="btn"
            onClick={async () => {
              await api('logout', {})
              location.reload()
            }}
          >
            Sign out
          </button>
        </div>
      )}
      <footer>
        {root.actor.role === 'admin' && (
          <button className="btn" onClick={() => open('New factory')}>
            New factory
          </button>
        )}
        {!f.empty && root.actor.role !== 'viewer' && (
          <button className="btn primary" onClick={() => open('New run')}>
            New run
          </button>
        )}
      </footer>
    </Modal>
  )
}
export function Popup() {
  const {
    modal: { type, value },
  } = useApp()
  switch (type) {
    case 'Workspaces':
      return <Workspaces />
    case 'New workspace':
      return <NewWorkspace />
    case 'Enable sign-in':
      return <EnableSignIn />
    case 'New factory':
      return <NewFactory />
    case 'New run':
      return <NewRun value={value} />
    case 'Run':
      return <Run key={value} id={value} />
    case 'Agent':
      return <EditAgent i={value} />
    case 'Workspace loops':
      return <Loops />
    case 'Factory definition':
      return <Definition />
    case 'New automation':
    case 'Edit automation':
      return <Automation value={value} />
    case 'New scorer':
    case 'Edit scorer':
      return <Scorer i={value} />
    case 'New benchmark':
      return <Benchmark />
    default:
      return <Help runner={type === 'Local runner'} />
  }
}
