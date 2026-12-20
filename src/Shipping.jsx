import { reviewProblem, draftText, sourceIssue, needsVideo } from './delivery'
import Markdown from './Markdown'
import React, { useState } from 'react'
import { GitPullRequest, ArrowUpRight } from '@phosphor-icons/react'
import { useApp, api } from './common'

export function DraftEditor({ r, gate, primary, disabled, submit }) {
  const { f, busy } = useApp()
  const issue = sourceIssue(r, f.github)
  const latest = r.evidence?.at(-1)?.id || null
  const [evidenceId, setId] = useState(latest)
  const [text, setText] = useState(() => draftText(r))
  const [close, setClose] = useState(false)
  const description = [text.trim(), issue && (close ? 'Closes ' : 'Refs ') + issue]
    .filter(Boolean)
    .join('\n\n')
  const stale = latest !== evidenceId
  const label = gate ? 'Approve and create draft PR' : 'Create draft PR'
  return (
    <section className="draftEditor">
      <label>
        PR description
        <textarea rows={6} maxLength={49000} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      {issue && r.originTicket?.kind === 'Linear' ? (
        <p>
          References{' '}
          <a className="link" href={issue} target="_blank" rel="noreferrer">
            {r.originTicket.identifier}
          </a>{' '}
          in Linear. Workflow changes follow your automation.
        </p>
      ) : (
        issue && (
          <label className="flex">
            <input type="checkbox" checked={close} onChange={(e) => setClose(e.target.checked)} />
            Close {issue} when merged
          </label>
        )
      )}
      <details className="entry">
        <summary>Preview PR description</summary>
        <Markdown>{description}</Markdown>
      </details>
      {stale && (
        <p className="warning">
          Evidence changed.{' '}
          <button
            className="link"
            onClick={() => {
              setText(draftText(r))
              setId(latest)
            }}
          >
            Replace draft with latest evidence
          </button>
        </p>
      )}
      {needsVideo(r) && (
        <p className="warning">
          Record a passing video with browser steps on this patch before publishing.
        </p>
      )}
      <button
        className={primary ? 'btn primary' : 'btn'}
        disabled={busy || disabled || !!reviewProblem(r) || !text.trim() || stale || needsVideo(r)}
        onClick={() => {
          if (
            confirm(
              (gate ? 'Approve this patch and allow Ship to push' : 'Push') +
                ' a branch and open a draft PR on ' +
                f.github +
                ' against ' +
                r.branch +
                '? You will review the PR separately.',
            )
          )
            submit({ description, evidenceId })
        }}
      >
        <GitPullRequest />
        {label}
      </button>
    </section>
  )
}
export function Shipping({ run: r, path, refresh }) {
  const { root, f, perform, busy, displayName } = useApp()
  const [proof, setProof] = useState('')
  const p = r.pull
  const owner = root.actor.owner
  const act = (action, extra = {}) =>
    perform(
      async () => {
        try {
          return await api(path, {
            action,
            expected: r.updated,
            head: p?.head,
            base: p?.base,
            merge: p?.merge,
            ...extra,
          })
        } finally {
          refresh()
        }
      },
      () => {},
    )
  if (r.shipping) return <p className="notice">Ship is opening the draft PR…</p>
  if (!r.pr)
    return (
      owner && (
        <details className="entry">
          <summary>Ship to GitHub</summary>
          <p>
            Push this patch to a new branch on {f.github} and open a draft against {r.branch}. You can
            approve it separately.
          </p>
          {r.shipError && <p className="warning">{r.shipError}</p>}
          <DraftEditor key={r.id} r={r} submit={(extra) => act('publish', extra)} />
        </details>
      )
    )
  const num = '#' + r.pr.split('/').at(-1)
  const open = p?.state === 'OPEN' && p.matches
  const merged = p?.state === 'MERGED' && p.matches
  const ready =
    p?.mergeState === 'CLEAN' &&
    p?.checks.every((c) => ['SUCCESS', 'SKIPPED', 'NEUTRAL'].includes(c.state)) &&
    !['CHANGES_REQUESTED', 'REVIEW_REQUIRED'].includes(p?.review)
  return (
    <section className="entry shipment">
      <div className="between wrap">
        <a href={r.pr} target="_blank" rel="noreferrer">
          <GitPullRequest /> GitHub PR {num} <ArrowUpRight />
        </a>
        {owner && (
          <button className="btn" disabled={busy} onClick={() => act('sync-pr')}>
            Refresh GitHub
          </button>
        )}
      </div>
      {r.shipError && <p className="warning">{r.shipError}</p>}
      {p && (
        <>
          <h3>
            {!p.matches
              ? 'Revision changed'
              : merged
                ? r.release
                  ? 'Released'
                  : 'Awaiting deployment'
                : !open
                  ? 'PR closed'
                  : r.approval
                    ? 'Approved in Tiny Dept.'
                    : 'Awaiting your approval'}
          </h3>
          <p>
            {p.draft && open ? 'Draft · ' : ''}
            {f.github} · {p.head.slice(0, 10)} → {r.branch}
          </p>
          {p.checks.map((c, i) => (
            <div key={i} className="between wrap small">
              <span>{c.name}</span>
              <span>{c.state}</span>
            </div>
          ))}
          {!p.matches && (
            <p className="warning">
              This PR no longer matches the published patch. Review changes on GitHub.
            </p>
          )}
          {r.approval && (
            <p>
              Approved by {displayName(r.approval.by, true)} · {new Date(r.approval.at).toLocaleString()}
            </p>
          )}
          {open && !r.approval && (
            <>
              <p>
                Approval records this revision in Tiny Dept.
                {p.draft ? ' and marks the draft ready for review' : ''}. GitHub reviews and merging are
                separate.
              </p>
              {owner && (
                <button
                  className="btn primary"
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        'Approve ' +
                          num +
                          ' at ' +
                          p.head.slice(0, 10) +
                          ' in Tiny Dept.' +
                          (p.draft ? ' and mark ready for review' : '') +
                          '? This will leave the PR unmerged.',
                      )
                    )
                      act('approve-pr')
                  }}
                >
                  {p.draft ? 'Approve and mark ready' : 'Approve PR'}
                </button>
              )}
            </>
          )}
          {open && r.approval && owner && (
            <>
              {!ready && (
                <p>
                  GitHub reports {p.review || p.mergeState}. Refresh after checks and required reviews
                  pass.
                </p>
              )}
              <button
                className="btn"
                disabled={busy || !ready}
                onClick={() => {
                  if (
                    confirm(
                      'Squash merge ' +
                        num +
                        ' into ' +
                        r.branch +
                        ' on ' +
                        f.github +
                        '? This changes the base branch and may deploy to production.',
                    )
                  )
                    act('merge-pr')
                }}
              >
                Squash and merge
              </button>
            </>
          )}
          {merged && !r.release && (
            <>
              <p>
                Merge {p.merge?.slice(0, 10)}. Refresh to check the GitHub production deployment. For
                external deployments, verify the production revision and attach evidence.
              </p>
              {owner && (
                <>
                  <label>
                    Deployment evidence
                    <textarea
                      value={proof}
                      rows={2}
                      maxLength={1000}
                      onChange={(e) => setProof(e.target.value)}
                      placeholder="Production deployment link or release log"
                    />
                  </label>
                  <button
                    className="btn"
                    disabled={busy || !proof.trim() || !p.merge}
                    onClick={() => {
                      if (confirm('Confirm that ' + p.merge.slice(0, 10) + ' is live in production?'))
                        act('confirm-release', { evidence: proof })
                    }}
                  >
                    Confirm production release
                  </button>
                </>
              )}
            </>
          )}
          {merged && r.release && (
            <p>
              Production · {r.release.commit.slice(0, 10)} · {r.release.evidence}. Record the observed
              result under Outcome and follow-up.
            </p>
          )}
          {r.hasProductionChecks && p.matches && (
            <>
              <h3>Production checks</h3>
              <p className="small">Compare HTML on the live site with the pre-release baseline.</p>
              {[r.baseline, r.production].map(
                (sample, i) =>
                  sample && (
                    <div key={i}>
                      <b>
                        {i ? 'After release' : 'Before release'} · {sample.passed}/
                        {sample.results.length} matched
                      </b>
                      {sample.results.map((c, j) => (
                        <div key={j} className="between wrap small">
                          <a href={c.url} target="_blank" rel="noreferrer">
                            {c.name}
                          </a>
                          <span>{c.passed ? 'Matched' : 'Missing or changed'}</span>
                        </div>
                      ))}
                    </div>
                  ),
              )}
              {owner && ((open && !r.baseline) || (merged && r.release)) && (
                <button className="btn" disabled={busy} onClick={() => act('check-production')}>
                  {r.release ? 'Check production and record outcome' : 'Capture baseline'}
                </button>
              )}
            </>
          )}
          <p className="small">Last checked {new Date(p.synced).toLocaleString()}</p>
        </>
      )}
    </section>
  )
}
