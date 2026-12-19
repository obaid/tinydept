import React, { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Copy, SpinnerGap, TerminalWindow } from '@phosphor-icons/react'
import { api, useApp } from './common'

function Challenge({ provider, stop }) {
  const { f, notify, refresh } = useApp()
  const [prompt, update] = useState({ state: 'starting' })
  const [sending, send] = useState(false)
  const endpoint = useRef()
  const claude = provider === 'claude'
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
              : 'Enter this device code on OpenAI’s page. Only use a code for a sign-in you started here.'}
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
            {claude ? 'Open Claude' : 'Open OpenAI'} <ArrowUpRight />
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
              <SpinnerGap className="spin" /> Waiting for ChatGPT approval…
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

export function Signins() {
  const { root, f, busy, perform } = useApp()
  const [active, setActive] = useState(null)
  const workspace = root.workspaces.find((w) => w.id === f.workspace)
  const docker = workspace?.isolated
  return (
    <>
      <div className="between">
        <div className="signInContext">
          <h3>{workspace?.name}</h3>
          <span className="small">{docker ? 'Isolated Docker profile' : 'Local machine'}</span>
        </div>
        {!active && (
          <button
            className="btn"
            disabled={busy}
            onClick={() =>
              perform(
                () => api('runners?workspace=' + f.workspace),
                () => {},
                'Sign-ins refreshed',
              )
            }
          >
            {busy ? 'Checking…' : 'Check again'}
          </button>
        )}
      </div>
      {Object.entries(root.runners).map(([key, r]) =>
        active && active !== key ? null : (
          <section className="panel pad signIn" key={key}>
            <div className="between">
              <b>
                <TerminalWindow size={19} /> {r.name}
              </b>
              <span className={'status ' + (r.ready ? 'Completed' : 'Waiting')}>
                {r.ready ? 'Signed in' : active ? 'Sign-in' : 'Setup needed'}
              </span>
            </div>
            {active ? (
              <Challenge provider={key} stop={() => setActive(null)} />
            ) : r.ready ? (
              <p>
                Using {r.account}
                {docker ? ' in this workspace’s Docker profile.' : ' on this machine.'}
              </p>
            ) : !root.actor.owner ? (
              <p>Ask the runner owner to connect this CLI.</p>
            ) : r.message !== 'Account login required' ? (
              <p className="warning">{r.message}</p>
            ) : (
              <>
                <p>
                  {key === 'claude'
                    ? 'Start Claude Code’s own sign-in with your Claude subscription.'
                    : 'Connect Codex with ChatGPT using device authorization.'}
                </p>
                <button className="btn" disabled={busy} onClick={() => setActive(key)}>
                  {key === 'claude' ? 'Sign in to Claude Code' : 'Sign in to Codex'} <ArrowUpRight />
                </button>
              </>
            )}
          </section>
        ),
      )}
      <p>
        {active
          ? 'Keep this dialog open while you approve access. Closing it cancels a pending sign-in.'
          : docker
            ? 'Each CLI saves its login in this workspace. Anyone allowed to run tasks here can use the connected account’s quota.'
            : 'The CLI saves its login on this machine. Tiny Dept. checks the subscription before every call.'}
      </p>
    </>
  )
}
