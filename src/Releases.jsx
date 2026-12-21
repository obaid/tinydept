import React, { useEffect, useState } from 'react'
import { ArrowCircleUp, ArrowsClockwise, Copy } from '@phosphor-icons/react'
import { ago, api, Modal, useApp } from './common'

export function ReleaseButton({ notice = false }) {
  const {
    root: { release },
    open,
  } = useApp()
  if (!release || (notice && !release.available)) return null
  const label = notice ? 'Update available · v' + release.latest : 'Tiny Dept. v' + release.current
  return (
    <button
      className={notice ? 'releaseNotice' : 'releaseVersion'}
      aria-label={label}
      title={label + ' · View update details'}
      aria-haspopup="dialog"
      onClick={() => open('Updates')}
    >
      {notice ? (
        <>
          <ArrowCircleUp weight="fill" size={17} />
          <span>Update available</span>
        </>
      ) : (
        'v' + release.current
      )}
    </button>
  )
}

export function Updates() {
  const { root, refresh, notify } = useApp()
  const { current, latest, available, checkedAt, disabled, failed, checking, canCheck, update } =
    root.release
  const [busy, setBusy] = useState(false)
  const command = 'npx tinydept@' + latest
  const [request, setRequest] = useState(null)
  const [progress, setProgress] = useState('')
  const [failure, setFailure] = useState('')
  async function restart() {
    setFailure('')
    setProgress('Installing v' + latest + '…')
    try {
      const { id } = await api('releases/update', { version: latest })
      setRequest({ id, version: latest })
    } catch (err) {
      setFailure(err.message)
      setProgress('')
    }
  }
  useEffect(() => {
    if (!request) return
    let stopped = false,
      timer
    const deadline = Date.now() + 240000
    async function reconnect() {
      try {
        const res = await fetch('/api/project/identity', {
          headers: { 'X-Foundry': '1' },
          cache: 'no-store',
          signal: AbortSignal.timeout(4000),
        })
        if (!res.ok) throw Error()
        const status = await res.json()
        if (stopped) return
        if (status.id === request.id) {
          if (status.version === request.version) {
            window.location.reload()
            return
          }
          if (status.update?.error) {
            setFailure(status.update.error)
            setProgress('')
            setRequest(null)
            return
          }
        }
      } catch {
        if (!stopped) setProgress('Restarting Tiny Dept.…')
      }
      if (stopped) return
      if (Date.now() > deadline) {
        setFailure('Couldn’t confirm the restart. Check the original terminal, then refresh this page.')
        setProgress('')
        setRequest(null)
        return
      }
      timer = setTimeout(reconnect, 1000)
    }
    reconnect()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [request])

  async function check() {
    setBusy(true)
    try {
      await api('releases/check', {})
      await refresh()
    } catch {
      notify('Couldn’t reach Tiny Dept. Check your connection and try again.', true)
    } finally {
      setBusy(false)
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(command)
      notify('Update command copied')
    } catch {
      notify('Select the command to copy it manually.', true)
    }
  }
  return (
    <Modal title="Tiny Dept. updates" locked={!!progress}>
      <div className="releaseReadout">
        <img src="/mark.svg" alt="" width="38" />
        <div>
          <strong>Running v{current}</strong>
          <div role="status">
            {progress ||
              (disabled
                ? 'Update checks are off'
                : checking || busy
                  ? 'Checking npm…'
                  : available
                    ? 'Update available · v' + latest
                    : failed
                      ? 'Couldn’t check npm'
                      : latest === current
                        ? 'You’re up to date'
                        : 'Latest on npm · v' + latest)}
          </div>
        </div>
      </div>
      {failed && (
        <p>Tiny Dept. will retry automatically. {checkedAt && 'Showing the last successful check.'}</p>
      )}
      {!progress && (failure || update?.error) && (
        <p role="alert" className="warning">
          {failure || update.error}
        </p>
      )}
      {progress ? (
        <div className="releaseInstalling">
          <progress aria-label="Update in progress" />
          <small>Keep the terminal open. This page will reload when Tiny Dept. is ready.</small>
        </div>
      ) : (
        available &&
        (root.project && root.actor.local ? (
          <>
            {update && (
              <>
                <p>
                  Save unsent drafts first. Tiny Dept. will reload this page on the same port. Your
                  settings, run history and pending approvals stay in <code>.tinydept/</code>.
                </p>
                {update.blocked && update.blocked !== (failure || update.error) && (
                  <p className="warning">{update.blocked}</p>
                )}
                <button
                  className="btn primary"
                  disabled={!!update.phase || !!update.blocked || failed || busy || checking}
                  onClick={restart}
                >
                  <ArrowsClockwise className={update.phase ? 'spin' : ''} />{' '}
                  {update.phase ? 'Updating…' : 'Update and restart'}
                </button>
              </>
            )}
            <details className="releaseManual" open={!update}>
              <summary>Update from the terminal</summary>
              <p>
                Once work finishes, press <kbd>Ctrl+C</kbd> in the original terminal. Run this in the
                same project folder.
              </p>
              <div className="releaseCommand">
                <code>{command}</code>
                <button
                  className="icon"
                  aria-label="Copy update command"
                  title="Copy update command"
                  onClick={copy}
                >
                  <Copy size={17} />
                </button>
              </div>
            </details>
          </>
        ) : root.selfHosted && root.actor.owner ? (
          <p>
            After active work finishes, stop the service on the VPS and run <code>{command} deploy</code>{' '}
            in this checkout.{' '}
            <a
              className="link"
              href="/docs/self-hosting#update-or-stop-the-service"
              target="_blank"
              rel="noreferrer"
            >
              Update guide ↗
            </a>
          </p>
        ) : (
          <p>Ask the server owner to update Tiny Dept. and restart it after active work finishes.</p>
        ))
      )}
      {!disabled && !progress && (
        <div className="between wrap">
          <small>{checkedAt ? 'Last checked · ' + ago(checkedAt) : 'Checks npm automatically'}</small>
          {root.actor.owner && (
            <button
              className="btn"
              disabled={!canCheck || busy || !!update?.phase}
              onClick={check}
              title={canCheck ? 'Check npm for updates' : 'Checks are limited to once a minute'}
            >
              <ArrowsClockwise />
              Check now
            </button>
          )}
        </div>
      )}
    </Modal>
  )
}
