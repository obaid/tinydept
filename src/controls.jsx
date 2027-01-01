import { TestSuites, StageSuites } from './TestSuites'
import { suiteBindings } from './suites'
import { ReviewOwner } from './Ownership'
import { ProjectRules } from './ProjectRules'
import { BrowserReview } from './Watch'
import { Knowledge, RunKnowledge } from './Knowledge'
import { VerificationReport, Findings, ChangeReview } from './Review'
import Usage from './Usage'
import {
  Integrations,
  Connection,
  Actions,
  ConnectedRule,
  AutomationLog,
  TestTrigger,
  Interval,
  Brand,
} from './Integrations'
import { GitHubLabels, LabelSummary } from './GitHubLabels'
import { TaskInput, RunReferences, withReferences } from './References'
import { Preview, CheckFields, defaultCheck } from './Preview'
import { Discussion, Exchange, feedbackLabel } from './Discussion'
import AgentAvatar, { suggestName } from './AgentAvatar'
import Markdown from './Markdown'
import { BlockerPicker, Dependencies } from './Blockers'
import { Questions } from './Inbox'
import { Shipping, DraftEditor } from './Shipping'
import {
  verificationHold,
  reviewProblem,
  failedTarget,
  needsVideo,
  beforeShip,
  replayable,
  issueDependencies,
  deliveryStatus,
} from './delivery.js'
import { Designer, DraftReview } from './Designer'
import { StartingLoop, Loops, Outcome } from './Loops'
import { Signins } from './Signins'
import ModelPicker from './ModelPicker'
import {
  group,
  clarifies,
  together,
  verificationSteps,
  verificationEnvironments,
  environmentFor,
  machineAccess,
} from './groups'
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
  GithubLogo,
  ArrowsClockwise,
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
import { rememberBuilder } from './BuildGuide'
import BlueprintLibrary from './BlueprintLibrary'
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

function ProviderFields({ cli = 'codex', model, set, subject }) {
  const { f } = useApp()
  return (
    <div className="columns modelFields">
      <CliSelect
        label={subject ? subject + ' CLI' : 'Coding CLI'}
        value={cli}
        set={(next) => set(next, '')}
      />
      <ModelPicker
        key={f.id + ':' + cli}
        factory={f.id}
        cli={cli}
        label={subject ? subject + ' model' : 'Model'}
        value={model}
        onChange={(next) => set(cli, next)}
      />
    </div>
  )
}

