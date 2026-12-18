import Markdown from './Markdown'
import React, { useState } from 'react'
import { GitPullRequest, ArrowUpRight } from '@phosphor-icons/react'
import { useApp, api } from './common'

export function Shipping({ run: r, path, refresh }) {
  const { root, f, perform, busy, displayName } = useApp()
  const [description, setDescription] = useState(() => r.history.findLast((h) => !h.user)?.text || '')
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
          <label>
            PR description
            <textarea
              rows={7}
              value={description}
              maxLength={50000}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          {description && (
            <details className="entry">
              <summary>Preview PR description</summary>
              <Markdown>{description}</Markdown>
            </details>
          )}
          <button
            className="btn"
            disabled={busy || !description.trim()}
            onClick={() => {
              if (
                confirm(
                  'Push a branch and create a draft PR on ' + f.github + ' against ' + r.branch + '?',
                )
              )
                act('publish', { description })
            }}
          >
            <GitPullRequest />
            Create draft PR
          </button>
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
                    ? 'Approved in Foundry'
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
                Approval records this revision in Foundry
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
                          ' in Foundry' +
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
