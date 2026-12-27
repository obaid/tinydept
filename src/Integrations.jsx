import React, { useEffect, useState } from 'react'
import {
  X,
  GithubLogo,
  SlidersHorizontal,
  ArrowUpRight,
  Plugs,
  ArrowsClockwise,
  CheckCircle,
  WarningCircle,
} from '@phosphor-icons/react'
import { api, useApp, Form, Modal, Select, Submit, Toggle, ago } from './common'

const descriptions = {
  GitHub: 'Watch issues in this repository',
  Linear: 'Watch a team’s workflow status',
  Jira: 'Watch a project’s workflow status',
  Slack: 'Listen for mentions in a channel',
}
export function Brand({ name }) {
  return (
    <span aria-hidden="true" className={'integrationBrand ' + name}>
      {name === 'GitHub' ? (
        <GithubLogo size={21} weight="fill" />
      ) : name === 'Linear' ? (
        '◒'
      ) : name === 'Jira' ? (
        '◆'
      ) : (
        '#'
      )}
    </span>
  )
}
export function Integrations() {
  const { f, open } = useApp()
  return (
    <section id="settings-integrations" tabIndex={-1} className="panel connections">
      <div className="between">
        <h2>Integrations</h2>
        <a className="link" target="_blank" rel="noreferrer" href="/docs/integrations">
          Setup guide <ArrowUpRight />
        </a>
      </div>
      {Object.entries(descriptions).map(([name, description]) => {
        const c = f.integrations?.[name]
        const implicit = !c && name === 'GitHub' && f.github
        return (
          <button key={name} type="button" className="row" onClick={() => open('Integration', name)}>
            <Brand name={name} />
            <div className="grow">
              <b>{name}</b>
              <p>{c?.name || (implicit ? 'GitHub CLI · ' + f.github : description)}</p>
            </div>
            <span className={'link ' + (c?.id ? 'connectedText' : '')}>
              {c?.id ? (
                <>
                  <CheckCircle />
                  Manage
                </>
              ) : implicit ? (
                'Verify'
              ) : (
                'Connect'
              )}
            </span>
          </button>
        )
      })}
    </section>
  )
}
export function Connection({ kind }) {
  const { f, root, busy, perform, close, open } = useApp()
  const c = f.integrations?.[kind]
  const [edit, setEdit] = useState(!c?.id)
  const [token, setToken] = useState('')
  const [appToken, setAppToken] = useState('')
  const [result, setResult] = useState('')
  const [mode, setMode] = useState(c?.app ? 'app' : c?.key ? 'token' : 'cli')
  const github = kind === 'GitHub',
    slack = kind === 'Slack'
  const key = github ? mode === 'token' : kind !== 'Jira'
  const send = (action) =>
    perform(
      () =>
        api(f.id + '/integrations/' + kind, {
          action,
          ...(action === 'connect' && github && mode === 'app' ? { appId: appToken, pem: token } : {}),
          ...(action === 'connect' && key ? { token, appToken } : {}),
        }),
      action === 'test' ? (x) => setResult('Verified · ' + x.name) : close,
      action === 'test'
        ? undefined
        : action === 'disconnect'
          ? 'Integration disconnected'
          : kind + ' connected',
    )
  return (
    <Modal title={kind + ' integration'}>
      <div className="flex">
        <Brand name={kind} />
        <strong>{c?.name || descriptions[kind]}</strong>
      </div>
      <p>
        {github
          ? 'Read issues and labels in ' +
            (f.github || 'this repository') +
            '. Git operations still use your local GitHub account.'
          : slack
            ? 'Read app mentions in selected channels via Socket Mode. Use a dedicated Slack app for this project.'
            : kind === 'Jira'
              ? 'Read projects and work items with the active Atlassian CLI account.'
              : 'Limit your personal key to the team. Grant Read for intake, Create comments for conversations, and Create and update issues for workflow changes.'}{' '}
        Posting updates requires a separate opt-in on each automation.
      </p>
      {edit ? (
        <Form submit={() => send('connect')}>
          {github && (
            <label>
              Authentication
              <Select
                label="Authentication"
                value={mode}
                onChange={(v) => {
                  setToken('')
                  setAppToken('')
                  setMode(v)
                }}
              >
                <option value="cli">GitHub CLI</option>
                <option value="token">Fine-grained token</option>
                <option value="app">GitHub App</option>
              </Select>
            </label>
          )}
          {github && mode === 'app' ? (
            <>
              <label>
                App ID or client ID
                <input required value={appToken} onChange={(e) => setAppToken(e.target.value)} />
              </label>
              <label>
                Private key (PEM)
                <textarea
                  required
                  autoComplete="off"
                  spellCheck={false}
                  rows={3}
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                />
              </label>
              <p>
                Install your app with Issues read and write access. The key stays in{' '}
                {root.selfHosted
                  ? 'the encrypted server credential store'
                  : 'the system credential store'}
                . The local GitHub CLI account remains the operator.
              </p>
            </>
          ) : key ? (
            <>
              <label>
                {github ? 'GitHub token' : slack ? 'Bot token (xoxb)' : 'Linear API key'}
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                />
              </label>
              {slack && (
                <label>
                  App-level token (xapp)
                  <input
                    type="password"
                    autoComplete="new-password"
                    required
                    value={appToken}
                    onChange={(e) => setAppToken(e.target.value)}
                  />
                </label>
              )}
              <p>
                {root.selfHosted
                  ? 'Encrypted on this server, outside your repository.'
                  : 'Stored in your operating system’s credential store for this project.'}
              </p>
            </>
          ) : github && root.project ? (
            root.project.login ? (
              <p>GitHub CLI · @{root.project.login}</p>
            ) : root.actor.owner ? (
              <button className="btn" type="button" onClick={() => open('Local runner', 'github')}>
                Connect GitHub <ArrowUpRight />
              </button>
            ) : (
              <p>Ask the project owner to connect GitHub.</p>
            )
          ) : (
            <p>
              {github
                ? 'Sign in from your terminal first with'
                : 'Use the browser button below, or sign in from your terminal with'}{' '}
              <code>{github ? 'gh auth login' : 'acli jira auth login --web'}</code>.
            </p>
          )}
          {kind === 'Jira' && root.actor.local && (
            <button type="button" className="btn" disabled={busy} onClick={() => send('login')}>
              Sign in with Atlassian <ArrowUpRight />
            </button>
          )}
          <Submit>Verify and connect</Submit>
        </Form>
      ) : (
        <>
          <p>
            {c.key
              ? root.selfHosted
                ? 'Encrypted server storage'
                : 'System credential store'
              : github
                ? 'GitHub CLI'
                : 'Atlassian CLI'}{' '}
            · Last connected {ago(c.checked)}
          </p>
          {result && <p role="status">{result}</p>}
          <button
            className="btn"
            disabled={busy}
            onClick={() => {
              setResult('')
              send('test')
            }}
          >
            <ArrowsClockwise />
            Test connection
          </button>
          <button className="btn" disabled={busy} onClick={() => setEdit(true)}>
            Reconnect
          </button>
          <button
            className="link danger"
            disabled={busy}
            onClick={() => {
              if (
                confirm(
                  'Pause connected rules and remove this project connection? CLI sign-ins and signed webhooks will stay in place.',
                )
              )
                send('disconnect')
            }}
          >
            Disconnect
          </button>
        </>
      )}
      <a href="/docs/integrations" className="link" target="_blank" rel="noreferrer">
        Connection instructions <ArrowUpRight />
      </a>
    </Modal>
  )
}
export function Interval({ a, set }) {
  return (
    <label>
      Check for issues
      <Select
        label="Check for issues"
        value={a.pollMinutes}
        onChange={(v) => set({ ...a, pollMinutes: Number(v) })}
      >
        <option value="1">Every minute</option>
        <option value="5">Every 5 minutes</option>
        <option value="15">Every 15 minutes</option>
        <option value="60">Every hour</option>
      </Select>
    </label>
  )
}
function useOptions(kind, scope, enabled, field) {
  const { f } = useApp()
  const [data, set] = useState({})
  useEffect(() => {
    let current = true
    if (enabled) {
      set({})
      api(f.id + '/integrations/' + kind, { action: 'options', scope, field })
        .then((rows) => current && set({ rows }))
        .catch(() => current && set({ error: true }))
    }
    return () => {
      current = false
    }
  }, [kind, scope, enabled, field, f.id])
  return data
}
function Choice({ label, data, value, onChange, manual = false, optional = false }) {
  const rows = data.rows || []
  const list = 'list-' + label.replaceAll(' ', '-')
  return (
    <label>
      {label}
      {manual ? (
        <>
          <input
            list={list}
            required={!optional}
            placeholder={optional ? 'Leave empty to skip' : 'Enter exact status'}
            value={value || ''}
            onChange={(e) => onChange(e.target.value)}
          />
          <datalist id={list}>
            {rows.map((x) => (
              <option key={x.id} value={x.id} />
            ))}
          </datalist>
        </>
      ) : (
        <Select
          label={label}
          value={value || ''}
          onChange={(v) => onChange(v, rows.find((x) => x.id === v)?.name)}
        >
          <option value="">
            {optional
              ? 'No change'
              : data.error
                ? 'Could not load options'
                : !data.rows
                  ? 'Loading…'
                  : rows.length
                    ? 'Choose…'
                    : 'No options found'}
          </option>
          {value && !rows.some((x) => x.id === value) && <option value={value}>{value}</option>}
          {rows.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </Select>
      )}
    </label>
  )
}
function LinearChoices({ a, set, reviewers = false }) {
  const { f } = useApp()
  const field = reviewers ? 'linearReviewers' : 'linearLabels'
  const ids = a[field] || []
  const data = useOptions('Linear', a.scope, !!a.scope, reviewers ? 'members' : 'labels')
  const noun = reviewers ? 'reviewer' : 'label'
  const rows = (data.rows || []).filter((x) => !reviewers || x.id !== f.integrations.Linear.userId)
  const choices = rows.filter((x) => !ids.includes(x.id))
  function update(list) {
    set({ ...a, [field]: list.length ? list : undefined })
  }
  return (
    <div className="issueFilter">
      <label>
        {reviewers ? 'Additional reviewers' : 'Issue labels'}
        <Select label={'Add Linear ' + noun} value="" onChange={(id) => id && update([...ids, id])}>
          <option value="">
            {data.error
              ? 'Check team access in Settings'
              : !data.rows
                ? 'Loading…'
                : ids.length >= 50
                  ? 'Limit reached'
                  : !choices.length
                    ? 'No more ' + noun + 's'
                    : ids.length
                      ? 'Add another ' + noun
                      : reviewers
                        ? 'Operator only'
                        : 'All labels'}
          </option>
          {ids.length < 50 &&
            choices.map((x) => (
              <option value={x.id} key={x.id}>
                {x.name}
              </option>
            ))}
        </Select>
      </label>
      {!!ids.length && (
        <div className="labelPills">
          {ids.map((id) => {
            const name = rows.find((x) => x.id === id)?.name || id
            return (
              <button
                type="button"
                key={id}
                aria-label={'Remove ' + noun + ' ' + name}
                onClick={() => update(ids.filter((x) => x !== id))}
              >
                <span>{name}</span>
                <X size={13} />
              </button>
            )
          })}
        </div>
      )}
      <p>
        {reviewers
          ? 'Reviewers can start work, answer questions and approve stages on new issues. Only the connected operator can authorize a draft PR.'
          : ids.length
            ? 'Match any selected label. Remove all to include every issue in this status.'
            : 'Choose a label to narrow the trigger. Unlabeled issues are included by default.'}
      </p>
    </div>
  )
}
export function ConnectedRule({ a, set }) {
  const { f, go } = useApp()
  const channel = a.kind === 'Slack'
  const connected = !!f.integrations?.[a.kind]?.id
  const scopes = useOptions(a.kind, undefined, connected)
  const states = useOptions(a.kind, a.scope, connected && !!a.scope && !channel)
  const status = { manual: a.kind === 'Jira', data: states }
  if (!connected)
    return (
      <button type="button" className="btn" onClick={() => go('Settings')}>
        <Plugs />
        Connect {a.kind} in Settings
      </button>
    )
  return (
    <>
      <Choice
        label={channel ? 'Channel' : a.kind === 'Linear' ? 'Team' : 'Project'}
        data={scopes}
        value={a.scope}
        onChange={(scope, scopeName) =>
          set({
            ...a,
            scope,
            scopeName,
            linearLabels: undefined,
            linearReviewers: undefined,
            condition: undefined,
            conditionName: undefined,
            startState: undefined,
            reviewState: undefined,
            notifyChannel: undefined,
            mergeState: undefined,
          })
        }
      />
      {channel ? (
        <p>Only human mentions of the app in this channel reach your Inbox. Keep the factory running.</p>
      ) : (
        <>
          {a.scope && (
            <Choice
              {...status}
              label="When status becomes"
              value={a.condition}
              onChange={(condition, conditionName) =>
                set({ ...a, condition: condition || undefined, conditionName })
              }
            />
          )}
          {a.kind === 'Linear' && a.scope && <LinearChoices key={a.scope} a={a} set={set} />}
          <Interval a={a} set={set} />
          <p>
            Existing matches are skipped on activation. New matches require approval
            {a.conversation ? ' in the Inbox or on the issue' : ' in the Inbox'}.
          </p>
        </>
      )}
      {(scopes.error || states.error) && <p>Check access in Settings → Integrations.</p>}
      <Actions a={a} set={set} status={!channel && a.scope ? status : null} />
    </>
  )
}
export function TestTrigger({ a }) {
  const { f } = useApp()
  const [result, show] = useState()
  async function test() {
    try {
      const { message } = await api(f.id + '/automations/preview', a)
      show({ rule: a, message })
    } catch (e) {
      show({ rule: a, message: e.message })
    }
  }
  return (
    <div className="ruleActions">
      <button
        type="button"
        className="btn"
        disabled={a.kind === 'Schedule' && !a.prompt.trim()}
        onClick={test}
      >
        <SlidersHorizontal />
        Test configuration
      </button>
      {result?.rule === a && <p role="status">{result.message} No runs created.</p>}
    </div>
  )
}

export function Actions({ a, set, status }) {
  const { f } = useApp()
  const [preview, show] = useState(null)
  const [pending, wait] = useState(false)
  const ready =
    !!a.scope &&
    (a.kind === 'GitHub' || a.kind === 'Slack' || a.condition) &&
    a.githubLabels?.length !== 0
  const connected = !!f.integrations?.[a.kind]?.id
  const notifySlack = a.kind !== 'Slack' && !!f.integrations?.Slack?.id
  const channels = useOptions('Slack', undefined, notifySlack && a.updates)
  const result = preview?.rule === a ? preview : null
  async function test() {
    wait(true)
    try {
      show({ rule: a, ...(await api(f.id + '/automations/preview', a)) })
    } catch (e) {
      show({ rule: a, error: e.message })
    } finally {
      wait(false)
    }
  }
  return (
    <div className="ruleActions">
      <b>
        Action ·{' '}
        {a.conversation ? 'Request approval on the issue and in the Inbox' : 'Request Inbox approval'}
      </b>
      {connected ? (
        <Toggle
          value={!!a.updates}
          set={(updates) =>
            set({
              ...a,
              updates,
              ...(!updates
                ? {
                    conversation: undefined,
                    linearReviewers: undefined,
                    teamCommands: undefined,
                    startState: undefined,
                    reviewState: undefined,
                    notifyChannel: undefined,
                    mergeState: undefined,
                  }
                : {}),
            })
          }
        >
          Post status updates {a.kind === 'Slack' ? 'in the Slack thread' : 'on the issue'}
        </Toggle>
      ) : (
        <p>Verify {a.kind} in Settings → Integrations to enable outbound updates.</p>
      )}
      {a.updates && (
        <>
          {(a.kind === 'GitHub' || a.kind === 'Linear') && (
            <Toggle
              value={!!a.conversation}
              set={(conversation) =>
                set({
                  ...a,
                  conversation,
                  teamCommands: conversation ? a.teamCommands : undefined,
                  linearReviewers: conversation ? a.linearReviewers : undefined,
                })
              }
            >
              Manage runs from {a.kind} comments
            </Toggle>
          )}
          {a.conversation && a.kind === 'Linear' ? (
            <>
              <p>
                New issues will show questions, replies, review summaries and PR links to everyone with
                issue access. Comments are posted as{' '}
                {f.integrations.Linear.operator || 'the connected operator'}. Merging stays in GitHub.
              </p>
              {a.scope && <LinearChoices key={a.scope} a={a} set={set} reviewers />}
              <a
                href="/docs/integrations#run-a-project-from-linear"
                target="_blank"
                rel="noreferrer"
                className="link"
              >
                Linear command guide
              </a>
            </>
          ) : a.conversation ? (
            <>
              <p>
                On new issues, post intake requests, questions, agent replies and review summaries
                visible to everyone with issue access. Only{' '}
                {f.integrations.GitHub?.operator || 'the connected operator'} can authorize a draft PR.
                Merging stays in GitHub.
              </p>
              <Toggle value={!!a.teamCommands} set={(teamCommands) => set({ ...a, teamCommands })}>
                Also accept commands from repository writers
              </Toggle>
              <p>
                {a.teamCommands
                  ? 'Writers can start work, answer questions and approve stages using your runner.'
                  : 'Only the connected operator can give commands.'}{' '}
                <a
                  href="/docs/integrations#run-a-project-from-github"
                  target="_blank"
                  rel="noreferrer"
                  className="link"
                >
                  Command guide
                </a>
              </p>
            </>
          ) : (
            <p>
              After intake approval, post run status and PR links on new requests. Requires write access.
            </p>
          )}
          {status &&
            ['startState', 'reviewState', 'mergeState'].map((field, i) => (
              <Choice
                key={field}
                {...status}
                optional
                label={['Status on start', 'Status when PR opens', 'Status after PR merge'][i]}
                value={a[field]}
                onChange={(v) => set({ ...a, [field]: v || undefined })}
              />
            ))}
          {notifySlack && (
            <Choice
              label="Notify Slack after merge"
              optional
              data={channels}
              value={a.notifyChannel}
              onChange={(v) => set({ ...a, notifyChannel: v || undefined })}
            />
          )}
        </>
      )}
      <button type="button" className="btn" disabled={pending || !ready} onClick={test}>
        <SlidersHorizontal />
        {pending ? 'Testing…' : 'Test automation'}
      </button>
      {result && (
        <div role="status">
          <p>
            {result.error ||
              (a.kind === 'Slack'
                ? 'Channel access verified'
                : result.count +
                  ' current matches' +
                  (a.kind === 'GitHub' ? ' in the first 50 open items' : '') +
                  '. No runs created.')}
          </p>
          {result.sample?.map((s, i) => (
            <p key={i}>{s}</p>
          ))}
        </div>
      )}
    </div>
  )
}
export function AutomationLog() {
  const { f, fullRun } = useApp()
  const events = f.automationHistory || []
  const runs = new Map(f.runs.map((r) => [r.id, r]))
  if (!events.length) return null
  return (
    <section className="panel pad triggerLog">
      <h2>Automation history</h2>
      <div>
        {events.map((e, i) => (
          <div key={i}>
            {e.error ? <WarningCircle color="var(--amber)" /> : <CheckCircle color="var(--lime)" />}
            <div className="grow">
              <b>{e.name}</b>
              <p>{e.message}</p>
              {runs.has(e.id) && <small>Current status · {runs.get(e.id).status}</small>}
            </div>
            {e.id && (
              <button className="link" onClick={() => fullRun(e.id)}>
                Run #{e.run} <ArrowUpRight />
              </button>
            )}
            <small title={new Date(e.at).toLocaleString()}>{ago(e.at)}</small>
          </div>
        ))}
      </div>
    </section>
  )
}
