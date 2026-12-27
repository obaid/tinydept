import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  Copy,
  SpinnerGap,
  TerminalWindow,
  GithubLogo,
  DownloadSimple,
  CheckCircle,
} from '@phosphor-icons/react'
import { api, useApp } from './common'

function Challenge({ provider, stop }) {
  const { f, notify, refresh } = useApp()
  const [prompt, update] = useState({ state: 'starting' })
  const [sending, send] = useState(false)
  const endpoint = useRef()
  const claude = provider === 'claude'
  const service = claude ? 'Claude' : provider === 'github' ? 'GitHub' : 'OpenAI'
  useEffect(() => {
    let alive = true,
      timer
    const path = 'workspaces/' + f.workspace + '/sign-ins'
    function cancel() {
      alive = false
      clearTimeout(timer)
      if (endpoint.current) {
        fetch('/api/' + endpoint.current, {
          method: 'DELETE',
          headers: { 'X-Foundry': '1' },
          keepalive: true,
        }).catch(() => {})
        endpoint.current = null
      }
    }
    async function poll() {
      try {
        const next = await api(endpoint.current)
        if (!alive) return
        if (next.state === 'connected') {
          await refresh()
          if (alive) {
            stop()
            notify('Signed in with ' + next.message)
          }
          return
        }
        update(next)
        if (next.state !== 'failed') timer = setTimeout(poll, next.state === 'starting' ? 450 : 1500)
      } catch (e) {
        if (alive) update({ state: 'failed', message: e.message })
      }
    }
    api(path, { provider })
      .then(({ id }) => {
        endpoint.current = path + '/' + id
        if (!alive) return cancel()
        poll()
      })
      .catch((e) => {
        if (alive) update({ state: 'failed', message: e.message })
      })
    window.addEventListener('pagehide', cancel)
    return () => {
      window.removeEventListener('pagehide', cancel)
      cancel()
    }
  }, [f.workspace, provider])
  async function submit(event) {
    event.preventDefault()
    const input = event.currentTarget.elements.code
    const code = input.value.trim()
    input.value = ''
    send(true)
    try {
      await api(endpoint.current, { code })
    } catch (e) {
      notify(e.message, true)
      send(false)
    }
  }
  return (
    <>
      {prompt.state === 'waiting' && !sending ? (
        <>
          <p>
            {claude
              ? 'Approve the sign-in in your browser. If Claude displays a one-time code, paste it below.'
              : 'Enter this device code on ' +
                service +
                '’s page. Only use a code for a sign-in you started here.'}
          </p>
          {!claude && (
            <div className="deviceCode between">
              <strong>{prompt.code}</strong>
              <button
                aria-label="Copy device code"
                className="icon"
                onClick={() =>
                  navigator.clipboard.writeText(prompt.code).then(
                    () => notify('Device code copied'),
                    () => notify('Select the code to copy it.', true),
                  )
                }
              >
                <Copy />
              </button>
            </div>
          )}
          <a href={prompt.url} className="btn primary" target="_blank" rel="noopener noreferrer">
            Open {service} <ArrowUpRight />
          </a>
          {claude ? (
            <form className="codeEntry" onSubmit={submit}>
              <label>
                One-time code from Claude
                <input
                  type="password"
                  name="code"
                  autoComplete="off"
                  required
                  minLength={8}
                  maxLength={2048}
                  placeholder="Paste code"
                />
              </label>
              <button className="btn" type="submit">
                Continue
              </button>
            </form>
          ) : (
            <p role="status">
              <SpinnerGap className="spin" /> Waiting for {service === 'OpenAI' ? 'ChatGPT' : service}{' '}
              approval…
            </p>
          )}
        </>
      ) : prompt.state === 'failed' ? (
        <p role="alert" className="warning">
          {prompt.message}
        </p>
      ) : (
        <p role="status">
          <SpinnerGap className="spin" />{' '}
          {prompt.state === 'starting' ? 'Starting the CLI…' : 'Verifying account…'}
        </p>
      )}
      <button className="inline" type="button" onClick={stop}>
        {prompt.state === 'failed' ? 'Back' : 'Cancel sign-in'}
      </button>
    </>
  )
}

