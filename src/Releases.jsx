import React, { useState } from 'react'
import { ArrowCircleUp, ArrowsClockwise, Copy } from '@phosphor-icons/react'
import { ago, api, Modal, useApp } from './common'

export function ReleaseButton({ notice = false }) {
  const {
    root: { release },
    open,
  } = useApp()
  if (!release || (notice && !release.available)) return null
  const label = notice ? 'Update available · v' + release.latest : 'Foundry v' + release.current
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
  const { current, latest, available, checkedAt, disabled, failed, checking, canCheck } = root.release
  const [busy, setBusy] = useState(false)
  const command = 'npx @obaidahmed/foundry@' + latest
  async function check() {
    setBusy(true)
    try {
      await api('releases/check', {})
      await refresh()
    } catch {
      notify('Couldn’t reach Foundry. Check your connection and try again.', true)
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
    <Modal title="Foundry updates">
      <div className="releaseReadout">
        <img src="/mark.svg" alt="" width="38" />
        <div>
          <strong>Running v{current}</strong>
          <div role="status">
            {disabled
              ? 'Update checks are off'
              : checking || busy
                ? 'Checking npm…'
                : available
                  ? 'Update available · v' + latest
                  : failed
                    ? 'Couldn’t check npm'
                    : latest === current
                      ? 'You’re up to date'
                      : 'Latest on npm · v' + latest}
          </div>
        </div>
      </div>
      {failed && (
        <p>Foundry will retry automatically. {checkedAt && 'Showing the last successful check.'}</p>
      )}
      {available &&
        (root.project ? (
          <>
            <p>
              Wait for active work to finish. Stop Foundry with <kbd>Ctrl+C</kbd> in the terminal that
              started it, then run this in the same project folder.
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
            <p>
              Running the command while Foundry is still open reuses this server. Your settings and run
              history stay in <code>.factory/</code>.
            </p>
          </>
        ) : (
          <p>Ask the server owner to update Foundry and restart it after active work finishes.</p>
        ))}
      {!disabled && (
        <div className="between wrap">
          <small>{checkedAt ? 'Last checked · ' + ago(checkedAt) : 'Checks npm automatically'}</small>
          {root.actor.owner && (
            <button
              className="btn"
              disabled={!canCheck || busy}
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
