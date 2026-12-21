import React, { useEffect, useState } from 'react'
import { Check, Copy, ShieldCheck } from '@phosphor-icons/react'
import Appearance from './Appearance'

export async function access(path, body) {
  const response = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'X-Foundry': '1', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'error',
    cache: 'no-store',
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data)
    throw Error(data?.error || 'Could not connect. Check the server and try again.')
  return data
}

export function Passphrase({ change = false, cancel }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(event) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const { current, next, confirm } = form.elements
    if (next.value !== confirm.value) return setError('The passphrases do not match.')
    const phrase = next.value.normalize('NFC')
    if ([...phrase.trim()].length < 15 || [...phrase].length > 128)
      return setError('Use 15–128 characters. Extra spaces at the ends do not count toward the minimum.')
    setBusy(true)
    setError('')
    try {
      await access(change ? 'owner/change' : 'owner/claim', {
        passphrase: next.value,
        current: current?.value,
      })
      form.reset()
      location.replace(change ? '/settings' : '/')
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }
  return (
    <form className="ownerForm" onSubmit={save}>
      <p>Use 15–128 characters. Save your passphrase in a password manager. Keep it out of chat.</p>
      <input type="hidden" name="username" autoComplete="username" value="Owner" />
      {change && (
        <label>
          Current passphrase or owner key
          <input name="current" type="password" autoComplete="current-password" required />
        </label>
      )}
      <label>
        New passphrase
        <input name="next" type="password" autoComplete="new-password" required />
      </label>
      <label>
        Confirm passphrase
        <input name="confirm" type="password" autoComplete="new-password" required />
      </label>
      <p className="small">
        Saving replaces the previous owner credential and signs out other owner sessions. Team keys stay
        active.
      </p>
      {error && (
        <p role="alert" className="warning">
          {error}
        </p>
      )}
      <button className="btn primary" disabled={busy}>
        {busy ? 'Saving…' : 'Save passphrase'}
      </button>
      {cancel && (
        <button type="button" className="btn" disabled={busy} onClick={cancel}>
          Cancel
        </button>
      )}
    </form>
  )
}

export function ChangeOwnerAccess() {
  const [editing, edit] = useState(false)
  return (
    <section className="panel pad">
      <h3>Owner sign-in</h3>
      {editing ? (
        <Passphrase change cancel={() => edit(false)} />
      ) : (
        <button type="button" className="btn" onClick={() => edit(true)}>
          Set or change passphrase
        </button>
      )}
    </section>
  )
}

export function PairOwner() {
  const [state, update] = useState()
  const [error, fail] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, copy] = useState(false)
  useEffect(() => {
    let stopped = false,
      timer
    async function poll() {
      try {
        const data = await access('owner/pairing')
        if (stopped) return
        update(data)
        fail('')
        if (!data.expires) return
      } catch {
        if (stopped) return
        fail('Could not check pairing. Reconnecting…')
      }
      timer = setTimeout(poll, 2500)
    }
    poll()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [state?.code, state?.approved])
  async function request() {
    if (busy) return
    setBusy(true)
    fail('')
    copy(false)
    try {
      update(await access('owner/request', {}))
    } catch (e) {
      fail(e.message)
    } finally {
      setBusy(false)
    }
  }
  const code = state?.code?.replace(/(.{5})/, '$1-')
  const expires =
    state?.expires &&
    new Date(state.expires).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  return (
    <div className="loading ownerSetup">
      <section className="panel pad signin">
        <div className="between">
          <img src="/mark.svg" alt="" />
          <Appearance />
        </div>
        <div className="ownerLabel">
          <ShieldCheck /> Owner setup · {state?.approved ? '02' : '01'} / 02
        </div>
        {!state ? (
          <h1>Checking this server…</h1>
        ) : state.approved ? (
          <>
            <h1>Choose your passphrase</h1>
            <p role="status">Browser approved until {expires}. Only enter your passphrase here.</p>
            <Passphrase />
          </>
        ) : code ? (
          <>
            <h1>Pair this browser</h1>
            <p>Send this code to the agent setting up your server. Keep this page open.</p>
            <div className="pairCode">
              <code>{code}</code>
              <button
                className="btn"
                aria-label={copied ? 'Code copied' : 'Copy pairing code'}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(code)
                    copy(true)
                  } catch {
                    window.getSelection()?.selectAllChildren(document.querySelector('.pairCode code'))
                  }
                }}
              >
                {copied ? <Check /> : <Copy />}
              </button>
            </div>
            <p role="status">Waiting for approval · Code expires at {expires}</p>
            <details>
              <summary>Approving it yourself?</summary>
              <p>In the project directory on your VPS, run</p>
              <code className="ownerKey">npx tinydept deploy approve {code}</code>
            </details>
          </>
        ) : state.available ? (
          <>
            <h1>Pair this browser</h1>
            <p>
              Get a code for the agent installing Tiny Dept. on your server. Once approved, you’ll choose
              a passphrase privately here.
            </p>
            <button className="btn primary" disabled={busy} onClick={request}>
              Get pairing code
            </button>
          </>
        ) : (
          <>
            <h1>Pairing is closed</h1>
            <p>
              Sign in with your existing credential. To start a new pairing window, run{' '}
              <code>npx tinydept deploy pair</code> in the project on your VPS, then reload this page.
            </p>
          </>
        )}
        {error && (
          <p className="warning" role="alert">
            {error}
          </p>
        )}
        <a className="link" href="/">
          Back to sign-in
        </a>
      </section>
    </div>
  )
}
