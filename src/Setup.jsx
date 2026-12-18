import React, { useState } from 'react'
import {
  ArrowRight,
  Check,
  GitBranch,
  GithubLogo,
  FolderOpen,
  TerminalWindow,
  Stack,
  ArrowLeft,
  GitFork,
  Plugs,
  ShieldCheck,
  TreeStructure,
} from '@phosphor-icons/react'
import { api, useApp, Select, Toggle } from './common'
import './setup.css'

const steps = [
  [
    'Project',
    FolderOpen,
    'Connect this project',
    'Check what we found in the folder where you started dev-factory.',
  ],
  ['Agents', TerminalWindow, 'Choose your agents', 'Use an existing CLI subscription or sign in here.'],
  [
    'Pipeline',
    TreeStructure,
    'Choose a starting loop',
    'Change stages, prompts and dependencies later in Blueprint.',
  ],
  [
    'Capabilities',
    Plugs,
    'Connect project context',
    'Choose which instructions and tools your agents can use.',
  ],
  [
    'Permissions',
    ShieldCheck,
    'Set the approval gates',
    'Decide where the factory pauses for your review.',
  ],
]
function Row({ icon: Icon, label, children }) {
  return (
    <div className="setupRow">
      <span>
        <Icon />
        {label}
      </span>
      <strong>{children}</strong>
    </div>
  )
}
export default function Setup() {
  const { root, perform, change, busy, open } = useApp()
  const p = root.project
  const w = root.workspaces.find((w) => w.id === 'default')
  const [step, goto] = useState(0)
  const [data, set] = useState({
    name: p.shared?.name || p.name,
    cli: root.runners.claude.ready ? 'claude' : 'codex',
    reviewCli: '',
    template: 'loop',
    tools: true,
    instructions: !!p.docs.length,
    spec: true,
    review: true,
    skills: [],
    delivery: p.github ? 'draft' : 'patch',
    initialize: false,
  })
  const update = (key, value) => set((old) => ({ ...old, [key]: value }))
  const toggle = (key) => ({ value: data[key], set: (v) => update(key, v) })
  const runner = (key, label, inherit) => (
    <label>
      {label}
      <Select label={label} value={data[key]} onChange={(v) => update(key, v)}>
        {inherit && <option value="">Same as primary</option>}
        {Object.entries(root.runners).map(([k, r]) => (
          <option value={k} key={k}>
            {r.name} · {r.ready ? r.account : 'Sign-in required'}
          </option>
        ))}
      </Select>
    </label>
  )
  const current = steps[step]
  const shared = p.shared
  const advance = () => {
    if (step === 4)
      perform(
        () => api('project/setup', data),
        (result) => change(result.id),
      )
    else goto(step + 1)
  }
  return (
    <main className="onboard">
      <div className="setupFrame">
        <header>
          <div>
            <img src="/mark.svg" alt="" width="28" />
            dev-factory
          </div>
          <small>
            <a href="/docs/setup" target="_blank" rel="noopener">
              Setup guide ↗
            </a>
          </small>
        </header>
        <div className="setupBody">
          <nav aria-label="Setup steps">
            {steps.map(([name, Icon], i) => (
              <button
                key={name}
                disabled={i > step || busy}
                aria-current={step === i ? 'step' : undefined}
                onClick={() => goto(i)}
              >
                <span>{i < step ? <Check weight="bold" /> : <Icon />}</span>
                <b>{name}</b>
              </button>
            ))}
            <div className="setupNote">
              <GitFork size={24} />
              <strong>One run, one worktree</strong>
              <p>Your current checkout stays available while agents work.</p>
            </div>
          </nav>
          <section className="setupContent">
            <div className="stepCount">STEP 0{step + 1} / 05</div>
            <h1>
              {shared && step >= 2
                ? ['Review the shared loop', 'Shared capabilities', 'Confirm project setup'][step - 2]
                : current[2]}
            </h1>
            <p>
              {shared && step >= 2
                ? 'This project includes a factory.yaml file. Settings are inherited from the project.'
                : current[3]}
            </p>
            <div className="setupFields" key={step}>
              {step === 0 && (
                <>
                  <label>
                    Factory name
                    <input
                      value={data.name}
                      maxLength={42}
                      readOnly={!!shared}
                      onChange={(e) => update('name', e.target.value)}
                    />
                  </label>
                  <div className="setupList">
                    <Row icon={FolderOpen} label="Folder">
                      {p.root}
                    </Row>
                    <Row icon={GitBranch} label="Git">
                      {p.head ? (p.branch || 'Detached') + ' · ' + p.head.slice(0, 8) : 'No commits yet'}
                    </Row>
                    <Row icon={GithubLogo} label="GitHub">
                      {p.github || 'Local repository'} {p.login ? ' · @' + p.login : ' · Signed out'}
                    </Row>
                    <Row icon={Stack} label="Project">
                      {[p.stack, ...p.scripts].join(' · ')}
                    </Row>
                  </div>
                  {!p.head && (
                    <>
                      <Toggle {...toggle('initialize')}>
                        Initialize Git with an empty first commit
                      </Toggle>
                      <p>Only committed files enter a run. Commit your project files when ready.</p>
                    </>
                  )}
                  {p.dirty && <p>Local edits detected. Runs use committed files only.</p>}
                  {!p.login && (
                    <p>
                      GitHub is optional. Use <code>gh auth login</code> for pull requests.
                    </p>
                  )}
                </>
              )}
              {step === 1 && (
                <>
                  <label>
                    Execution environment
                    <Select
                      label="Execution environment"
                      value={w.isolated ? 'docker' : 'local'}
                      onChange={(v) =>
                        perform(
                          () => api('project/runner', { isolated: v === 'docker' }),
                          () => {},
                        )
                      }
                    >
                      <option value="local">Local · use this Mac or PC</option>
                      <option value="docker">Docker · separate CLI profiles</option>
                    </Select>
                  </label>
                  {w.isolated && !p.docker && (
                    <p className="warning">
                      Start Docker and build the worker image before running a task.
                    </p>
                  )}
                  {shared ? (
                    <p>Uses {shared.providers.join(' and ')} from the shared loop.</p>
                  ) : (
                    <div className="setupPair">
                      {runner('cli', 'Primary agent')}
                      {runner('reviewCli', 'Review agents', true)}
                    </div>
                  )}
                  <div className="setupList">
                    {Object.entries(root.runners).map(([key, r]) => (
                      <Row key={key} icon={TerminalWindow} label={r.name}>
                        {r.ready ? (
                          <span className="setupReady">
                            <Check />
                            {r.account}
                          </span>
                        ) : (
                          'Sign-in required'
                        )}
                      </Row>
                    ))}
                  </div>
                  <div className="between wrap">
                    <button className="btn" onClick={() => open('Local runner')}>
                      CLI sign-ins
                    </button>
                    <small>
                      {w.isolated ? 'Sign in separately for Docker.' : 'Uses local CLI sessions.'}
                    </small>
                  </div>
                </>
              )}
              {step === 2 &&
                (shared ? (
                  <div className="setupList">
                    <Row icon={TreeStructure} label="Stages">
                      {shared.stages.join(' → ')}
                    </Row>
                  </div>
                ) : (
                  root.starters.map((t) => (
                    <button
                      className={'setupOption ' + (data.template === t.id ? 'chosen' : '')}
                      aria-pressed={data.template === t.id}
                      key={t.id}
                      onClick={() => update('template', t.id)}
                    >
                      <span>
                        <b>{t.name}</b>
                        <small>{t.id === 'loop' ? 'Recommended' : t.gates + ' approvals'}</small>
                      </span>
                      <p>{t.groups.map((g) => g.join(' + ')).join(' → ')}</p>
                    </button>
                  ))
                ))}
              {step === 3 && (
                <>
                  {!shared && data.template === 'loop' && (
                    <Toggle {...toggle('tools')}>Git MCP tools for checkout, diff and whitespace</Toggle>
                  )}
                  {!!p.docs.length && !shared && (
                    <Toggle {...toggle('instructions')}>
                      Reference {p.docs.join(' and ')} in shared instructions
                    </Toggle>
                  )}
                  <div className="setupList">
                    <Row icon={Stack} label="Skills">
                      {p.skills.length ? p.skills.length + ' discovered' : 'None found'}
                    </Row>
                    {!shared &&
                      data.template !== 'minimal' &&
                      p.skills.map((s) => (
                        <Toggle
                          key={s}
                          value={data.skills.includes(s)}
                          set={(v) =>
                            update(
                              'skills',
                              v ? [...data.skills, s] : data.skills.filter((x) => x !== s),
                            )
                          }
                        >
                          {s}
                        </Toggle>
                      ))}
                    <Row icon={Plugs} label="External MCP">
                      {p.mcp.join(', ') || 'None detected'}
                    </Row>
                  </div>
                  <p>
                    Selected skills copy up to 6,000 characters into the builder’s instructions. Review
                    external servers in MCP servers before connecting them.
                  </p>
                </>
              )}
              {step === 4 && (
                <>
                  {!shared && data.template !== 'minimal' && (
                    <>
                      <Toggle {...toggle('spec')}>Approve the spec before implementation</Toggle>
                      <Toggle {...toggle('review')}>Approve the reviewed patch before Ship</Toggle>
                    </>
                  )}
                  {!shared && p.github && (
                    <Toggle
                      value={data.delivery === 'draft'}
                      set={(v) => update('delivery', v ? 'draft' : 'patch')}
                    >
                      Allow owner-approved draft pull requests
                    </Toggle>
                  )}
                  <div className="setupList">
                    <Row label="Delivery" icon={GithubLogo}>
                      {(shared?.delivery || data.delivery) === 'draft'
                        ? 'Draft PR with confirmation'
                        : 'Patch only'}
                    </Row>
                    <Row label="Shareable" icon={GitBranch}>
                      .factory/factory.yaml
                    </Row>
                    <Row label="Private" icon={FolderOpen}>
                      .factory/.local/
                    </Row>
                  </div>
                  <p>
                    Runs start in detached Git worktrees. Publishing and merging require separate
                    confirmation. Review the YAML before committing it.
                  </p>
                </>
              )}
            </div>
            <footer>
              {step > 0 ? (
                <button className="btn" disabled={busy} onClick={() => goto(step - 1)}>
                  <ArrowLeft /> Back
                </button>
              ) : (
                <span />
              )}
              <button
                className="btn primary"
                disabled={busy || !data.name.trim() || (!p.head && !data.initialize)}
                onClick={advance}
              >
                {step === 4 ? 'Open dashboard' : 'Continue'} <ArrowRight />
              </button>
            </footer>
          </section>
        </div>
      </div>
    </main>
  )
}
