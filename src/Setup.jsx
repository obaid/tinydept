import React, { useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  GitBranch,
  GithubLogo,
  FolderOpen,
  TerminalWindow,
  Stack,
  ArrowLeft,
  Pause,
  Play,
  SpeakerHigh,
  SpeakerSlash,
  ArrowUpRight,
  Power,
  Plugs,
  ShieldCheck,
  TreeStructure,
} from '@phosphor-icons/react'
import { api, useApp, Select, Toggle } from './common'
import { LaunchScreen, TerminalArt, useEffects } from './SetupTerminal'
import { rememberBuilder } from './BuildGuide'
import SetupTeam, { teamIssue } from './SetupTeam'
import { Designer, DraftNotes } from './Designer'
import { blueprints } from './blueprints'
import './setup.css'

const standardSteps = [
  [
    'Project',
    FolderOpen,
    'Open your department',
    'Name your factory and check the project details below.',
  ],
  [
    'Agents',
    TerminalWindow,
    'Choose your agents',
    'Install a coding tool and sign in with your subscription.',
  ],
  [
    'Pipeline',
    TreeStructure,
    'Choose a pipeline',
    'Choose a starting point. Edit stages in Blueprint after setup.',
  ],
  ['Capabilities', Plugs, 'Load your tools', 'Choose which instructions and tools your agents can use.'],
  ['Permissions', ShieldCheck, 'Set approval gates', 'Decide where the factory pauses for your review.'],
]
const customSteps = [
  ...standardSteps.slice(0, 3),
  [
    'Team',
    TerminalWindow,
    'Build your team',
    'Each agent owns a stage. Add agents in the order they should work. You can set up parallel stages in Blueprint.',
  ],
  [
    'Launch',
    ShieldCheck,
    'Open your blueprint',
    'Check who can edit files and choose when to pause. You can try a task in Blueprint after setup.',
  ],
]
const templates = {
  ...Object.fromEntries(blueprints.map((b) => [b.id, [b.label, b.description]])),
  loop: ['Recommended', 'Verify and Accessibility run in parallel. Both finish before Ship.'],
  standard: ['Single review', 'One reviewer checks the implementation before Ship.'],
  minimal: [
    'Read-only start',
    'Start with Pip in a read-only stage. Add agents, assign their jobs and choose who can edit files.',
  ],
}
function PipelinePreview({ pipeline, spec, review, agents }) {
  const { gateAfter, id } = pipeline
  const groups = agents ? agents.map((a) => [a.stage.trim() || 'New stage']) : pipeline.groups
  const names = agents ? agents.map((a) => [a.name.trim() || 'New agent']) : pipeline.names
  const pauses = agents
    ? agents.flatMap((a, i) => (a.gate ? [i] : []))
    : id
      ? gateAfter.filter((i) => (groups[i].includes('Spec') ? spec : review))
      : gateAfter
  const vertical = groups.length > 5 || groups.flat().some((stage) => stage.length > 14)
  return (
    <div className="setupPreview" aria-live="polite" aria-atomic="true">
      <div className="flowHeading">
        <b>{pipeline.name}</b>
        <span>
          {pauses.length > 0 && <Pause weight="fill" aria-hidden="true" />}
          {pauses.length || 'No'} approval{pauses.length === 1 ? '' : 's'}
        </span>
      </div>
      <div key={id} className={'setupFlow' + (vertical ? ' vertical' : '')}>
        {groups.map((group, i) => (
          <React.Fragment key={i}>
            <div className={group.length > 1 ? 'flowGroup parallel' : 'flowGroup'}>
              {group.length > 1 && <small>Parallel</small>}
              {group.map((stage, j) => (
                <div className="flowNode" key={stage}>
                  <b>{stage}</b>
                  <span>{names[i][j]}</span>
                </div>
              ))}
            </div>
            {(i < groups.length - 1 || pauses.includes(i)) && (
              <div className="flowLink">
                {pauses.includes(i) && (
                  <span role="img" aria-label="Approval required" title="Approval required">
                    <Pause weight="fill" />
                  </span>
                )}
                {i < groups.length - 1 && <ArrowRight aria-hidden="true" />}
              </div>
            )}
          </React.Fragment>
        ))}
      </div>
      {id && <p>{templates[id][1]}</p>}
    </div>
  )
}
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
export default function Setup({ launch, setLaunch, offline }) {
  const { root, f, perform, change, busy, open, notify, refresh } = useApp()
  const p = root.project
  const w = root.workspaces.find((w) => w.id === 'default')
  const [designing, design] = useState(false)
  const [draft, setDraft] = useState(null)
  const [generating, wait] = useState(false)
  const [step, setStep] = useState(0)
  const [teams, setTeams] = useState(() => {
    const minimal = root.starters.find((t) => t.id === 'minimal')
    return minimal?.multiAgent
      ? {
          minimal: [{ ...minimal.firstStage, write: false, reviewer: false }],
          ...Object.fromEntries(blueprints.map((b) => [b.id, b.agents])),
        }
      : {}
  })
  const starting = !!launch
  const heading = useRef()
  useLayoutEffect(() => {
    if (step !== 0 || p.shared) heading.current?.focus({ preventScroll: true })
  }, [step, !!p.shared])
  const { motion, sound, play, toggleMotion, toggleSound } = useEffects()
  function goto(i) {
    if (i === step) return
    play(i > step ? [392, 523, 784] : [523, 392])
    setStep(i)
    window.scrollTo(0, 0)
  }
  const nativeChecks = root.nativeServer || (root.nativePreview && !root.nativePreview.docker)
  const [data, set] = useState({
    name: p.shared?.name || p.name,
    cli: root.runners.claude.ready ? 'claude' : 'codex',
    reviewCli: '',
    template: 'loop',
    tools: true,
    browser: false,
    verification: !nativeChecks && !!p.scripts?.includes('test'),
    instructions: !!p.docs.length,
    spec: true,
    review: true,
    skills: [],
    delivery: p.github ? 'draft' : 'patch',
    initialize: false,
  })
  const update = (key, value) => set((old) => ({ ...old, [key]: value }))
  const toggle = (key) => ({ value: data[key], set: (v) => update(key, v) })
  const choseProvider = useRef(false)
  useLayoutEffect(() => {
    if (choseProvider.current || root.runners[data.cli]?.ready) return
    const first = Object.keys(root.runners).find((key) => root.runners[key].ready)
    if (first) set((old) => ({ ...old, cli: first }))
  }, [data.cli, root.runners.codex.ready, root.runners.claude.ready])
  const runner = (key, label, inherit) => (
    <label>
      {label}
      <Select
        label={label}
        value={data[key]}
        onChange={(v) => {
          if (key === 'cli') choseProvider.current = true
          update(key, v)
        }}
      >
        {inherit && <option value="">Same as primary</option>}
        {Object.entries(root.runners).map(([k, r]) => (
          <option value={k} key={k}>
            {r.name} · {r.ready ? r.account : 'Sign-in required'}
          </option>
        ))}
      </Select>
    </label>
  )
  const shared = p.shared
  const team = draft?.agents || teams[data.template]
  const updateTeam = (agents) =>
    draft ? setDraft({ ...draft, agents }) : setTeams((old) => ({ ...old, [data.template]: agents }))
  const custom = data.template === 'minimal' || !!team
  const steps = team ? customSteps : standardSteps
  const current = steps[step]
  const destination = custom ? 'Blueprint' : 'Overview'
  const disabled =
    busy ||
    generating ||
    (step === 2 && designing && !draft) ||
    starting ||
    !data.name.trim() ||
    (!p.head && !data.initialize) ||
    !!(team && step >= 3 && teamIssue(team))
  const advance = async () => {
    if (disabled) return
    if (step !== 4) return goto(step + 1)
    play([262, 330, 392])
    setLaunch('saving')
    if (custom) import('./controls').catch(() => {})
    window.scrollTo(0, 0)
    try {
      const result = await api(
        'project/setup',
        custom
          ? {
              ...data,
              skills: [],
              agents: team,
              ...(draft ? { context: draft.context, designed: true, approved: true } : {}),
            }
          : data,
      )
      setLaunch('opening')
      if (!draft && data.template === 'minimal') rememberBuilder(result.id, data.reviewCli || data.cli)
      change(result.id, '', destination)
    } catch (error) {
      setLaunch('')
      notify(error.message, true)
    }
  }
  return (
    <main className={'onboard' + (motion ? '' : ' still') + (starting ? ' starting' : '')}>
      <div className="monitorCase">
        <div className="monitorInset">
          <div className="terminalGlass">
            <div className="setupFrame">
              <header>
                <div className="setupBrand">
                  <TerminalWindow weight="bold" size={24} /> Tiny Dept. OS <span>/</span>{' '}
                  <small>{starting ? 'System startup' : 'Setup utility'}</small>
                </div>
                <a href="/docs/setup" target="_blank" rel="noopener">
                  Setup guide <ArrowUpRight size={15} />
                </a>
              </header>
              {starting && (
                <LaunchScreen
                  destination={destination}
                  name={data.name}
                  saved={launch === 'opening'}
                  factory={launch === 'opening' && f?.id ? f : null}
                  offline={offline}
                  refresh={refresh}
                  motion={motion}
                  play={play}
                  setLaunch={setLaunch}
                />
              )}
              <nav aria-label="Setup steps">
                {steps.map(([name, Icon], i) => (
                  <button
                    key={name}
                    title={name}
                    aria-label={name}
                    disabled={i > step || busy || starting}
                    aria-current={step === i ? 'step' : undefined}
                    onClick={() => goto(i)}
                  >
                    <span>{i < step ? <Check weight="bold" size={14} /> : <Icon size={16} />}</span>
                    <b>{name}</b>
                  </button>
                ))}
              </nav>

              <section className="setupContent" key={step}>
                <div className="screenSweep" aria-hidden="true" />
                <div className="terminalTitle">
                  <div>
                    <h1 aria-live="polite" ref={heading} tabIndex={-1}>
                      {shared && step >= 2
                        ? ['Review your pipeline', 'Shared tools', 'Confirm setup'][step - 2]
                        : current[2]}
                    </h1>
                    <p>
                      {shared && step >= 2
                        ? 'This project inherits its settings from .tinydept/factory.yaml.'
                        : step === 1 && w.isolated
                          ? 'Sign in separately for each CLI you use in Docker.'
                          : current[3]}
                    </p>
                  </div>
                  <TerminalArt
                    step={step}
                    active={
                      (data.tools && data.template === 'loop') ||
                      data.instructions ||
                      data.skills.length > 0
                    }
                  />
                </div>
                <div className="setupFields" inert={starting}>
                  {step === 0 && (
                    <>
                      <label>
                        Factory name
                        <span className="terminalPrompt">
                          <span aria-hidden="true">&gt;</span>
                          <input
                            autoFocus={!shared}
                            value={data.name}
                            maxLength={42}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.nativeEvent.isComposing) advance()
                            }}
                            readOnly={!!shared}
                            onChange={(e) => update('name', e.target.value)}
                          />
                        </span>
                      </label>
                      <div className="setupList repoScan">
                        <Row icon={FolderOpen} label="Folder">
                          {p.root}
                        </Row>
                        <Row icon={GitBranch} label="Git">
                          {p.head
                            ? (p.branch || 'Detached') + ' · ' + p.head.slice(0, 8)
                            : 'No commits yet'}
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
                        <div className="between setupConnection">
                          <p>Connect GitHub for issues and draft PRs, or skip for local patches.</p>
                          <button
                            type="button"
                            className="btn"
                            onClick={() => open('Local runner', 'github')}
                          >
                            <GithubLogo /> Connect GitHub
                          </button>
                        </div>
                      )}
                    </>
                  )}
                  {step === 1 && (
                    <>
                      {root.nativeServer ? (
                        <p>
                          Native agents · Owner only. Agents run directly on this server with the service
                          account’s file access.
                        </p>
                      ) : root.selfHosted ? (
                        <p>
                          Docker workers · Sign in to each provider you want to use on this server. Your
                          laptop’s sessions stay on your laptop.
                        </p>
                      ) : (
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
                            <option value="local">Local · use this machine</option>
                            <option value="docker">Docker · separate CLI profiles</option>
                          </Select>
                        </label>
                      )}
                      {w.isolated && !p.docker && (
                        <p className="warning">Use Install &amp; sign in to set up the Docker worker.</p>
                      )}
                      {shared ? (
                        <p>Uses {shared.providers.join(' and ')} from the shared loop.</p>
                      ) : (
                        <div className="setupPair">
                          {runner('cli', 'Primary agent')}
                          {runner('reviewCli', 'Review agents', true)}
                        </div>
                      )}
                      <div className="runnerIdentities">
                        <div className="setupList">
                          {Object.entries(root.runners).map(([key, r]) => (
                            <Row key={key} icon={TerminalWindow} label={r.name}>
                              {r.ready ? (
                                <span className="setupReady">
                                  <Check />
                                  {r.account}
                                </span>
                              ) : r.message === 'CLI not installed' ? (
                                'Install needed'
                              ) : (
                                'Sign-in required'
                              )}
                            </Row>
                          ))}
                        </div>
                        <button className="btn" onClick={() => open('Local runner')}>
                          {Object.values(root.runners).some((r) => r.message === 'CLI not installed') ||
                          (w.isolated && !p.docker)
                            ? 'Install & sign in'
                            : 'CLI sign-ins'}
                        </button>
                      </div>
                    </>
                  )}
                  {step === 2 && (
                    <>
                      {!shared && root.actor.owner && !designing && (
                        <button type="button" className="btn" onClick={() => design(true)}>
                          Describe your workflow <ArrowRight />
                        </button>
                      )}
                      {designing && !draft && (
                        <Designer
                          provider={data.cli}
                          workspace={w.id}
                          onBusy={wait}
                          onCancel={() => design(false)}
                          onDraft={(plan) => {
                            update('template', 'minimal')
                            setDraft(plan)
                          }}
                        />
                      )}
                      {draft && (
                        <button
                          className="btn"
                          onClick={() => {
                            design(false)
                            setDraft(null)
                          }}
                        >
                          Discard draft and use a starter
                        </button>
                      )}
                      {!shared && !designing && (
                        <div className="setupChoices" role="group" aria-label="Pipeline templates">
                          {root.starters.map((t) => (
                            <button
                              className={'setupOption ' + (data.template === t.id ? 'chosen' : '')}
                              aria-pressed={data.template === t.id}
                              key={t.id}
                              onClick={() => {
                                play([523, 659])
                                update('template', t.id)
                              }}
                            >
                              <b>{t.name}</b>
                              <small>{templates[t.id][0]}</small>
                            </button>
                          ))}
                        </div>
                      )}
                      {(!designing || draft) && (
                        <PipelinePreview
                          pipeline={
                            draft
                              ? { name: 'Proposed blueprint' }
                              : shared || root.starters.find((t) => t.id === data.template)
                          }
                          agents={team}
                          spec={data.spec}
                          review={data.review}
                        />
                      )}
                    </>
                  )}
                  {step === 3 && team && (
                    <>
                      {draft && <DraftNotes draft={draft} update={setDraft} />}
                      <SetupTeam
                        agents={team}
                        update={updateTeam}
                        differentReviewer={data.reviewCli && data.reviewCli !== data.cli}
                      />
                      {!!p.docs.length && (
                        <Toggle {...toggle('instructions')}>
                          Use {p.docs.join(' and ')} as project guidelines
                        </Toggle>
                      )}
                    </>
                  )}
                  {step === 3 && !team && (
                    <>
                      {!shared && data.template === 'loop' && (
                        <Toggle {...toggle('tools')}>
                          Git MCP tools for checkout, diff and whitespace
                        </Toggle>
                      )}
                      {!shared && p.scripts?.includes('test') && nativeChecks && (
                        <p>
                          For trusted projects, enable native previews and tests in Settings → Previews
                          after setup.
                        </p>
                      )}
                      {!shared && p.scripts?.includes('test') && !nativeChecks && (
                        <>
                          <Toggle {...toggle('verification')}>
                            Require npm test in Docker before review
                          </Toggle>
                          {data.verification && (
                            <>
                              <Toggle {...toggle('browser')}>Verify in Chromium and record video</Toggle>
                              <p>
                                For web apps with a working preview. Reviewers send defects back for up
                                to two fixes before approval.
                              </p>
                            </>
                          )}
                        </>
                      )}
                      {!!p.docs.length && !shared && (
                        <Toggle {...toggle('instructions')}>
                          Reference {p.docs.join(' and ')} in shared instructions
                        </Toggle>
                      )}
                      <div className="setupList">
                        {shared && (
                          <>
                            <Row icon={Stack} label="Shared skills">
                              {shared.skills?.join(', ') || 'None configured'}
                            </Row>
                            <Row icon={Plugs} label="Shared MCP tools">
                              {shared.tools?.join(', ') || 'None configured'}
                            </Row>
                          </>
                        )}
                        <Row icon={Stack} label="Skill files">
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
                        <Row icon={Plugs} label="MCP files">
                          {p.mcp.join(', ') || 'None detected'}
                        </Row>
                      </div>
                      <p>
                        {!shared && data.template === 'minimal'
                          ? 'Assign skills to stages in Skills after setup. '
                          : 'Selected skills copy up to 6,000 characters into the builder’s instructions. '}
                        Review external servers in MCP servers before connecting them.
                      </p>
                    </>
                  )}
                  {step === 4 && (
                    <>
                      {team && (
                        <div className="setupList">
                          {team.map((agent, i) => (
                            <div key={i}>
                              <Row icon={TerminalWindow} label={agent.stage}>
                                {agent.name} · {agent.write ? 'Can edit' : 'Read only'}
                              </Row>
                              <Toggle
                                value={agent.gate}
                                set={(gate) =>
                                  updateTeam(team.map((a, j) => (i === j ? { ...a, gate } : a)))
                                }
                              >
                                Require my approval after {agent.stage}
                              </Toggle>
                            </div>
                          ))}
                        </div>
                      )}
                      {!shared && !custom && (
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
                          .tinydept/factory.yaml
                        </Row>
                        <Row label="Private" icon={FolderOpen}>
                          .tinydept/.local/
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
                    <button
                      className="btn"
                      disabled={busy || starting || generating}
                      onClick={() => goto(step - 1)}
                    >
                      <ArrowLeft /> Back
                    </button>
                  ) : null}
                  <div
                    className="terminalProgress"
                    role="img"
                    aria-label={'Step ' + (step + 1) + ' of ' + steps.length}
                  >
                    <span>{starting ? 'Starting…' : 'Step 0' + (step + 1) + ' / 05'}</span>
                    <div aria-hidden="true">
                      {steps.map(([name], i) => (
                        <i key={name} className={i <= step ? 'filled' : ''} />
                      ))}
                    </div>
                  </div>
                  <button className="btn primary" disabled={disabled} onClick={advance}>
                    {starting
                      ? 'Starting…'
                      : step === 4
                        ? draft
                          ? 'Approve and start factory'
                          : custom
                            ? 'Start in Blueprint'
                            : 'Start factory'
                        : step === 2 && team
                          ? draft
                            ? 'Review draft'
                            : 'Build team'
                          : 'Continue'}{' '}
                    {step === 4 ? <Power /> : <ArrowRight />}
                  </button>
                </footer>
              </section>
            </div>
          </div>
        </div>
        <div className="monitorPanel">
          <div className="caseLogo">
            <img src="/mark.svg" alt="" />
            Tiny Dept.
          </div>
          <div className="vents" aria-hidden="true" />
          <div className="monitorControls">
            <button
              onClick={toggleSound}
              aria-pressed={sound}
              aria-label="Sound"
              title={sound ? 'Mute sound' : 'Enable sound'}
            >
              {sound ? <SpeakerHigh /> : <SpeakerSlash />}
              <span>Sound</span>
            </button>
            <button
              onClick={toggleMotion}
              aria-pressed={motion}
              aria-label="Motion"
              title={motion ? 'Pause motion' : 'Enable motion'}
            >
              {motion ? <Pause /> : <Play />}
              <span>Motion</span>
            </button>
          </div>
          <div className="powerLamp" aria-hidden="true" />
        </div>
      </div>
    </main>
  )
}
