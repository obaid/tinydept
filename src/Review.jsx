import React, { useState, useMemo } from 'react'
import { Code, DownloadSimple, ArrowLeft, ArrowRight } from '@phosphor-icons/react'
import { filesFromPatch } from './diff'
import { group } from './groups'
import AgentAvatar from './AgentAvatar'
import Markdown from './Markdown'
import { api } from './common'

export function Findings({ run }) {
  const reports = group(run)
    .map((step) => run.history.findLast((h) => h.step === step && !h.user && !h.paused))
    .filter(Boolean)
  if (!reports.length) return null
  return (
    <div className="findings">
      {reports.map((report) => {
        const agent = run.config.agents[report.step]
        const excerpt = report.text
          ?.split('\n')
          .map((line) => line.trim())
          .find((line) => line.length > 18 && !/^[#|>]/.test(line))
        return (
          <details key={report.step}>
            <summary>
              <AgentAvatar name={agent.name} size={22} />
              <b>
                {agent.name} · {agent.stage}
              </b>
              {excerpt && (
                <span>
                  {excerpt.replace(/[*\x60]/g, '').slice(0, 220)}
                  {excerpt.length > 220 ? '…' : ''}
                </span>
              )}
            </summary>
            <Markdown>{report.text}</Markdown>
          </details>
        )
      })}
    </div>
  )
}

const pageSize = 200
function FileDiff({ file }) {
  const [page, setPage] = useState(0)
  const start = page * pageSize
  const pages = Math.ceil(file.lines.length / pageSize)
  return (
    <section className="fileDiff">
      <b>{file.name}</b>
      <div className="diffStat">
        {file.mode} ·{' '}
        {file.binary ? (
          'Binary file'
        ) : (
          <>
            <span>+{file.added}</span> <span>−{file.removed}</span>
          </>
        )}
      </div>
      {file.binary ? (
        <p>Download the patch to inspect binary data.</p>
      ) : (
        <>
          {pages > 1 && (
            <div className="between">
              <button
                className="btn"
                aria-label="Previous lines"
                disabled={!page}
                onClick={() => setPage(page - 1)}
              >
                <ArrowLeft />
              </button>
              <small aria-live="polite">
                Lines {start + 1}–{Math.min(start + pageSize, file.lines.length)} of {file.lines.length}
              </small>
              <button
                className="btn"
                aria-label="Next lines"
                disabled={page + 1 >= pages}
                onClick={() => setPage(page + 1)}
              >
                <ArrowRight />
              </button>
            </div>
          )}
          <pre key={page} tabIndex={0} aria-label="File changes">
            {file.lines.slice(start, start + pageSize).map((line, i) => (
              <span
                key={i}
                className={
                  line.startsWith('@@')
                    ? 'hunk'
                    : line.startsWith('+')
                      ? 'addition'
                      : line.startsWith('-')
                        ? 'deletion'
                        : ''
                }
              >
                {line}
                {'\n'}
              </span>
            ))}
          </pre>
        </>
      )}
    </section>
  )
}

export function ChangeReview({ path, number }) {
  const [patch, setPatch] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [selected, choose] = useState(0)
  const [expanded, show] = useState(false)
  const files = useMemo(() => filesFromPatch(patch), [patch])
  async function toggle() {
    if (patch !== null) return show(!expanded)
    setLoading(true)
    setError('')
    try {
      setPatch(await api(path + '/patch'))
      show(true)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([patch], { type: 'text/plain' }))
    a.download = 'foundry-' + number + '.patch'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <section className="changeReview">
      <div className="between wrap">
        <button className="btn" disabled={loading} aria-expanded={expanded} onClick={toggle}>
          <Code />
          {expanded ? 'Hide changes' : loading ? 'Loading changes…' : 'Review changes'}
        </button>
        {expanded && (
          <button className="link" onClick={download}>
            <DownloadSimple />
            Download patch
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {expanded &&
        (files.length ? (
          <div className="diffBrowser">
            <div className="fileMenu">
              <b>
                {files.length} {files.length === 1 ? 'file' : 'files'} changed
              </b>
              <select
                aria-label="Changed file"
                value={selected}
                onChange={(e) => choose(+e.target.value)}
              >
                {files.map((file, i) => (
                  <option key={i} value={i}>
                    {i + 1}. {file.name}
                  </option>
                ))}
              </select>
              <nav aria-label="Changed files">
                {files.map((file, i) => (
                  <button
                    key={i}
                    title={file.name}
                    aria-current={selected === i ? 'true' : undefined}
                    onClick={() => choose(i)}
                  >
                    {file.name}
                  </button>
                ))}
              </nav>
            </div>
            <FileDiff key={selected} file={files[selected]} />
          </div>
        ) : (
          <p>No file changes in this patch.</p>
        ))}
    </section>
  )
}