function EnvironmentPicker({ value, set, stage = false }) {
  const { root, f } = useApp()
  const [probe, setProbe] = useState()
  const inherited = environmentFor(f.config)
  const current = value || (stage ? inherited : 'runner')
  const cloud = current === 'mola-cloud'
  const owner = root.actor.owner && !root.actor.control
  async function check() {
    setProbe({ current, pending: true })
    try {
      await api(f.id + '/environments/' + current)
      setProbe({ current, message: 'Connected · No computer created' })
    } catch (error) {
      setProbe({ current, message: error.message })
    }
  }
  return (
    <div className="environmentPicker">
      <label>
        Verification environment
        <Select
          label="Verification environment"
          value={value || (stage ? '' : 'runner')}
          disabled={!owner}
          onChange={(v) => {
            setProbe(null)
            set(v || undefined)
          }}
        >
          {stage && <option value="">Factory default · {verificationEnvironments[inherited]}</option>}
          {Object.entries(verificationEnvironments).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </Select>
      </label>
      <p>
        {stage
          ? 'Runs this stage’s suites and browser checks. The first reviewer also runs the required test.'
          : 'Default for suites, required tests and browser checks. Override it per stage in Blueprint.'}
      </p>
      {current === 'runner' ? (
        <p>Uses this runner’s Docker or native preview settings.</p>
      ) : (
        <>
          <p>
            {cloud
              ? 'Sends the staged Git snapshot and check to Mola Cloud. Computers use your account quota and may incur charges.'
              : 'Starts a local virtual machine on the runner. Run npx mola-core start on that machine first.'}{' '}
            Each check gets a fresh computer with network access. Live previews stay on the runner.
          </p>
          {owner && (
            <div className="environmentProbe">
              <button type="button" className="btn" disabled={!!probe?.pending} onClick={check}>
                {probe?.pending ? 'Checking…' : 'Check connection'}
              </button>
              <span role="status">{probe?.current === current && probe.message}</span>
              <a
                className="link"
                href="/docs/verification#run-checks-on-mola"
                target="_blank"
                rel="noreferrer"
              >
                Setup guide <ArrowUpRight />
              </a>
            </div>
          )}
          {!f.verificationAccess?.includes(current) && <p>Owner confirmation required when saving.</p>}
        </>
      )}
    </div>
  )
}
function useConfig(live = false) {
  const { f, perform, close } = useApp()
  const [version, setVersion] = useState(f.version || 0)
  return (
    config,
    name = f.name,
    after = close,
    deliveryMode,
    projectAccess,
    nativePreview,
    authorizeSuites,
  ) => {
    const authorizeMachines = machineAccess(config).filter((id) => !f.verificationAccess?.includes(id))
    if (
      authorizeMachines.length &&
      !confirm(
        'Allow this factory to use ' +
          authorizeMachines.map((id) => verificationEnvironments[id]).join(' and ') +
          ' for verification? Each check copies the staged Git snapshot and runs commands on a fresh, networked computer.' +
          (authorizeMachines.includes('mola-cloud')
            ? ' This sends code to Mola Cloud, uses account quota and may incur charges. Check tracked files for secrets first.'
            : ''),
      )
    )
      return
    return perform(
      () =>
        api(
          f.id + '/config',
          {
            config,
            name,
            deliveryMode,
            projectAccess,
            nativePreview,
            authorizeMachines,
            authorizeSuites,
            version: live ? f.version || 0 : version,
          },
          'PUT',
        ),
      () => {
        setVersion(version + 1)
        after?.()
      },
      'Factory settings saved',
    )
  }
}
function Settings() {
  const { f, open, root } = useApp()
  const [authorized, authorize] = useState(false)
  const [nativeChange, setNative] = useState()
  const native = nativeChange ?? root.nativePreview
  const editNative = (patch) =>
    setNative({
      enabled: native.enabled,
      install: native.install,
      variables: native.variables,
      ...patch,
    })
  const [access, setAccess] = useState(f.projectAccess || 'suggest')
  const [delivery, setDelivery] = useState(f.deliveryMode)
  const [name, N] = useState(f.name),
    [c, S] = useState(f.config)
  const save = useConfig()
  const testsOn = environmentFor(c, c.agents[verificationSteps({ config: c })?.review[0]])
  const sections = [
    ['general', 'General'],
    ...(root.project && root.actor.owner
      ? [
          ['integrations', 'Integrations'],
          ['mcp', 'Project MCP'],
        ]
      : []),
    ['runs', 'Run settings'],
    ['suites', 'Test suites'],
    ['rules', 'Project rules'],
    ['previews', 'Previews'],
    ['provider', 'Default CLI'],
    ['instructions', 'Instructions'],
    ['costs', 'Cost estimates'],
  ]
  return (
    <Form
      submit={() =>
        root.actor.role === 'admin' &&
        save(
          c,
          name,
          undefined,
          delivery,
          root.project && root.actor.owner ? access : undefined,
          nativeChange,
          authorized,
        )
      }
    >
      <nav className="settingsNav" aria-label="Settings sections">
        {sections.map(([id, title]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              const panel = document.getElementById('settings-' + id)
              panel?.scrollIntoView({ block: 'start' })
              panel?.focus({ preventScroll: true })
            }}
          >
            {title}
          </button>
        ))}
      </nav>
      <section className="panel pad" id="settings-general" tabIndex={-1}>
        <div className="between">
          <h2>Factory settings</h2>
          {(!root.project || !root.actor.local) && (
            <button type="button" className="btn" onClick={() => open('Workspaces')}>
              {root.nativeServer ? 'Owner access' : root.project ? 'Team access' : 'Workspaces'}{' '}
              <ArrowUpRight />
            </button>
          )}
        </div>
        {root.selfHosted && (
          <p className="serverInfo">
            <b>Self-hosted</b> · Sign-in required ·{' '}
            {root.nativeServer ? 'Native agents · Owner only' : 'Docker workers'}
            <a href="/docs/self-hosting" target="_blank" rel="noreferrer" className="link">
              Server guide ↗
            </a>
          </p>
        )}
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
              Project definition<code>.tinydept/factory.yaml</code>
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
      {root.project && root.actor.owner && <Integrations />}
      <ReviewOwner key={f.id + '-owner'} />
      <ProjectRules key={f.id} />
      <section className="panel pad" id="settings-runs" tabIndex={-1}>
        <h2>Run settings</h2>
        <EnvironmentPicker
          value={c.verificationEnvironment}
          set={(verificationEnvironment) => S({ ...c, verificationEnvironment })}
        />
        <Toggle
          value={!!c.verification}
          set={(v) =>
            S({ ...c, verification: v ? { command: 'npm test', cycles: 2, browser: false } : undefined })
          }
        >
          Require verified changes
        </Toggle>
        <p>
          Turn acceptance criteria into a test plan. Run tests before review. Failed tests and blocking
          findings prevent approval.
        </p>
        {c.verification && (
          <>
            <label>
              Required test command
              <input
                required
                maxLength={512}
                value={c.verification.command}
                onChange={(e) =>
                  S({ ...c, verification: { ...c.verification, command: e.target.value } })
                }
              />
            </label>
            <p>
              {testsOn !== 'runner'
                ? 'Runs on ' +
                  verificationEnvironments[testsOn] +
                  ' in a clean snapshot. Include dependency setup in the command if needed.'
                : native?.enabled
                  ? 'Uses the native preview dependencies.'
                  : root.nativeServer
                    ? 'Enable native execution under Previews first.'
                    : 'Use a local image with your test dependencies installed.'}
            </p>
            <label>
              Automatic revisions
              <Select
                label="Automatic revisions"
                value={c.verification.cycles}
                onChange={(value) =>
                  S({ ...c, verification: { ...c.verification, cycles: Number(value) } })
                }
              >
                {[0, 1, 2, 3].map((n) => (
                  <option key={n} value={n}>
                    {n ? n + ' before human review' : 'Always ask me'}
                  </option>
                ))}
              </Select>
            </label>
            <p>
              The reviewer sends blockers to the editing stage and checks the revised patch. Your
              approval gates still apply.
            </p>
            <Toggle
              value={c.verification.browser}
              set={(browser) =>
                S({ ...c, verification: { ...c.verification, browser, responsive: browser } })
              }
            >
              Generate browser steps and record video
            </Toggle>
            <p>
              For web apps with a working preview. A check you set on the lead reviewer takes priority.
            </p>
            {(c.verification.browser || c.agents.some((a) => a.visual)) && (
              <>
                <Toggle
                  value={!!c.verification.responsive}
                  set={(responsive) => S({ ...c, verification: { ...c.verification, responsive } })}
                >
                  Check layout at CSS breakpoints and standard widths
                </Toggle>
                <p>
                  Checks the lead reviewer’s browser session from 390 to 1440 px for overflow and clipped
                  dropdown labels.
                </p>
              </>
            )}
          </>
        )}
        <Toggle value={!!c.requireVideo} set={(v) => S({ ...c, requireVideo: v })}>
          Require a passing video check before draft PR delivery
        </Toggle>
        <p>
          Applies to new runs. Record browser steps on the current patch at the pre-Ship gate or before
          manual publication.
        </p>
        {root.project && (
          <>
            <label>
              Stalled agent recovery
              <Select
                label="Stalled agent recovery"
                value={c.stallMinutes ?? 5}
                onChange={(value) => S({ ...c, stallMinutes: Number(value) })}
              >
                {[0, ...Array.from({ length: 25 }, (_, i) => i + 1)].map((n) => (
                  <option key={n} value={n}>
                    {n ? 'After ' + n + (n === 1 ? ' minute' : ' minutes') + ' without progress' : 'Off'}
                  </option>
                ))}
              </Select>
            </label>
            <p>
              For new project runs, retry a silent stage once in a clean worktree. External tools,
              publishing and approval gates require human review.
            </p>
          </>
        )}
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
      <TestSuites
        config={c}
        set={S}
        owner={root.actor.owner}
        confirm={f.suiteConfirmationNeeded}
        authorize={authorize}
        confirmed={authorized}
      />
      {root.project && root.actor.owner && (
        <section className="panel pad" id="settings-mcp" tabIndex={-1}>
          <h2>Project MCP server</h2>
          <label>
            Agent access
            <Select label="Agent access" value={access} onChange={setAccess}>
              <option value="off">Off</option>
              <option value="observe">Observe · Read runs and stage activity</option>
              <option value="suggest">Suggest · Require Inbox approval</option>
              <option value="autonomous">Autonomous · Allow automatic follow-ups</option>
            </Select>
          </label>
          {access === 'autonomous' && (
            <p className="warning">
              New manually started runs can queue a follow-up without asking. This can use your
              subscription. Review-only runs and external clients still need approval.
            </p>
          )}
          {access !== 'off' && (
            <p>
              Agents can read this project’s blueprint, run titles and recent stage events. To connect an
              external MCP client, configure it to run{' '}
              <code>npx --yes tinydept@2.4.2 mcp{root.list.length > 1 ? ' --factory ' + f.id : ''}</code>{' '}
              in this project while the dashboard is running.{' '}
              <a
                className="link"
                href="/docs/setup#connect-claude-code-or-codex-to-this-factory"
                target="_blank"
                rel="noreferrer"
              >
                Claude Code and Codex setup <ArrowUpRight />
              </a>
            </p>
          )}
          {['suggest', 'autonomous'].includes(access) && (
            <p>
              One follow-up per run, up to five per project in 24 hours. Follow-ups cannot create more
              runs. This setting stays on this machine.
            </p>
          )}
        </section>
      )}
      <section className="panel pad" id="settings-previews" tabIndex={-1}>
        <h2>Run previews</h2>
        {native && (
          <>
            <Toggle
              value={native.enabled}
              disabled={!native.enabled && !!root.nativePreview.problem}
              set={(enabled) => editNative({ enabled })}
            >
              Enable native previews and tests
            </Toggle>
            <p>
              Only enable this for trusted projects. Runs project code on this Linux machine with
              Bubblewrap. Applies to existing runs when you retry a check. Shared blueprints cannot
              enable it.
            </p>
            {root.nativePreview.problem && <p role="alert">{root.nativePreview.problem}</p>}
            {native.enabled && (
              <>
                <Toggle value={native.install} set={(install) => editNative({ install })}>
                  Install dependencies automatically
                </Toggle>
                <p>
                  Installers can reach the network. The app and tests run offline in fresh copies. Make
                  the project's package manager available on the server.
                </p>
                <label>
                  Preview variables
                  <textarea
                    rows={3}
                    value={native.variables}
                    maxLength={8192}
                    placeholder="APP_ENV=testing"
                    onChange={(e) => editNative({ variables: e.target.value })}
                  />
                </label>
                <p>
                  One NAME=value per line. Stored on this machine. Use test values only. The project,
                  test logs and recordings may reveal them.
                </p>
              </>
            )}
          </>
        )}
        <p>
          {native?.enabled
            ? 'Leave the command blank to detect Next.js, Vite, Laravel or the project start script.'
            : root.nativeServer
              ? 'Enable previews above before starting a check.'
              : 'Docker runs offline. Include dependencies in the preview image.'}{' '}
          New runs use this command and port. The app must listen on PORT.
          {machineAccess(c).length > 0 &&
            ' Mola checks also use this command (default npm start) and port, without runner variables or installed dependencies.'}
        </p>
        <label>
          Start command
          <input
            required={!native?.enabled}
            placeholder="Automatic"
            maxLength={512}
            value={c.preview?.command ?? (native?.enabled ? '' : 'npm start')}
            onChange={(e) =>
              S({ ...c, preview: { port: 3000, ...c.preview, command: e.target.value || undefined } })
            }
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
              S({
                ...c,
                preview: {
                  command: native?.enabled ? undefined : 'npm start',
                  ...c.preview,
                  port: Number(e.target.value),
                },
              })
            }
          />
        </label>
      </section>
      <section className="panel pad" id="settings-provider" tabIndex={-1}>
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
      <section className="panel pad" id="settings-instructions" tabIndex={-1}>
        <h2>Shared instructions</h2>
        <p>Applied to every agent in new runs. Keep credentials out of instructions.</p>
        <textarea
          value={c.context}
          onChange={(e) => S({ ...c, context: e.target.value })}
          maxLength={10000}
          placeholder="Project conventions, testing commands and release criteria…"
        />
      </section>
      <section className="panel pad" id="settings-costs" tabIndex={-1}>
        <h2>Cost estimates</h2>
        <p>
          Claude Code supplies its own USD estimate. For Codex and calls without an estimate, set rates
          per million tokens for new runs. Leave all rates at zero to show tokens only.
        </p>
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
        <label>
          Cached input rate (optional)
          <input
            type="number"
            min="0"
            max="10000"
            step="any"
            placeholder="Use input rate"
            value={c.cachedInputPrice ?? ''}
            onChange={(e) =>
              S({ ...c, cachedInputPrice: e.target.value === '' ? undefined : +e.target.value })
            }
          />
        </label>
        <p>
          Cache writes use the input rate. These estimates don’t measure your remaining subscription
          quota.
        </p>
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
          Tiny Dept. YAML · Changes apply to future runs. Set parallel to true to join the previous stage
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
          download="tinydept.yaml"
        >
          <DownloadSimple />
          Download YAML
        </a>
        {root.actor.role === 'admin' && <Submit />}
      </Form>
    </Modal>
  )
}
function AgentProfile({ agent }) {
  const { f, fullRun, go } = useApp()
  const assigned = (items) => (items || []).filter((item) => item.stages.includes(agent.stage))
  const repositories = f.knowledge?.managed
    ? f.knowledge.grants
        .filter((g) => g.stage === agent.stage)
        .map((g) => g.repo + ' (' + g.access + ')')
    : ['primary (' + (agent.write ? 'write' : 'read') + ')']
  const notes = assigned(f.knowledge?.notes).map((n) => n.title)
  const skills = assigned(f.config.skills).map((x) => x.name)
  const tools = [
    ...assigned(f.config.tools).map((x) => 'git_' + x.name),
    ...assigned(f.config.mcp).map((x) => x.tool),
  ]
  const reports = f.runs
    .flatMap((run) =>
      (run.reports || [])
        .filter((h) => h.name === agent.name && h.stage === agent.stage)
        .map((h) => ({ ...h, run })),
    )
    .sort((a, b) => b.at - a.at)
  const avg =
    reports.length && duration({ elapsed: reports.reduce((n, h) => n + h.duration, 0) / reports.length })
  return (
    <details className="agentProfile">
      <summary>
        Profile · {reports.length} {reports.length === 1 ? 'report' : 'reports'}
        {reports.length > 0 && ' · ' + avg + ' average'}
      </summary>
      <div>
        <b>
          {agent.stage} · {cliName(agent.cli)} · {agent.model || 'Default model'} ·{' '}
          {agent.write ? 'Can edit' : 'Read only'}
        </b>
        <Markdown>{agent.instructions}</Markdown>
        <p>Repository access · {repositories.join(', ') || 'No access'}</p>
        <p>Knowledge · {notes.join(', ') || 'None assigned'}</p>
        <button className="link" onClick={() => go('Knowledge')}>
          Repositories &amp; knowledge <ArrowRight />
        </button>
        <p>Skills · {skills.join(', ') || 'None assigned'}</p>
        <p>Tools · {tools.join(', ') || 'None assigned'}</p>
        <button className="link" onClick={() => go('Skills')}>
          Skills & MCP <ArrowRight />
        </button>
        <b>Recent stage reports</b>
        {!reports.length && <p>No finished reports for this agent and stage yet.</p>}
        {reports.slice(0, 4).map(({ run, at, duration: elapsed }, i) => (
          <button key={i} className="profileRun" onClick={() => fullRun(run.id)}>
            <span className="clip">
              #{run.number} · {run.title}
            </span>
            <small>
              {duration({ elapsed })} · {ago(at)}
            </small>
          </button>
        ))}
      </div>
    </details>
  )
}
function SuiteCount({ config, step }) {
  const count = suiteBindings({ config }, step).length
  return count > 0 ? (
    <span className="agentRole">
      {' '}
      · {count} test {count === 1 ? 'suite' : 'suites'}
    </span>
  ) : null
}
function Agents({ blueprint }) {
  const { f, open, busy, root, building, go } = useApp()
  const save = useConfig(true)
  const admin = root.actor.role === 'admin' && (!f.knowledge || root.actor.owner)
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
          <div className="actions loopButtons wrap">
            <button className="btn" onClick={() => go('Knowledge')}>
              Repository access
            </button>
            {admin && (
              <button className="btn" onClick={() => open('Blueprint library')}>
                Blueprint library
              </button>
            )}
            {blueprint && admin && (
              <button className="btn" onClick={() => open('Workspace loops')}>
                Workspace loops
              </button>
            )}
            <button className="btn" onClick={() => open('Factory definition')}>
              <Code />
              Definition
            </button>
            {admin && !(building && blueprint) && (
              <button
                disabled={agents.length >= 24}
                className="btn primary"
                onClick={() => open('Agent', agents.length)}
              >
                <Plus />
                Add agent
              </button>
            )}
          </div>
        </div>
        {agents.map((a, i) => (
          <div key={a.stage} className={blueprint ? 'blueprintStage' : 'agentStage'}>
            <div className="stageRow">
              <button className="row" onClick={() => open('Agent', i)}>
                <span className="mini">
                  {blueprint ? <Machine i={i % 5} /> : <AgentAvatar name={a.name} size={40} />}
                </span>
                <div className="grow">
                  <b>
                    {blueprint ? a.stage : a.name}
                    {!blueprint && <span className="agentRole"> · {a.stage}</span>}
                    {(a.verificationEnvironment ||
                      (f.config.verificationEnvironment &&
                        (a.visual ||
                          (f.config.verification &&
                            verificationSteps({ config: f.config })?.review[0] === i)))) && (
                      <span className="agentRole">
                        {' '}
                        · {verificationEnvironments[environmentFor(f.config, a)]}
                      </span>
                    )}
                    <SuiteCount config={f.config} step={i} />
                    {a.visual && (
                      <span className="agentRole">
                        {' '}
                        · Visual check{a.visual.video ? ' + video' : ''}
                      </span>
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
            {!blueprint && <AgentProfile agent={a} />}
          </div>
        ))}
      </section>
      {blueprint && building && (
        <p>
          Select a stage to edit its instructions, permissions and approval settings. Attach reusable
          instructions and MCP tools from Skills.
        </p>
      )}
      {blueprint && !building && agents.length > 1 && (
        <p>
          Select a stage to run it alongside the previous one. Up to four stages can share a starting
          point. The next group waits for all results and any required approval. Reordering swaps the
          agents in their execution slots.
        </p>
      )}
    </>
  )
}
function EditAgent({ i, preset }) {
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
      ...preset,
    },
  )
  const save = useConfig()
  const admin = root.actor.role === 'admin' && (!f.knowledge || root.actor.owner)
  const stages = agents.slice()
  stages[i] = a
  const reviewSteps = f.config.verification
    ? verificationSteps({ config: { ...f.config, agents: stages } })?.review
    : null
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
            ' and detach its skills, tools, repository access and knowledge? Existing runs keep their configuration.',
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
    <Modal title={old ? old.stage + ' stage' : 'Add agent'}>
      <Form submit={() => admin && commit()}>
        {!old && !preset && (
          <p>
            Each agent owns one stage. Name its job and describe what it should do. It runs after the
            previous stage unless you enable parallel execution.
          </p>
        )}
        {preset && (
          <p>
            Review this suggested stage before creating it.{' '}
            {a.write ? 'This agent can edit files in the run worktree.' : 'This agent is read-only.'}{' '}
            {a.gate && 'The run will pause for your approval. '}
            You can change these permissions below.
          </p>
        )}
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
          <ProviderFields cli={a.cli} model={a.model} set={(cli, model) => S({ ...a, cli, model })} />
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
          {f.knowledge?.managed && (
            <p>
              Choose writable repositories in Knowledge. Renaming a stage requires reassigning its access
              and sources.
            </p>
          )}
          <EnvironmentPicker
            stage
            value={a.verificationEnvironment}
            set={(verificationEnvironment) => S({ ...a, verificationEnvironment })}
          />
          <StageSuites
            config={{ ...f.config, agents: stages }}
            step={i}
            owner={root.actor.owner}
            set={(suitePolicy) => S({ ...a, suitePolicy })}
          />
          <Toggle value={!!a.visual} set={(v) => S({ ...a, visual: v ? defaultCheck : undefined })}>
            Run a visual check
          </Toggle>
          {a.visual && (
            <>
              <p>
                {a.write
                  ? 'Capture this stage’s edits after the agent finishes.'
                  : 'Start the app before this stage and give the agent a screenshot tool.'}{' '}
                {reviewSteps?.includes(i)
                  ? 'Blocking findings go back to the editing stage within the automatic revision limit. Required approvals still apply.'
                  : 'A failed check stops the group.'}
              </p>
              <CheckFields
                value={a.visual}
                requireLayout={reviewSteps?.[0] === i && !!f.config.verification?.responsive}
                set={(visual) => S({ ...a, visual })}
              />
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
        {admin && <Submit>{old ? 'Save changes' : 'Create agent'}</Submit>}
      </Form>
    </Modal>
  )
}
function Automation({ value }) {
  const { f, root, perform, close, open, notify } = useApp()
  const local = root.project && root.actor.owner
  const [a, S] = useState(value || { kind: 'Webhook', name: '', hours: 24, prompt: '', enabled: true })
  const path = f.id + '/automations'
  const poll = a.kind === 'GitHub' && !!a.pollMinutes
  const trigger = poll ? 'poll' : a.connected ? 'local' + a.kind : a.kind
  function changeTrigger(kind) {
    const usePoll = kind === 'poll'
    const connected = kind.startsWith('local')
    S({
      prompt: a.prompt,
      hours: a.hours,
      enabled: a.enabled,
      id: a.id,
      connected: connected || undefined,
      kind: usePoll ? 'GitHub' : connected ? kind.slice(5) : kind,
      pollMinutes: usePoll ? 1 : connected && kind !== 'localSlack' ? 5 : undefined,
      githubLabels: usePoll || kind === 'GitHub' ? a.githubLabels : undefined,
      name: usePoll && !a.name ? 'New GitHub issues' : a.name,
      scope: usePoll ? f.github : undefined,
      secretRef: undefined,
    })
  }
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
            (r) =>
              r.kind !== 'Schedule' && !r.connected && !r.pollMinutes && !value
                ? open('Edit automation', r)
                : close(),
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
          <Select label="Trigger" value={trigger} onChange={changeTrigger}>
            <option>Webhook</option>
            <option>Schedule</option>
            {(local || poll) && <option value="poll">GitHub issues · Local polling</option>}
            {local && (
              <>
                <option value="localLinear">Linear · Issue status</option>
                <option value="localJira">Jira · Work item status</option>
                <option value="localSlack">Slack · App mention</option>
              </>
            )}
            <option value="GitHub">GitHub · Signed webhook</option>
            <option value="Linear">Linear · Signed webhook</option>
            <option value="Slack">Slack · Signed webhook</option>
          </Select>
        </label>
        {a.connected ? (
          <ConnectedRule a={a} set={S} />
        ) : poll ? (
          <>
            <div className="pollRepo">
              <div className="flex">
                <GithubLogo size={19} />
                <b>{f.github || 'No GitHub repository detected'}</b>
              </div>
              {f.github ? (
                <p>
                  Uses{' '}
                  {f.integrations?.GitHub?.app
                    ? 'your GitHub App'
                    : f.integrations?.GitHub?.key
                      ? 'your saved GitHub token'
                      : 'your local GitHub CLI sign-in'}
                  . Matching issues go to Inbox for approval. Pull requests are skipped.
                </p>
              ) : (
                <p>Set a GitHub origin remote and restart the factory to enable polling.</p>
              )}
              {f.github && a.scope !== f.github && (
                <button className="btn" type="button" onClick={() => S({ ...a, scope: f.github })}>
                  Use current repository
                </button>
              )}
            </div>
            <Interval a={a} set={S} />
            <p>
              Checks run while the factory is open. Pausing skips issues and labels added during the
              pause.
            </p>
          </>
        ) : provider ? (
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
              Set this variable on the runner before starting Tiny Dept. Enter its name here, never the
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
        {a.kind === 'GitHub' && (
          <GitHubLabels
            projectId={local && f.github && a.scope === f.github ? f.id : undefined}
            labels={a.githubLabels}
            set={(githubLabels) => S({ ...a, githubLabels })}
          />
        )}
        {local && poll && <Actions a={a} set={S} />}
        <label>
          {a.kind === 'Schedule'
            ? 'Task'
            : poll
              ? 'Additional instructions for each issue (optional)'
              : 'Instructions before incoming prompt'}
          <textarea
            required={a.kind === 'Schedule'}
            value={a.prompt}
            onChange={(e) => S({ ...a, prompt: e.target.value })}
          />
        </label>
        {local && !a.connected && !poll && <TestTrigger a={a} />}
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
        <Submit
          disabled={
            (a.enabled &&
              a.connected &&
              (!f.integrations?.[a.kind]?.id || !a.scope || (a.kind !== 'Slack' && !a.condition))) ||
            a.githubLabels?.length === 0 ||
            (poll && (!local || !f.github || f.github !== a.scope))
          }
        />
      </Form>
    </Modal>
  )
}
function Automations() {
  const { f, root, open, busy, perform, notify } = useApp()
  const [checking, setChecking] = useState(null)
  async function check(a) {
    setChecking(a.id)
    await perform(
      () => api(f.id + '/automations/' + a.id + '/check', {}),
      ({ received, error, stopped }) => {
        if (error) notify(error, true)
        else if (stopped) notify('Settings changed. Check again.')
        else
          notify(
            received
              ? received + (received === 1 ? ' issue sent' : ' issues sent') + ' to Inbox'
              : 'Checked ' + a.kind + ' · No new issues',
          )
      },
    )
    setChecking(null)
  }
  return (
    <>
      <section className="panel">
        <div className="between">
          <h2>Run triggers</h2>
          <a className="link" href="/docs/automations" target="_blank" rel="noopener">
            Setup guide <ArrowUpRight size={15} />
          </a>
        </div>
        {f.automations.map((a) =>
          a.pollMinutes || a.connected ? (
            <div key={a.id} className="pollRow">
              <button className="row" onClick={() => open('Edit automation', a)}>
                <Brand name={a.kind} />
                <div className="grow">
                  <b>{a.name}</b>
                  <p>
                    {a.connected
                      ? a.kind +
                        ' · ' +
                        (a.scopeName || a.scope) +
                        (a.condition ? ' · ' + (a.conditionName || a.condition) : '')
                      : a.scope}{' '}
                    ·{' '}
                    {a.kind === 'Slack'
                      ? 'Socket Mode'
                      : a.pollMinutes === 1
                        ? 'Every minute'
                        : a.pollMinutes === 60
                          ? 'Hourly'
                          : 'Every ' + a.pollMinutes + ' minutes'}
                  </p>
                  {a.kind === 'GitHub' && <LabelSummary automation={a} />}
                  {a.kind === 'Linear' && a.connected && (
                    <p>
                      {a.linearLabels?.length
                        ? 'Matches any of ' +
                          a.linearLabels.length +
                          ' selected label' +
                          (a.linearLabels.length === 1 ? '' : 's')
                        : 'All labels'}
                    </p>
                  )}
                  {a.updates && (
                    <p>
                      {a.conversation
                        ? a.kind +
                          ' conversations · ' +
                          (a.teamCommands
                            ? 'Repository writers'
                            : a.linearReviewers?.length
                              ? 'Operator + ' + a.linearReviewers.length + ' selected'
                              : 'Operator only')
                        : 'Outbound updates enabled'}
                    </p>
                  )}
                  {a.enabled && a.conversation && a.commentsChecked && (
                    <p title={new Date(a.commentsChecked).toLocaleString()}>
                      Comments checked {ago(a.commentsChecked)}
                    </p>
                  )}
                  {a.conversationError && <p className="pollError">{a.conversationError}</p>}
                  {a.enabled && (
                    <p title={a.checked ? new Date(a.checked).toLocaleString() : undefined}>
                      {a.checked
                        ? 'Last checked ' + ago(a.checked)
                        : a.pollError
                          ? 'No successful checks'
                          : 'Waiting for first check'}
                    </p>
                  )}
                  {a.enabled && a.pollError && <p className="pollError">{a.pollError}</p>}
                </div>
                <small>
                  {!a.enabled
                    ? 'Paused'
                    : a.pollError || a.conversationError
                      ? 'Retrying'
                      : a.checked
                        ? 'Connected'
                        : 'Enabled'}
                </small>
                <CaretRight />
              </button>
              {a.enabled && a.pollMinutes && root.actor.owner && (
                <button type="button" className="btn" disabled={busy} onClick={() => check(a)}>
                  <ArrowsClockwise />
                  {checking === a.id ? 'Checking…' : 'Check now'}
                </button>
              )}
            </div>
          ) : (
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
                {a.kind === 'GitHub' && <LabelSummary automation={a} />}
              </div>
              <small>{a.enabled ? 'Enabled' : 'Paused'}</small>
              <CaretRight />
            </button>
          ),
        )}
        {!f.automations.length && (
          <Empty>
            <Lightning size={32} />
            Add GitHub issues, a schedule or a webhook.
            <button className="btn" onClick={() => open('New automation')}>
              <Plus />
              Add a trigger
            </button>
          </Empty>
        )}
      </section>
      <AutomationLog />
    </>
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
        <ProviderFields
          subject="Judge"
          cli={s.cli}
          model={s.model}
          set={(cli, model) => S({ ...s, cli, model })}
        />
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
        <Toggle value={s.enabled} set={(enabled) => S({ ...s, enabled })}>
          Score after the final stage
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
        {!f.config.scorers.length && (
          <Empty>
            Add a rubric to grade future runs after the final stage. Scores are advisory and won’t block
            shipping.
          </Empty>
        )}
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
  const candidates = f.knowledge?.managed ? [] : f.runs.filter(replayable)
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
          <ProviderFields
            cli={cli}
            model={model}
            subject="Primary agent"
            set={(v, next) => {
              C(v)
              M(next)
            }}
          />
          <p>
            Replay this task with the current blueprint and scorers in a separate checkout at the
            original revision. Benchmark runs skip approvals and cannot publish. Model usage may incur
            costs.
          </p>
          <Submit>Run benchmark</Submit>
        </Form>
      ) : (
        <Empty>Complete a pipeline run first. Improvement reviews can’t be replayed.</Empty>
      )}
    </Modal>
  )
}
function Benchmarks() {
  const { f, open } = useApp()
  const rows = f.runs.filter((r) => r.benchmark)
  const ready = !f.knowledge?.managed && f.runs.some(replayable)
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
          {ready ? (
            <button className="btn" onClick={() => open('New benchmark')}>
              <Play />
              Choose a task
            </button>
          ) : (
            <p>
              {f.knowledge?.managed
                ? 'Benchmarks need a single repo with default permissions.'
                : 'Complete an original pipeline run first. Improvement reviews can’t be replayed.'}
            </p>
          )}
        </Empty>
      )}
    </section>
  )
}
export function Page() {
  const { page, f } = useApp()
  const save = useConfig()
  return {
    Skills: <Team save={save} />,
    Activity: <Activity />,
    Blueprint: <Agents blueprint />,
    Agents: <Agents />,
    Knowledge: <Knowledge key={[f.id, f.knowledge?.version, f.version].join('-')} />,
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
  const [designing, design] = useState(false)
  const [generating, wait] = useState(false)
  const [draft, setDraft] = useState(null)
  const saved = w.loops.some((t) => t.id === template)
  const [name, N] = useState(''),
    [repo, R] = useState(root.project?.root || ''),
    [cli, C] = useState(
      root.runners.codex.ready ? 'codex' : root.runners.claude.ready ? 'claude' : 'codex',
    )
  return (
    <Modal title="New factory" wide={!!draft}>
      <Form
        submit={() =>
          !generating &&
          (!designing || draft) &&
          perform(
            () =>
              api('factories', {
                name,
                repo,
                project: !!root.project,
                cli: !designing && saved ? undefined : cli,
                workspace,
                template: draft ? 'minimal' : template,
                ...(draft ? { agents: draft.agents, context: draft.context, approved: true } : {}),
              }),
            (r) => {
              if (!draft && template === 'minimal') rememberBuilder(r.id, cli)
              change(r.id, '', draft || template === 'minimal' ? 'Blueprint' : 'Overview')
            },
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
        {root.project ? (
          <p className="flex">
            <GitBranch /> {root.project.github || root.project.name} · Separate pipeline, queue and Inbox
          </p>
        ) : (
          <>
            <label>
              Workspace<code>{root.workspaces.find((w) => w.id === workspace)?.name}</code>
            </label>
            <label>
              Local Git repository
              {!root.actor.owner ? (
                <Select label="Local Git repository" value={repo} onChange={R}>
                  <option value="">Choose an assigned repository</option>
                  {[
                    ...new Set(root.list.filter((x) => x.workspace === workspace).map((x) => x.repo)),
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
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
          </>
        )}
        {!designing && <StartingLoop workspace={w} value={template} set={setTemplate} />}
        {(!saved || designing) && <CliSelect value={cli} set={C} />}
        {!designing && root.actor.owner && (
          <button type="button" className="btn" onClick={() => design(true)}>
            Describe your workflow
          </button>
        )}
        {designing && !draft && (
          <Designer
            workspace={workspace}
            provider={cli}
            onBusy={wait}
            onDraft={setDraft}
            onCancel={() => design(false)}
          />
        )}
        {draft && (
          <>
            <DraftReview draft={draft} update={setDraft} />
            <button
              type="button"
              className="btn"
              onClick={() => {
                setDraft(null)
                design(false)
              }}
            >
              Discard draft and use a starter
            </button>
          </>
        )}
        {!root.project && (
          <p>
            Use a trusted repository with at least one commit. Tiny Dept. clones committed files into a
            separate checkout for each run. Agents can read project files, edit code and send context to
            your model provider.
          </p>
        )}
        {!designing && !saved && !root.runners[cli].ready && (
          <p className="warning">
            Open CLI sign-ins after creating the factory to connect {cliName(cli)} before your first run.
          </p>
        )}
        <Submit disabled={!repo.trim() || generating || (designing && !draft)}>
          {draft ? 'Approve and create factory' : 'Create factory'}
        </Submit>
      </Form>
    </Modal>
  )
}
function RunProvider({ configured, plan, value, set, batch }) {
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
    </fieldset>
  )
}

function NewRun({ value }) {
  const { f, perform, open, root, go } = useApp()
  const [files, setFiles] = useState([])
  const [blockers, setBlockers] = useState([])
  const [drafting, setDrafting] = useState(false)
  const [reviewOnly, review] = useState(false)
  const [batch, B] = useState(false)
  const [prompt, P] = useState(value || ''),
    [skipSpec, S] = useState(false),
    [requestId] = useState(() => crypto.randomUUID()),
    [cli, C] = useState('')
  const tasks = prompt
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
  const reviewer =
    f.config.agents.find((a) => a.enabled && !a.write) || f.config.agents.find((a) => a.enabled)
  const plan = reviewOnly
    ? [reviewer]
    : [
        ...f.config.agents.filter((a, i) => a.enabled && !(a.optional && skipSpec)),
        ...f.config.scorers.filter((s) => s.enabled),
      ]
  const configured = [...new Set(plan.map((a) => a.cli || 'codex'))]
  const override = !batch && (configured.length !== 1 || configured[0] !== cli) ? cli : ''
  const missing = (override ? [override] : configured).filter((key) => !root.runners[key].ready)
  const activeOptions = batch
    ? ['Batch']
    : [
        reviewOnly && 'Review only',
        override && cliName(override),
        skipSpec && 'Skipping optional stages',
      ].filter(Boolean)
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
                    : { prompt, reviewOnly, skipSpec, requestId, blockers, cli: override || undefined },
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
        <details className="runOptions">
          <summary>
            <CaretRight size={16} aria-hidden="true" />
            Advanced options
            {!!activeOptions.length && <span>{activeOptions.join(' · ')}</span>}
          </summary>
          <div className="runOptionsBody">
            <Toggle
              value={batch}
              set={(v) => {
                B(v)
                review(false)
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
            {!batch && root.project && !['observe', 'off'].includes(f.projectAccess) && (
              <>
                <Toggle
                  value={reviewOnly}
                  set={(v) => {
                    review(v)
                    S(false)
                    C('')
                  }}
                >
                  Review for improvements only
                </Toggle>
                {reviewOnly && (
                  <p>
                    {reviewer.name} will inspect committed files in a read-only stage and can propose one
                    follow-up for your Inbox. No implementation runs until you approve.
                  </p>
                )}
              </>
            )}
            <RunProvider configured={configured} plan={plan} value={override} set={C} batch={batch} />
            {!batch && !reviewOnly && f.config.agents.some((a) => a.enabled && a.optional) && (
              <Toggle value={skipSpec} set={S}>
                Skip optional stages
              </Toggle>
            )}
            <p>Plan limits and extra usage settings apply. Publishing is manual.</p>
          </div>
        </details>
        {!!missing.length && (
          <p className="warning" role="alert">
            {missing.map((key) => root.runners[key].name + ' · ' + root.runners[key].message).join(', ')}
            .{' '}
            <button type="button" className="inline" onClick={() => setConnecting(true)}>
              Check sign-ins
            </button>
          </p>
        )}
        <Submit
          disabled={drafting || !prompt.trim() || (batch && tasks.length > 12) || missing.length > 0}
        >
          {batch && tasks.length !== 1
            ? tasks.length
              ? 'Create ' + tasks.length + ' runs'
              : 'Create runs'
            : 'Create run'}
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

function CorrectBrowserStep({ target, submit, disabled }) {
  const [value, setValue] = useState(target.selector)
  return (
    <details className="entry">
      <summary>Correct generated step {target.index + 1}</summary>
      <p className="small">
        Replace the selector in this action and its exact repeats. All assertions stay in place. The
        original recording stays in Visual evidence.
      </p>
      <label>
        CSS selector for {target.command}
        <input value={value} maxLength={250} onChange={(e) => setValue(e.target.value)} />
      </label>
      <button
        className="btn"
        type="button"
        disabled={disabled || !value.trim() || value.trim() === target.selector}
        onClick={() => submit({ evidence: target.evidence, selector: value.trim() })}
      >
        Correct and recheck
      </button>
    </details>
  )
}

export function Run({ id, full = false }) {
  const { f, open, go, perform, busy, notify, root, displayName, activityText, activityAgent, drafts } =
    useApp()
  const editorRef = React.useRef(null)
  const [stamp, setStamp] = useState(0)
  useEffect(() => {
    if (!stamp) return
    const timeout = setTimeout(() => setStamp(0), 1300)
    return () => clearTimeout(timeout)
  }, [stamp])
  const [pendingLinks, setLinks] = useState([])
  const [skipIssues, setSkipped] = useState([])
  const [editingLink, editLink] = useState(false)
  const [r, R] = useState(),
    [feedback, F] = useState(''),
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
            old.shiftId === data.shiftId &&
            old.shiftHold === data.shiftHold &&
            old.asking === data.asking &&
            old.reviewRouting?.fallback === data.reviewRouting?.fallback &&
            old.reviewRouting?.allowed === data.reviewRouting?.allowed &&
            old.browserReviews?.at(-1)?.id === data.browserReviews?.at(-1)?.id &&
            old.browserError?.session === data.browserError?.session &&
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
  const action = (action, shipDraft = false, extra = {}) =>
    perform(
      () =>
        api(path, {
          action,
          feedback,
          shipDraft,
          ...extra,
          expected: r.updated,
          ...(action === 'approve' && r.intake ? { blockers: links, skipIssues } : {}),
        }),
      () => {
        if (action === 'approve') setStamp(Date.now())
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
  const suggestions = issueDependencies(f, r)
  const proposed = suggestions
    .filter((s) => s.run && !skipIssues.includes(s.issue))
    .map((s) => ({ run: s.run, until: 'merged', reason: 'Depends on ' + s.issue }))
  const links = [...pendingLinks, ...proposed]
  const unresolved = suggestions.some((s) => !s.run && !skipIssues.includes(s.issue))
  const mergeDependents = f.runs
    .filter((other) => other.blockers?.some((b) => b.id === r.id && b.until === 'merged'))
    .map((o) => '#' + o.number)
  const hold = (r.suiteGate || r.reviewGate || beforeShip(r)) && reviewProblem(r)
  const canDraft = root.actor.owner && f.github && f.deliveryMode !== 'patch' && beforeShip(r)
  const preferDraft = canDraft && mergeDependents.length > 0
  const draftButton = canDraft ? (
    <DraftEditor
      key={r.id + '-' + r.updated}
      r={r}
      gate
      primary={preferDraft}
      disabled={!!r.asking || !!feedback.trim()}
      submit={(extra) => action('approve', true, extra)}
    />
  ) : beforeShip(r) && needsVideo(r) ? (
    <p className="warning">Record a passing browser check with video to continue.</p>
  ) : null
  const stageLabel = steps.map((i) => r.config.agents[i].stage).join(' + ')
  const operator = root.actor.role !== 'viewer' && r.reviewRouting?.allowed !== false
  const target = operator && root.actor.role === 'admin' && failedTarget(r)
  const asking = !!r.questions?.length
  const waiting = operator && !asking && r.status === 'Waiting',
    retry = operator && ['Failed', 'Cancelled'].includes(r.status) && !r.intake,
    finished = r.status === 'Completed',
    canStop = operator && (asking || waiting || ['Running', 'Queued', 'Blocked'].includes(r.status))
  const refresh = () => setSequence((v) => v + 1)
  const discussion = <Discussion run={r} refresh={refresh} editorRef={editorRef} />
  const earlier = r.discussion?.filter((t) => t.pause !== r.updated)
  const reviewing = waiting && !r.intake
  const composingFeedback = reviewing && drafts[id]?.updated === r.updated && drafts[id].revision
  const changes = (r.hasPatch || r.linkedChanges) && (
    <React.Fragment key={id + '-' + r.updated}>
      {r.linkedChanges && (
        <p className="warning">
          Review and apply each repository patch separately. Checks and previews cover primary only.
          GitHub publishing is off for this run.
        </p>
      )}
      {r.hasPatch && (
        <ChangeReview path={path} number={r.number} repo={r.linkedChanges ? 'primary' : undefined} />
      )}
      {r.repositories
        ?.filter((x) => x.hasPatch)
        .map((x) => (
          <ChangeReview key={x.alias} path={path} number={r.number} repo={x.alias} />
        ))}
    </React.Fragment>
  )
  const decisions = (
    <>
      {waiting &&
        !r.intake &&
        r.rules
          ?.filter(
            (x) => x.kind === 'approval' && group(r).some((i) => r.config.agents[i].stage === x.stage),
          )
          .map((x) => (
            <p key={x.id} className="warning">
              Approval required after {x.stage} · {x.text}
            </p>
          ))}
      {r.intake ? (
        <>
          <p className="warning">
            {r.proposal
              ? 'Review the proposed task before starting a separate run.'
              : 'External request. Check the instructions before allowing agents to access your repository.'}
          </p>
          {waiting && !r.proposal && (
            <section className="intakeLinks">
              {suggestions.map((s) => (
                <label key={s.issue} className="flex">
                  <input
                    type="checkbox"
                    checked={s.run ? !skipIssues.includes(s.issue) : skipIssues.includes(s.issue)}
                    onChange={() =>
                      setSkipped((old) =>
                        old.includes(s.issue) ? old.filter((i) => i !== s.issue) : [...old, s.issue],
                      )
                    }
                  />
                  {s.run
                    ? 'Wait for ' + s.issue + ' → Run #' + s.run + ' to merge'
                    : 'Ignore ' + s.issue + ' · ' + s.reason}
                </label>
              ))}
              {unresolved && (
                <p className="warning">
                  Resolve the issue first, or explicitly ignore it and choose a blocker.
                </p>
              )}
              {pendingLinks.map((b) => (
                <div key={b.run} className="between">
                  Run #{b.run} · {b.until} · {b.reason}
                  <button
                    className="link"
                    onClick={() => setLinks((items) => items.filter((i) => i !== b))}
                  >
                    Remove
                  </button>
                </div>
              ))}
              <BlockerPicker
                current={r}
                items={links}
                drafting={editLink}
                add={(b, done) => {
                  setLinks((items) => [...items, b])
                  done()
                }}
              />
              {!!links.length && (
                <p className="small">
                  Approval saves these blockers before checkout. This run will wait without using a slot.
                </p>
              )}
            </section>
          )}
        </>
      ) : (
        (waiting || retry) && (
          <>
            <h3>
              {waiting ? stageLabel + ' approval' : steps.length > 1 ? 'Retry group' : 'Retry stage'}
            </h3>
            <textarea
              rows={3}
              placeholder={
                waiting && r.review?.evidenceOnly
                  ? 'What did you verify on this patch?'
                  : waiting
                    ? 'Describe requested changes…'
                    : 'Additional instructions (optional)…'
              }
              value={feedback}
              onChange={(e) => F(e.target.value)}
            />
            {target && (
              <CorrectBrowserStep
                key={target.evidence}
                target={target}
                disabled={busy || !!r.asking}
                submit={(target) => action('recheck', false, { target })}
              />
            )}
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
          </section>
        )}
        {draftButton}
        <div className="actions wrap">
          {canStop && (
            <button
              className="btn danger"
              disabled={busy || !!r.asking}
              onClick={() => action('cancel')}
            >
              {r.intake && r.proposal ? 'Decline' : 'Cancel run'}
            </button>
          )}
          {waiting && (r.suiteGate || (r.reviewGate && r.config.verification)) && (
            <button
              type="button"
              className="btn"
              disabled={busy || !!r.asking}
              onClick={() => action('recheck')}
            >
              {r.suiteGate ? 'Recheck suites' : 'Recheck this patch'}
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
              disabled={
                busy ||
                !!r.asking ||
                !!feedback.trim() ||
                !!hold ||
                (r.intake && (unresolved || editingLink)) ||
                (beforeShip(r) && needsVideo(r))
              }
              onClick={() => action('approve')}
            >
              <Check />
              {r.intake && r.proposal
                ? 'Approve follow-up'
                : r.intake && links.length
                  ? 'Approve and wait'
                  : canDraft
                    ? 'Approve without PR'
                    : 'Approve'}
            </button>
          )}

          {operator && (finished || retry) && (
            <button className="btn" onClick={() => open('New run', r.prompt)}>
              Run again
            </button>
          )}
        </div>
      </div>
    </>
  )
  const preview = <Preview key={r.id} run={r} refresh={refresh} full={full} />
  return (
    <RunFrame id={id} number={r.number} full={full}>
      {stamp > 0 && (
        <span role="status" key={stamp} className="deptStamp">
          Approved
        </span>
      )}
      <div className="runSummary">
        <div className="between">
          <Status questions={asking} s={r.status} hold={verificationHold(r)} />
          <span className="flex small">
            <Source s={r.source} />
            {r.source} · Created {ago(r.created)}
          </span>
        </div>
        <h2 className="runTitle">{r.title}</h2>
        {r.shiftId && (
          <div className={r.shiftHold ? 'warning' : 'small'}>
            {r.shiftHold && (
              <p>
                <b>On hold · </b>
                {r.shiftHold}{' '}
                {root.actor.owner
                  ? 'Open Manager to take over this run.'
                  : 'The runner owner can take over this run.'}
              </p>
            )}
            <button className="link" onClick={() => go('Manager', { shift: r.shiftId, run: r.id })}>
              View shift in Manager <ArrowUpRight />
            </button>
          </div>
        )}
        <div className="flex small runMilestones">
          {deliveryStatus(r) && <strong>{deliveryStatus(r)}</strong>}
          {r.pr && (
            <a href={r.pr} target="_blank" rel="noreferrer">
              PR #{r.pr.split('/').at(-1)} ↗
            </a>
          )}
          <span>
            First agent start ·{' '}
            {r.firstStarted
              ? new Date(r.firstStarted).toLocaleString()
              : r.base
                ? 'Not recorded'
                : 'Pending'}
          </span>
          {r.blockedMs || r.blockedAt ? (
            <span>Blocked for {duration({ elapsed: r.blockedMs || 0, started: r.blockedAt })}</span>
          ) : null}
        </div>
        <BrowserReview key={r.id} run={r} full={full} refresh={refresh} />
        {r.proposal && (
          <div className="entry">
            <div className="between wrap">
              <strong>Proposed by {r.proposal.agent}</strong>
              {r.proposal.parentId && (
                <button className="link" onClick={() => open('Run', r.proposal.parentId)}>
                  Run #{r.proposal.parentNumber} <ArrowUpRight />
                </button>
              )}
            </div>
            <Markdown>{r.proposal.reason}</Markdown>
            {r.proposal.dependsOn && r.intake && (
              <p>Wait for run #{r.proposal.dependsOn} to complete.</p>
            )}
            <small>
              {r.proposal.tool} ·{' '}
              {r.proposal.autonomous
                ? 'Automatically queued'
                : r.status === 'Cancelled' && r.intake
                  ? 'Declined'
                  : r.intake
                    ? 'Awaiting approval'
                    : 'Approved'}
            </small>
          </div>
        )}
        {f.runs
          .filter((child) => child.proposal?.parentId === r.id)
          .map((child) => (
            <button className="link" key={child.id} onClick={() => open('Run', child.id)}>
              Follow-up #{child.number} · {child.title} <ArrowUpRight />
            </button>
          ))}
        {!full && <Dependencies run={r} refresh={refresh} />}
        {r.pr && finished && r.hasPatch && f.github && r.branch && !r.benchmark && (
          <Shipping run={r} path={path} refresh={() => setSequence((v) => v + 1)} />
        )}

        {r.proposal && r.intake ? (
          <div className="proposalTask">{r.prompt.slice(r.title.length).trim()}</div>
        ) : (
          r.prompt !== r.title && <Markdown>{r.prompt}</Markdown>
        )}

        <RunReferences run={r} path={path} />
        <div className="stats">
          <div>
            Stage<b>{steps.length > 1 ? steps.length + ' parallel' : stageLabel}</b>
          </div>
          <div>
            Duration<b>{duration(r)}</b>
          </div>
          <div>
            {r.costPartial ? 'Partial est.' : 'Est. cost'}
            <b>{r.cost == null && r.tokens > 0 ? 'Unpriced' : money(r.cost)}</b>
          </div>
          <div>
            Tokens<b>{r.tokens?.toLocaleString() || '—'}</b>
          </div>
        </div>
        <Usage run={r} />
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
      {r.paused && !r.shiftHold && (
        <section className="panel pad">
          <h3>{r.status === 'Running' ? 'Pausing after this stage' : 'Run paused'}</h3>
          {operator && (
            <button className="btn" disabled={busy} onClick={() => action('resume')}>
              Resume run
            </button>
          )}
        </section>
      )}
      {r.status === 'Queued' && !r.paused && !r.shiftHold && r.recovery && (
        <section className="panel pad">
          <h3>
            {r.recovery.reason === 'quota'
              ? 'Waiting for subscription capacity'
              : r.recovery.reason === 'stall'
                ? 'Agent stalled · retrying in a clean worktree'
                : 'Resuming after restart'}
          </h3>
          <p>
            Retry {r.recovery.attempts} scheduled for {new Date(r.recovery.retryAt).toLocaleString()}.
            Other runs can continue.
          </p>
          {operator && r.recovery.retryAt > Date.now() && (
            <button className="btn" disabled={busy} onClick={() => action('resume')}>
              Retry now
            </button>
          )}
        </section>
      )}
      {r.status === 'Waiting' && <ReviewOwner key={r.id} run={r} onChange={refresh} />}
      {r.activity?.some(
        (a) => a.kind === 'recovery' && (a.reason === 'stall' || a.text.includes('stalled ·')),
      ) && (
        <details className="panel pad">
          <summary>Stall recovery history</summary>
          {r.activity
            .filter(
              (a) => a.kind === 'recovery' && (a.reason === 'stall' || a.text.includes('stalled ·')),
            )
            .map((a, i) => (
              <p key={i}>
                {new Date(a.at).toLocaleTimeString()} · {a.text}
              </p>
            ))}
        </details>
      )}
      {!reviewing && <VerificationReport run={r} />}
      {reviewing && (
        <section className="reviewDesk panel pad" aria-label="Review and decide">
          <div className="between wrap">
            <h2>Review and decide</h2>
            <button
              className="link"
              onClick={() =>
                (composingFeedback ? editorRef : approvalRef).current?.scrollIntoView({
                  block: 'center',
                })
              }
            >
              {composingFeedback ? 'Go to draft' : 'Go to approval'} <ArrowDown />
            </button>
          </div>
          <VerificationReport run={r} />
          {hold && (
            <p role="alert" className="warning">
              {hold} Send the changes you need to the implementation team below.
            </p>
          )}
          <Findings run={r} />
          {changes || <p>No file changes to review at this stage.</p>}
          {preview}
          {composingFeedback ? (
            <button className="btn" onClick={() => editorRef.current?.focus()}>
              Continue editing feedback
            </button>
          ) : (
            <>
              <p className="small">
                {hold
                  ? 'Approval is paused while the patch needs changes.'
                  : canDraft
                    ? 'Review the draft before authorizing Ship. You can also finish the pipeline and publish later.'
                    : 'Approval continues the pipeline. Request changes to send feedback to the agents.'}
              </p>
              {decisions}
            </>
          )}
        </section>
      )}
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
              {r.recovery?.reason === 'stall' && (
                <p role="status">Retrying the stalled stage once in a fresh worktree.</p>
              )}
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
                      <code>{activityText(event) || 'Starting…'}</code>
                    </div>
                  )
                })
              ) : (
                <div>{r.progress || stageLabel}</div>
              )}
            </section>
          )}
          {!reviewing && preview}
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
          {full && <Dependencies run={r} refresh={refresh} />}
          <Proof r={r} />
          <RunKnowledge run={r} />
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
                      (a.agent ? activityAgent(a) + ' · ' : '') +
                      r.config.agents[a.step].stage +
                      ' · ' +
                      activityText(a),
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
              <details
                className="entry"
                key={i}
                open={(!reviewing && i === r.history.length - 1) || h.user}
              >
                <summary>
                  {h.user ? (
                    <Icon color={shades[h.step % 5]} />
                  ) : (
                    <AgentAvatar name={r.config.agents[h.step].name} size={20} />
                  )}{' '}
                  {h.user
                    ? (displayName(h.author) || 'You') +
                      ' · ' +
                      (h.decisions
                        ? 'Answers'
                        : h.approvedGroup
                          ? 'Approved ' + h.approvedGroup
                          : feedbackLabel(r, h))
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
                    {h.cost != null ? ' · Est. ' + money(h.cost) : ''}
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
          {!reviewing && changes}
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
            !r.linkedChanges &&
            f.github &&
            r.branch &&
            !r.benchmark && <Shipping run={r} path={path} refresh={() => setSequence((v) => v + 1)} />}
          {!reviewing && decisions}
          {finished && !r.benchmark && (
            <Outcome run={r} path={path} refresh={() => setSequence((v) => v + 1)} />
          )}
          {r.author && <p>Started by {r.proposal ? r.author : displayName(r.author, true)}</p>}
          {r.actions?.length > 0 && (
            <details className="entry">
              <summary>Action history</summary>
              {r.actions.map((a, i) => (
                <p key={i}>
                  {displayName(a.by)} · {a.action} {a.group} · {new Date(a.at).toLocaleString()}
                </p>
              ))}
            </details>
          )}
          <details className="entry">
            <summary>Run configuration</summary>
            {!!r.rules?.length && (
              <>
                <b>Project rules at creation</b>
                <pre>{stringify(r.rules)}</pre>
              </>
            )}
            <pre>{stringify(r.config)}</pre>
          </details>
        </div>
      </div>
    </RunFrame>
  )
}
function RunnerDialog({ githubOnly }) {
  const { root, open, f } = useApp()
  return (
    <Modal title={githubOnly ? 'Connect GitHub' : 'CLI sign-ins'}>
      <Signins githubOnly={githubOnly} />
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
      {(!f.empty || !root.project) && (
        <footer>
          {root.actor.role === 'admin' && (!root.project || root.actor.owner) && (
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
      )}
    </Modal>
  )
}
function Library() {
  const save = useConfig()
  return <BlueprintLibrary save={save} />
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
      return <EditAgent i={value?.index ?? value} preset={value?.preset} />
    case 'Workspace loops':
      return <Loops />
    case 'Blueprint library':
      return <Library />
    case 'Factory definition':
      return <Definition />
    case 'Integration':
      return <Connection kind={value} />
    case 'New automation':
    case 'Edit automation':
      return <Automation value={value} />
    case 'New scorer':
    case 'Edit scorer':
      return <Scorer i={value} />
    case 'New benchmark':
      return <Benchmark />
    case 'Local runner':
      return <RunnerDialog githubOnly={value === 'github'} />
    default:
      return null
  }
}
