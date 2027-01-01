import { SuiteResults } from './TestSuites'
import { verificationEnvironments } from './groups.js'
import React, { useEffect, useState, useMemo } from 'react'
import { Code, DownloadSimple, ArrowLeft, ArrowRight } from '@phosphor-icons/react'
import { filesFromPatch } from './diff'
import { group } from './groups'
import { latestChecks, verificationHold } from './delivery'
import { Media } from './Preview'
import AgentAvatar from './AgentAvatar'
import Markdown from './Markdown'
import { api, Select, useApp } from './common'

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

export function ChangeReview({ path, number, repo, inline = false }) {
  const [patch, setPatch] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [selected, choose] = useState(0)
  const [expanded, show] = useState(inline)
  const files = useMemo(() => filesFromPatch(patch), [patch])
  useEffect(() => {
    if (!expanded || patch !== null) return
    let active = true
    setLoading(true)
    setError('')
    api(path + '/patch' + (repo && repo !== 'primary' ? '?repo=' + encodeURIComponent(repo) : ''))
      .then((data) => {
        if (active) setPatch(data)
      })
      .catch((e) => {
        if (!active) return
        setError(e.message)
        if (!inline) show(false)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [expanded, patch, path, repo, inline])
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([patch], { type: 'text/plain' }))
    a.download = 'tinydept-' + number + (repo ? '-' + repo : '') + '.patch'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <section className="changeReview">
      <div className="between wrap">
        {inline ? (
          <strong>{patch === null && !error ? 'Loading changes…' : 'Primary changes'}</strong>
        ) : (
          <button
            className="btn"
            disabled={loading}
            aria-expanded={expanded}
            onClick={() => show(!expanded)}
          >
            <Code />
            {expanded ? 'Hide changes' : loading ? 'Loading changes…' : 'Review changes'}
            {repo && ' · ' + repo}
          </button>
        )}
        {expanded && patch !== null && (
          <button className="link" onClick={download}>
            <DownloadSimple />
            Download patch
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {expanded &&
        patch !== null &&
        (files.length ? (
          <div className="diffBrowser">
            <div className="fileMenu">
              <b>
                {files.length} {files.length === 1 ? 'file' : 'files'} changed
              </b>
              <Select label="Changed file" value={selected} onChange={(value) => choose(Number(value))}>
                {files.map((file, i) => (
                  <option key={i} value={i}>
                    {i + 1}. {file.name}
                  </option>
                ))}
              </Select>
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

function LayoutComparison({ run, before, after, widths }) {
  const { f } = useApp()
  const [selected, select] = useState(widths[0])
  const [open, toggle] = useState(false)
  const base = f.id + '/runs/' + run.id + '/preview/'
  return (
    <details className="layoutComparison" onToggle={(e) => toggle(e.currentTarget.open)}>
      <summary>
        Compare {widths.length} corrected {widths.length === 1 ? 'width' : 'widths'} · {before.by}
      </summary>
      {open && (
        <>
          <div className="widthChips">
            {widths.map((w) => (
              <button type="button" key={w} aria-pressed={selected === w} onClick={() => select(w)}>
                {w}px
              </button>
            ))}
          </div>
          <p>
            Original finding · {before.widths.find((w) => w.width === selected).problem}. Select an image
            to inspect it at full size.
          </p>
          <div className="layoutFrames">
            {[before, after].map((item, i) => {
              const label = (i ? 'After' : 'Before') + ' · ' + selected + 'px · ' + item.tree.slice(0, 8)
              return (
                <figure key={item.id + selected}>
                  <figcaption>{label}</figcaption>
                  <Media path={base + item.id + '-' + selected + '.png'} alt={label} />
                </figure>
              )
            })}
          </div>
        </>
      )}
    </details>
  )
}
function Corrections({ run, checks }) {
  return checks
    .filter((e) => !e.error && e.widths?.length)
    .map((after) => {
      const before = run.evidence?.findLast(
        (e) =>
          e.stage === after.stage &&
          e.tree !== after.tree &&
          e.plan.path === after.plan.path &&
          e.plan.steps === after.plan.steps &&
          e.widths?.some((w) => w.frame && w.problem),
      )
      if (!before) return null
      const widths = before.widths
        .filter(
          (w) =>
            w.frame &&
            w.problem &&
            after.widths.some((row) => row.frame && !row.problem && row.width === w.width),
        )
        .map((w) => w.width)
      return widths.length ? (
        <LayoutComparison key={after.id} run={run} before={before} after={after} widths={widths} />
      ) : null
    })
}

export function VerificationReport({ run: r }) {
  const plan = r.plan
  const current = r.review?.tree === r.previewTree ? r.review : null
  const tests = r.checks?.at(-1)
  const tested = tests && tests.tree === r.previewTree
  const checks = latestChecks(r)
  if (!plan && !tests && !checks.length && !r.suiteRuns?.length) return null
  const failed =
    !!r.suiteGate ||
    !!current?.blockers.length ||
    (tested && tests.exit !== 0) ||
    checks.some((item) => item.error)
  const phase =
    verificationHold(r) ||
    (failed
      ? 'Changes needed'
      : current
        ? r.status === 'Waiting' && r.reviewGate && !r.questions?.length
          ? 'Ready for approval'
          : 'Review complete'
        : tested
          ? 'Review in progress'
          : r.suiteRuns?.length
            ? 'Verification results'
            : 'Verification plan')
  return (
    <section className="proofBoard" aria-label="Verification summary">
      <div className="between wrap">
        <h3>{phase}</h3>
        <small>
          {r.previewTree?.slice(0, 10)}
          {r.corrections
            ? ' · ' + r.corrections + ' automatic ' + (r.corrections === 1 ? 'revision' : 'revisions')
            : ''}
        </small>
      </div>
      {current && (
        <p>
          {current.results.filter((x) => x.status === 'pass').length} of {current.results.length}{' '}
          criteria passed{tested && tests.exit === 0 ? ' · Tests passed' : ''}
          {checks
            .filter((e) => !e.error && e.widths?.length)
            .map((e) => (
              <span key={e.id}>
                {' '}
                · {e.widths.filter((w) => !w.problem).length}/{e.widths.length} widths
              </span>
            ))}
        </p>
      )}
      <Corrections run={r} checks={checks} />
      {r.reviews
        ?.filter((d) => d.handoff)
        .map((d, i) => (
          <details key={d.at}>
            <summary>
              {d.handoff.from} → {d.handoff.to} · Revision {i + 1} · {d.tree.slice(0, 8)}
            </summary>
            <ul>
              {d.blockers.map((s, j) => (
                <li key={j}>{s}</li>
              ))}
            </ul>
          </details>
        ))}
      {current?.blockers.length > 0 && (
        <div role="alert" className="warning">
          <b>Blocking findings</b>
          <ul>
            {current.blockers.map((text, i) => (
              <li key={i}>{text}</li>
            ))}
          </ul>
        </div>
      )}
      {r.rework && !current && (
        <details>
          <summary>{r.reviewGate ? 'Recheck requested' : 'Sent back to implementation'}</summary>
          <pre>{r.rework}</pre>
        </details>
      )}
      <div className="proofList">
        {plan?.criteria.map(({ criterion, check, via, widths }, i) => {
          const result = current?.results.find((x) => x.id === i + 1)
          return (
            <details key={i} open={result && result.status !== 'pass' ? true : undefined}>
              <summary>
                <span className="proofFlag" data-state={result?.status}>
                  {result?.status || 'Planned'}
                </span>
                {criterion}
              </summary>
              <p>
                {via && (
                  <strong>
                    {{ browser: 'Browser', tests: 'Tests', inspection: 'Code review' }[via]} ·{' '}
                  </strong>
                )}
                {check}
              </p>
              {!!widths?.length && <p>Required widths · {widths.join(', ')} px</p>}
              {result && <p>{result.evidence}</p>}
            </details>
          )
        })}
      </div>
      <SuiteResults run={r} />
      <div className="proofList">
        {tests ? (
          <details open={tested && tests.exit !== 0 ? true : undefined}>
            <summary>
              <span
                className="proofFlag"
                data-state={tested ? (tests.exit === 0 ? 'pass' : 'fail') : ''}
              >
                {!tested ? 'Previous' : tests.exit === 0 ? 'Passed' : 'Failed'}
              </span>
              {verificationEnvironments[tests.environment || 'runner']} · {tests.command} · Exit{' '}
              {tests.exit} · {(tests.duration / 1000).toFixed(1)}s
            </summary>
            <p>
              {tests.image} · {tests.tree.slice(0, 10)} · {new Date(tests.at).toLocaleString()}
            </p>
            <pre>{tests.output || 'No console output'}</pre>
          </details>
        ) : (
          <p>
            {r.config.verification?.command
              ? 'Required test · ' + r.config.verification.command
              : r.suiteRuns?.length
                ? null
                : 'No required test run'}
          </p>
        )}
        {checks.length ? (
          checks.map((item) => (
            <details key={item.id}>
              <summary>
                <span
                  className="proofFlag"
                  data-state={item.error ? 'fail' : item.plan.steps ? 'pass' : ''}
                >
                  {item.error ? 'Failed' : item.plan.steps ? 'Passed' : 'Captured'}
                </span>
                {item.stage} · {verificationEnvironments[item.environment || 'runner']} ·{' '}
                {item.plan.mobile ? '390px' : 'Desktop'} · {item.plan.video ? 'Video' : 'Screenshot'}
              </summary>
              <p>{new Date(item.at).toLocaleString()}</p>
              {item.error && <p>{item.error}</p>}
              {!!item.widths?.length && (
                <p>
                  Layout ·{' '}
                  {item.widths.map((w) => w.width + 'px ' + (w.problem ? 'failed' : '✓')).join(' · ')}
                </p>
              )}
              <pre>{item.plan.path + '\n' + item.plan.steps}</pre>
            </details>
          ))
        ) : (
          <p>{plan?.browser ? 'Browser steps pending' : 'No browser evidence for this revision'}</p>
        )}
        {plan?.browser && (
          <details>
            <summary>Generated browser plan</summary>
            <pre>{plan.browser.path + '\n' + plan.browser.steps}</pre>
          </details>
        )}
      </div>
      {current?.risks.length > 0 && (
        <div>
          <b>Remaining risks</b>
          <ul>
            {current.risks.map((text, i) => (
              <li key={i}>{text}</li>
            ))}
          </ul>
        </div>
      )}
      {r.checks?.length > 1 && (
        <details>
          <summary>Previous checks ({r.checks.length - 1})</summary>
          {r.checks.slice(0, -1).map((t) => (
            <details key={t.at}>
              <summary>
                {t.tree.slice(0, 10)} · {t.command} · Exit {t.exit}
              </summary>
              <pre>{t.output}</pre>
            </details>
          ))}
        </details>
      )}
      {!!r.reviews?.some((x) => x !== r.review && x.at !== current?.at && x.blockers.length > 0) && (
        <details>
          <summary>Earlier findings</summary>
          {r.reviews
            .filter((x) => x.at !== current?.at && x.blockers.length)
            .map((x) => (
              <div key={x.at}>
                <strong>{x.tree.slice(0, 10)}</strong>
                <ul>
                  {x.blockers.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
              </div>
            ))}
        </details>
      )}
    </section>
  )
}
