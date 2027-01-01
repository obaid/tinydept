import Markdown from './Markdown'
import AgentAvatar from './AgentAvatar'
import React, { useState, useEffect, useRef } from 'react'
import { Plus, Trash, Plugs, Books, DownloadSimple, ShieldCheck, GitBranch } from '@phosphor-icons/react'
import { api, useApp, Form, Submit, Select, Empty } from './common'
import { parse } from 'yaml'
export function Bindings({ value, set }) {
  const stages = useApp().f.config.agents.map((a) => a.stage)
  return (
    <div className="bindings">
      {stages.map((stage) => (
        <button
          key={stage}
          type="button"
          aria-pressed={value.includes(stage)}
          onClick={() =>
            set(value.includes(stage) ? value.filter((s) => s !== stage) : [...value, stage])
          }
        >
          {stage}
        </button>
      ))}
    </div>
  )
}
const catalog = [
  ['checkout', 'Checkout revision', 'Identify the base commit.'],
  ['changes', 'Changed files', 'Count added and removed lines by file.'],
  ['whitespace', 'Whitespace check', 'Check tracked changes for spacing errors.'],
]
function ImportSkill({ config, set }) {
  const { notify } = useApp()
  const file = useRef()
  async function read(event) {
    const item = event.target.files[0]
    if (!item) return
    event.target.value = ''
    try {
      if (item.size > 65536) throw Error('Choose a Markdown skill smaller than 64 KB.')
      const raw = (await item.text()).replaceAll('\r\n', '\n').trim()
      const front = raw.match(/^---\n([\s\S]*?)\n---(?:\n|$)/)
      const meta = front ? parse(front[1], { maxAliasCount: 0 }) : {}
      const name = String(meta?.name || item.name.replace(/\.md$/i, '')).trim()
      const instructions = raw.slice(front?.[0].length || 0).trim()
      if (!instructions || instructions.length > 6000 || !name || name.length > 60)
        throw Error('Use a name up to 60 characters and 1–6,000 characters of Markdown.')
      set({ ...config, skills: [...config.skills, { name, instructions, stages: [] }] })
      notify('Imported instructions. Review the text and assign stages before saving.')
    } catch (e) {
      notify(e.message, true)
    }
  }
  return (
    <>
      <input
        type="file"
        style={{ display: 'none' }}
        ref={file}
        accept=".md,text/markdown"
        onChange={read}
      />
      <button
        type="button"
        className="btn"
        disabled={config.skills.length >= 12}
        onClick={() => file.current.click()}
      >
        Import .md
      </button>
    </>
  )
}
function Servers({ config: c, set: S }) {
  const { root, f, notify } = useApp()
  const base = 'workspaces/' + f.workspace
  const [servers, L] = useState([]),
    [draft, D] = useState(null),
    [tools, T] = useState({}),
    [busy, B] = useState(false),
    [error, E] = useState('')
  const admin = root.actor.role === 'admin'
  async function load() {
    const data = await api(base)
    L(data.servers)
  }
  useEffect(() => {
    load().catch((e) => E(e.message))
  }, [base])
  async function request(fn) {
    B(true)
    E('')
    try {
      await fn()
      await load()
    } catch (e) {
      E(e.message)
    } finally {
      B(false)
    }
  }
  function field(key, label, placeholder, area = false) {
    const El = area ? 'textarea' : 'input'
    return (
      <label>
        {label}
        <El
          value={draft[key]}
          placeholder={placeholder}
          onChange={(e) => D({ ...draft, [key]: e.target.value })}
        />
      </label>
    )
  }
  function register() {
    return request(async () => {
      const { name, type, command, args, url, secretRef } = draft
      const endpoint =
        type === 'http' ? { type, url } : { type, command, args: args.split('\n').filter(Boolean) }
      await api(base + '/servers', { name, endpoint, secretRef: secretRef || undefined })
      D(null)
      notify(
        root.actor.owner
          ? 'Server added. Discover its tools to configure a stage.'
          : 'Sent to the runner owner for approval.',
      )
    })
  }
  function update(i, props) {
    S({ ...c, mcp: c.mcp.map((x, j) => (j === i ? { ...x, ...props } : x)) })
  }
  const isolated = root.workspaces.find((w) => w.id === f.workspace)?.isolated
  const baseStage = c.agents.find((a) => a.enabled).stage
  return (
    <section className="panel pad servers">
      <div className="between wrap">
        <h2 className="flex">
          <Plugs color="var(--lime)" />
          MCP servers
        </h2>
        {admin && !draft && (
          <button
            className="btn"
            type="button"
            onClick={() => D({ type: 'http', name: '', url: '', args: '', command: '', secretRef: '' })}
          >
            <Plus />
            Add server
          </button>
        )}
      </div>
      <p>
        Select a tool, choose when it runs and assign stages. Save the blueprint to apply changes to
        future runs.
      </p>
      {draft && (
        <div className="entry stageFields">
          <div className="columns">
            <label>
              Transport
              <Select label="Transport" value={draft.type} onChange={(type) => D({ ...draft, type })}>
                <option value="http">Streamable HTTP</option>
                <option value="stdio">{isolated ? 'Docker stdio' : 'Local stdio'}</option>
              </Select>
            </label>
            {field('name', 'Server name', 'Connection name')}
          </div>
          {draft.type === 'http' ? (
            field('url', 'Server URL', 'https://…/mcp')
          ) : (
            <>
              {field('command', 'Absolute executable path', '/absolute/path/to/executable')}
              {field('args', 'Arguments · one per line', 'One argument per line', true)}
            </>
          )}
          {field('secretRef', 'Credential variable · optional', 'FOUNDRY_MCP_…')}
          <p>
            Use a runner environment variable for credentials. Never paste a token here.{' '}
            {draft.type === 'stdio'
              ? isolated
                ? 'Use an executable installed in the Docker worker image. It runs offline in a separate container and receives the credential in MCP_TOKEN.'
                : 'This program runs as the runner user and receives the credential in MCP_TOKEN.'
              : 'The server receives the credential as a bearer token.'}
          </p>
          <div className="actions">
            <button
              type="button"
              className="btn"
              onClick={() => {
                D(null)
                E('')
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn primary"
              disabled={
                busy || !draft.name.trim() || !(draft.type === 'http' ? draft.url : draft.command).trim()
              }
              onClick={register}
            >
              {root.actor.owner ? 'Register server' : 'Request approval'}
            </button>
          </div>
        </div>
      )}
      {error && <p className="warning">{error}</p>}
      {servers.map((server) => {
        const path = base + '/servers/' + server.id
        const catalog = tools[server.id]
        return (
          <div key={server.id} className="skill">
            <div className="between wrap">
              <div className="flex">
                <b>{server.name}</b>
                <small className={'status ' + (server.approved ? 'Completed' : 'Waiting')}>
                  {server.approved
                    ? server.transport === 'http'
                      ? 'HTTP'
                      : 'stdio'
                    : 'Pending approval'}
                </small>
              </div>
              {admin && (
                <div className="actions">
                  {server.approved ? (
                    <button
                      className="btn"
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        request(async () => T({ ...tools, [server.id]: await api(path + '/tools', {}) }))
                      }
                    >
                      Discover tools
                    </button>
                  ) : (
                    root.actor.owner && (
                      <button
                        type="button"
                        className="btn"
                        disabled={busy}
                        onClick={() =>
                          confirm(
                            'Approve this endpoint and its credential for everyone in this workspace?',
                          ) && request(() => api(path + '/approve', {}))
                        }
                      >
                        Approve server
                      </button>
                    )
                  )}
                  <button
                    aria-label={'Remove ' + server.name}
                    className="icon"
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      confirm(
                        'Disconnect ' +
                          server.name +
                          ' for this workspace? Future calls from any factory will stop until the bindings are removed or replaced.',
                      ) && request(() => api(path, null, 'DELETE'))
                    }
                  >
                    <Trash />
                  </button>
                </div>
              )}
            </div>
            {admin && (
              <code>
                {server.endpoint.url ||
                  JSON.stringify([server.endpoint.command, ...server.endpoint.args])}
                {server.secretRef ? ' · ' + server.secretRef : ''}
              </code>
            )}
            {catalog && (
              <div className="flex wrap">
                {!catalog.length && <p>No tools advertised by this server.</p>}
                {catalog.map((tool) => (
                  <button
                    type="button"
                    key={tool.name}
                    className="btn"
                    disabled={c.mcp.length >= 24}
                    title={tool.description}
                    onClick={() =>
                      S({
                        ...c,
                        mcp: [
                          ...c.mcp,
                          { serverId: server.id, tool: tool.name, args: '{}', stages: [baseStage] },
                        ],
                      })
                    }
                  >
                    <Plus />
                    {tool.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )
      })}
      {c.mcp.map((call, i) => {
        const server = servers.find((s) => s.id === call.serverId)
        const tool = tools[call.serverId]?.find((t) => t.name === call.tool)
        return (
          <div className="skill" key={i}>
            <div className="between">
              <b>
                {server?.name || 'Disconnected'} / {call.tool}
              </b>
              <button
                type="button"
                className="icon"
                aria-label="Remove tool call"
                onClick={() => S({ ...c, mcp: c.mcp.filter((_, j) => i !== j) })}
              >
                <Trash />
              </button>
            </div>
            {tool && (
              <details>
                <summary>Tool input schema</summary>
                <Markdown>{tool.description}</Markdown>
                <pre>{tool.schema}</pre>
              </details>
            )}
            <label>
              Tool access
              <Select
                label="Tool access"
                value={call.mode || 'before'}
                onChange={(mode) => update(i, { mode })}
              >
                <option value="before">Before stage · Fixed arguments</option>
                <option value="agent">During stage · Agent chooses arguments</option>
              </Select>
            </label>
            {call.mode === 'agent' ? (
              <p>
                The agent can call this tool repeatedly with its own inputs. Assign only tools this agent
                may use without confirmation. Each call appears in Activity.
              </p>
            ) : (
              <>
                <label>
                  Arguments · JSON object
                  <textarea
                    spellCheck={false}
                    value={call.args}
                    maxLength={8192}
                    onChange={(e) => update(i, { args: e.target.value })}
                  />
                </label>
                <p>
                  Arguments are visible in run history. Choose trusted tools only. Calls may have side
                  effects and repeat on retries.
                </p>
              </>
            )}
            <Bindings value={call.stages} set={(stages) => update(i, { stages })} />
          </div>
        )
      })}
    </section>
  )
}

export function Team({ save }) {
  const { f, root } = useApp()
  const [c, S] = useState({ team: '', skills: [], tools: [], ...f.config })
  const admin = root.actor.role === 'admin'
  function update(i, props) {
    S({ ...c, skills: c.skills.map((s, j) => (i === j ? { ...s, ...props } : s)) })
  }
  return (
    <Form submit={() => save(c)}>
      <fieldset className="team" disabled={!admin}>
        <section className="panel pad teamtop">
          <label>
            Team name
            <input
              maxLength={60}
              value={c.team}
              placeholder="Web Experience"
              onChange={(e) => S({ ...c, team: e.target.value })}
            />
          </label>
          <div>
            <b className="flex">
              <GitBranch />
              {f.github || f.name}
            </b>
            <p>Choose which stages receive each skill and tool result. Changes apply to future runs.</p>
          </div>
        </section>
        <div className="teamgrid">
          <section className="panel pad">
            <div className="between wrap">
              <h2 className="flex">
                <Books color="var(--lime)" />
                Team skills
              </h2>
              <div className="actions">
                <ImportSkill config={c} set={S} />
                <button
                  type="button"
                  disabled={c.skills.length >= 12}
                  className="btn"
                  onClick={() =>
                    S({
                      ...c,
                      skills: [
                        ...c.skills,
                        {
                          name: '',
                          instructions: '',
                          stages: [
                            (
                              c.agents.find((a) => a.enabled && a.write) ||
                              c.agents.find((a) => a.enabled)
                            ).stage,
                          ],
                        },
                      ],
                    })
                  }
                >
                  <Plus />
                  Add skill
                </button>
              </div>
            </div>
            {!c.skills.length && (
              <p>Add reusable instructions for your agents. Keep credentials out of skills.</p>
            )}
            {c.skills.map((skill, i) => (
              <div className="skill" key={i}>
                <div className="flex">
                  <input
                    aria-label="Skill name"
                    placeholder="Skill name"
                    required
                    value={skill.name}
                    maxLength={60}
                    onChange={(e) => update(i, { name: e.target.value })}
                  />
                  <button
                    type="button"
                    className="icon"
                    aria-label={'Remove ' + (skill.name || 'skill')}
                    onClick={() => S({ ...c, skills: c.skills.filter((_, j) => j !== i) })}
                  >
                    <Trash />
                  </button>
                </div>
                <textarea
                  rows={3}
                  aria-label="Skill instructions"
                  placeholder="What should this agent do?"
                  required
                  value={skill.instructions}
                  maxLength={6000}
                  onChange={(e) => update(i, { instructions: e.target.value })}
                />
                {skill.instructions && (
                  <details className="entry">
                    <summary>Preview skill</summary>
                    <Markdown>{skill.instructions}</Markdown>
                  </details>
                )}
                <Bindings value={skill.stages} set={(stages) => update(i, { stages })} />
                {!skill.stages.length && (
                  <p className="warning">Unassigned. Select a stage to use this skill.</p>
                )}
              </div>
            ))}
          </section>
          <section className="panel pad">
            <div className="between">
              <h2 className="flex">
                <Plugs color="var(--lime)" />
                Git MCP
              </h2>
              <span className="status Completed">Local · Read only</span>
            </div>
            <p>
              Choose when each tool runs. During a stage, the agent can inspect its own checkout. Clear
              all stages to turn a tool off.
            </p>
            {catalog.map(([name, title, desc]) => (
              <div className="skill" key={name}>
                <b>{title}</b>
                <p>{desc}</p>
                {c.tools.some((t) => t.name === name) && (
                  <Select
                    label={title + ' access'}
                    value={c.tools.find((t) => t.name === name).mode || 'before'}
                    onChange={(mode) =>
                      S({ ...c, tools: c.tools.map((t) => (t.name === name ? { ...t, mode } : t)) })
                    }
                  >
                    <option value="before">Before stage</option>
                    <option value="agent">During stage · Agent decides</option>
                  </Select>
                )}
                <Bindings
                  value={c.tools.find((t) => t.name === name)?.stages || []}
                  set={(stages) =>
                    S({
                      ...c,
                      tools: [
                        ...c.tools.filter((t) => t.name !== name),
                        ...(stages.length
                          ? [{ ...c.tools.find((t) => t.name === name), name, stages }]
                          : []),
                      ],
                    })
                  }
                />
              </div>
            ))}
          </section>
        </div>
        <Servers config={c} set={S} />
      </fieldset>
      {admin && <Submit>Save changes</Submit>}
    </Form>
  )
}
export function Proof({ r }) {
  const auth = r.activity?.filter((a) => a.kind === 'auth') || []
  const checks = r.activity?.filter((a) => a.kind === 'login') || []
  if (!checks.length) return null
  const complete = auth.length === checks.length
  const incomplete = r.activity?.filter((a) => a.kind === 'recovery' && a.awaitingInit).length || 0
  return (
    <div className="panel pad proof">
      <div className="between">
        <b className="flex">
          <ShieldCheck color={complete ? 'var(--lime)' : 'var(--amber)'} />
          Claude Code · {[...new Set(checks.map((a) => a.account))].join(', ')}
        </b>
        <span className={'status ' + (complete ? 'Completed' : 'Waiting')}>
          {auth.length} of {checks.length} verified
        </span>
      </div>
      <p>
        {complete
          ? 'Claude.ai sign-in confirmed. Every listed Claude call reported API key source “none”.'
          : incomplete && auth.length + incomplete === checks.length
            ? incomplete +
              (incomplete === 1 ? ' attempt stalled' : ' attempts stalled') +
              ' before Claude confirmed the key source. These attempts remain unverified.'
            : 'Some Claude calls lack a verified key source. Check the activity log.'}
      </p>
    </div>
  )
}
const types = {
  docker: 'Docker',
  login: 'Sign-in',
  auth: 'Verified',
  blocked: 'Blocked',
  tool: 'Tool',
  mcp: 'MCP',
  skill: 'Skill',
  task: 'Task',
  status: 'Status',
  dependency: 'Dependency',
  visual: 'Visual check',
  question: 'Question',
  discussion: 'Follow-up',
  answer: 'Answer',
  action: 'Action',
  github: 'GitHub',
  worktree: 'Worktree',
  outcome: 'Outcome',
  stage: 'Stage',
}
export function Activity() {
  const { f, open, filters, setFilters, activityText, activityAgent } = useApp()
  const { run = '', kind = '' } = filters
  const R = (run) => setFilters({ ...filters, run }, false)
  const K = (kind) => setFilters({ ...filters, kind }, false)
  const [data, D] = useState(null),
    [err, E] = useState('')
  useEffect(() => {
    let alive = true
    api(f.id + '/activity' + (run ? '?run=' + encodeURIComponent(run) : ''))
      .then((rows) => {
        if (alive) {
          D(rows)
          E('')
        }
      })
      .catch((e) => {
        if (alive) E(e.message)
      })
    return () => {
      alive = false
    }
  }, [f.id, f.revision, run])
  const rows = (data || []).filter((e) => !kind || e.kind === kind)
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json' }))
    a.download = 'tinydept-activity.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <section className="panel eventlist">
      <div className="between wrap">
        <div className="flex wrap">
          <Select
            label="Filter by run"
            value={run}
            onChange={(id) => {
              D(null)
              R(id)
            }}
          >
            <option value="">All runs</option>
            {f.runs.map((r) => (
              <option key={r.id} value={r.id}>
                #{r.number} · {r.title.slice(0, 45)}
              </option>
            ))}
          </Select>
          <Select label="Event type" value={kind} onChange={K}>
            <option value="">All events</option>
            {Object.entries(types).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        <button className="btn" disabled={!rows.length} onClick={download}>
          <DownloadSimple />
          Export JSON
        </button>
      </div>
      {err && <p className="warning">{err}</p>}
      {!rows.length && (
        <Empty>
          {data ? 'No matching activity. Start a run or adjust the filters.' : 'Loading events…'}
        </Empty>
      )}
      {rows.map((e, i) => (
        <button className="event" key={i} onClick={() => open('Run', e.id)}>
          <time title={new Date(e.at).toLocaleString()}>{new Date(e.at).toLocaleTimeString()}</time>
          <span className="eventkind" data-kind={e.kind}>
            {types[e.kind] || 'Tool'}
          </span>
          <span className="eventtext">{activityText(e)}</span>
          <span className="eventstage">
            {e.agent ? (
              <>
                <AgentAvatar name={e.agent} size={20} />
                <span>
                  <b>{activityAgent(e)}</b>
                  {e.stage}
                </span>
              </>
            ) : (
              e.stage || e.team
            )}
          </span>
          <span title={e.title}>#{e.number}</span>
        </button>
      ))}
      {!run && data?.length === 500 && (
        <p className="pad">Showing the latest 500 events. Select one run for its full history.</p>
      )}
    </section>
  )
}