export function Signins({ githubOnly = false }) {
  const { root, f, refresh, notify } = useApp()
  const [active, setActive] = useState(null)
  const [tools, setTools] = useState(null)
  const [job, setJob] = useState(null)
  const [revision, rerun] = useState(0)
  const [checking, setChecking] = useState(false)
  const workspace = root.workspaces.find((w) => w.id === f.workspace)
  const docker = workspace?.isolated
  const manage = root.actor.owner && root.project && f.workspace === 'default'
  const path = 'workspaces/' + f.workspace + '/cli-tools'
  const locked = checking || job?.running
  const install = async (provider) => {
    setChecking(true)
    try {
      const result = await api(path, { provider })
      setJob(result.job)
      rerun((n) => n + 1)
    } catch (e) {
      setChecking(false)
      notify(e.message, true)
    }
  }
  useEffect(() => {
    if (!manage) return
    let alive = true,
      timer
    async function check(progress) {
      try {
        const result = await api(path + (progress ? '?progress=1' : ''))
        if (!alive) return
        setJob(result.job)
        if (result.job?.running) {
          timer = setTimeout(() => check(true), 800)
        } else if (progress) {
          if (alive) await check(false)
        } else {
          setTools(result.tools)
          setChecking(false)
          if (revision || result.job) await refresh()
        }
      } catch (e) {
        if (!alive) return
        setJob(null)
        setTools({})
        setChecking(false)
        notify(e.message, true)
      }
    }
    check(false)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [path, !!manage, docker, revision])
  async function recheck() {
    setChecking(true)
    try {
      await api('runners?workspace=' + f.workspace)
      if (!manage) await refresh()
      if (manage) rerun((n) => n + 1)
      notify('Sign-ins refreshed')
    } catch (e) {
      notify(e.message, true)
    } finally {
      setChecking(false)
    }
  }
  const accounts = { ...root.runners }
  if (manage)
    accounts.github = {
      name: 'GitHub',
      ready: !!root.project.login,
      account: '@' + root.project.login,
      message: tools?.github?.install ? 'CLI not installed' : 'Account login required',
    }
  return (
    <>
      <div className="between">
        <div className="signInContext">
          <h3>{workspace?.name}</h3>
          <span className="small">
            {root.nativeServer
              ? 'Native · This server'
              : githubOnly
                ? root.selfHosted
                  ? 'Server account'
                  : 'Local machine'
                : docker
                  ? 'Isolated Docker profile'
                  : 'Local machine'}
          </span>
        </div>
        {!active && (
          <button className="btn" disabled={locked} onClick={recheck}>
            {checking && !job?.running ? 'Checking…' : 'Check again'}
          </button>
        )}
      </div>
      {job?.running && (
        <div className="toolProgress" role="status">
          <SpinnerGap className="spin" />
          <span>
            {accounts[job.provider]?.name || 'Docker worker'} · {job.message}
          </span>
        </div>
      )}
      {job?.failed && !active && (
        <p className="warning" role="alert">
          {job.message}
        </p>
      )}
      {!githubOnly && tools?.worker && !active && (
        <section className="panel pad signIn">
          <b>Docker worker</b>
          <p>Build one image with both coding tools. Each uses its own sign-in.</p>
          <button className="btn primary" disabled={locked} onClick={() => install('worker')}>
            <DownloadSimple /> Install Docker worker
          </button>
        </section>
      )}
      {Object.entries(accounts).map(([key, r]) => {
        const github = key === 'github'
        const item = tools?.[key]
        const version = item?.version
        const name = github ? 'GitHub CLI' : r.name
        const installing = job?.running && job.provider === key
        if ((active && active !== key) || (!github && (githubOnly || (tools?.worker && !active))))
          return null
        const waiting = manage && !tools && !r.ready
        return (
          <section className="panel pad signIn" key={key} aria-label={name}>
            <div className="between">
              <b>
                {github ? <GithubLogo size={19} /> : <TerminalWindow size={19} />} {name}
              </b>
              {r.ready ? (
                <span className="status Completed">
                  <CheckCircle /> Signed in
                </span>
              ) : (
                <small>
                  {installing
                    ? 'Installing…'
                    : version
                      ? 'v' + version
                      : item?.install
                        ? 'Not installed'
                        : waiting
                          ? 'Checking…'
                          : 'Setup needed'}
                </small>
              )}
            </div>
            {active ? (
              <Challenge provider={key} stop={() => setActive(null)} />
            ) : r.ready ? (
              <p>
                {version
                  ? r.account + ' · v' + version
                  : 'Using ' +
                    r.account +
                    (docker && !github ? ' in this workspace’s Docker profile.' : ' on this machine.')}
              </p>
            ) : !root.actor.owner ? (
              <p>Ask the runner owner to connect this CLI.</p>
            ) : waiting ? null : item?.install ? (
              <>
                <p>
                  {github
                    ? 'Connect GitHub to import issues and open draft PRs.'
                    : key === 'codex'
                      ? 'Use your ChatGPT subscription.'
                      : 'Use your Claude subscription.'}{' '}
                  Installs v{item.install} for Tiny Dept. on{' '}
                  {root.selfHosted ? 'this server' : 'this machine'}.
                </p>
                <button className="btn" disabled={locked} onClick={() => install(key)}>
                  <DownloadSimple /> Install {name}
                </button>
              </>
            ) : r.message !== 'Account login required' ? (
              <p className="warning">{r.message}</p>
            ) : (
              <>
                <p>
                  {github
                    ? 'Connect GitHub.com for issues and draft PRs. GitHub CLI uses the host credential store or a private file when no keyring is available.'
                    : key === 'claude'
                      ? 'Use your Claude subscription.'
                      : 'Use your ChatGPT subscription.'}
                </p>
                <button className="btn" disabled={locked} onClick={() => setActive(key)}>
                  Sign in to {r.name} <ArrowUpRight />
                </button>
              </>
            )}
          </section>
        )
      })}
      <p className="small">
        {active
          ? 'Keep this dialog open while you approve access. Closing it cancels a pending sign-in.'
          : githubOnly
            ? 'GitHub sign-in is optional. You can connect later from CLI sign-ins.'
            : docker
              ? 'Coding sessions stay in this workspace. Anyone allowed to run tasks here can use the connected account’s quota.'
              : 'Only connect the tools you plan to use. Tiny Dept. checks the subscription before each agent call.'}
      </p>
    </>
  )
}
