import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

// Only for Tiny Dept.'s own GitHub HTTPS operations. Leave global Git
// settings alone and preserve any existing helpers ahead of the CLI.
export const githubCredentials = ['-c', 'credential.https://github.com.helper=!gh auth git-credential']
const exec = promisify(execFile)
export async function gh(...args) {
  try {
    const { stdout } = await exec('gh', args, {
      timeout: 45000,
      maxBuffer: 2 * 1024 * 1024,
      env: { ...process.env, GH_HOST: 'github.com', GH_PROMPT_DISABLED: '1' },
    })
    return stdout.trim()
  } catch (e) {
    throw Error(
      'GitHub: ' + (e.stderr?.trim().slice(-400) || 'Check GitHub CLI sign-in and repository access.'),
    )
  }
}

export function event(r, text, by, details = {}) {
  const entry = { kind: 'github', step: r.step, at: Date.now(), by, text, ...details }
  ;(r.activity ??= []).push(entry)
}

function number(f, r) {
  const n = r.pr?.split('/').at(-1)
  if (
    !f.github ||
    !r.publishCommit ||
    !/^\d+$/.test(n) ||
    r.pr !== 'https://github.com/' + f.github + '/pull/' + n
  )
    throw Error('This run has no linked GitHub PR.')
  return n
}

export async function readPull(f, r) {
  const n = number(f, r)
  const fields =
    'state,isDraft,headRefOid,headRefName,baseRefName,baseRefOid,isCrossRepository,author,mergeCommit,mergedAt,mergeStateStatus,reviewDecision,statusCheckRollup'
  const p = JSON.parse(await gh('pr', 'view', n, '--repo', f.github, '--json', fields))
  const checks = (p.statusCheckRollup || []).map((c) => ({
    name: c.name || c.context,
    state: c.conclusion || c.status || c.state || 'UNKNOWN',
  }))
  const matches =
    !p.isCrossRepository &&
    p.headRefName === (r.publishBranch ?? 'foundry/' + r.id) &&
    p.headRefOid === r.publishCommit &&
    p.baseRefName === r.branch
  const next = {
    state: p.state,
    draft: p.isDraft,
    head: p.headRefOid,
    base: p.baseRefOid,
    author: p.author?.login,
    merge: p.mergeCommit?.oid,
    mergedAt: p.mergedAt,
    matches,
    review: p.reviewDecision,
    mergeState: p.mergeStateStatus,
    checks,
  }
  return next
}
export async function sync(f, r, by) {
  const n = number(f, r)
  const next = await readPull(f, r)
  const { matches } = next
  if (!matches || next.draft || (next.state === 'OPEN' && r.approval && r.approval.base !== next.base)) {
    if (r.approval) event(r, 'Approval invalidated by changes on GitHub', by)
    delete r.approval
  }
  const previous = r.pull
  r.pull = { ...next, synced: Date.now() }
  if (
    !previous ||
    previous.state !== next.state ||
    previous.draft !== next.draft ||
    previous.matches !== matches
  )
    event(
      r,
      'PR #' +
        n +
        ' · ' +
        (matches ? (next.draft && next.state === 'OPEN' ? 'Draft' : next.state) : 'Revision mismatch'),
      by,
      { head: next.head, merge: next.merge },
    )
  if (next.state === 'MERGED' && matches && next.merge && !r.release) {
    const url = 'repos/' + f.github + '/deployments?sha=' + next.merge + '&per_page=50'
    const deployments = JSON.parse(await gh('api', url))
    const d = deployments.find(
      (d) =>
        d.sha === next.merge &&
        d.environment?.toLowerCase() === 'production' &&
        d.transient_environment !== true,
    )
    if (d) {
      const [status] = JSON.parse(
        await gh('api', 'repos/' + f.github + '/deployments/' + d.id + '/statuses?per_page=1'),
      )
      if (status?.state === 'success')
        markReleased(r, 'GitHub deployment ' + d.id, by, status.created_at)
    }
  }
  return r.pull
}
function markReleased(r, evidence, by, date) {
  r.release = { commit: r.pull.merge, evidence, by, at: Date.now(), deployedAt: date }
  event(r, 'Production release confirmed · ' + evidence, by, { merge: r.pull.merge })
}
export async function changePr(f, r, action, body, by) {
  const n = number(f, r)
  const p = await sync(f, r, by)
  if (action === 'sync-pr') return
  if (!p.matches || body.head !== p.head)
    throw Error('The GitHub PR changed. Check the branch and commit before continuing.')
  if (action === 'confirm-release') {
    if (p.state !== 'MERGED' || !p.merge || p.merge !== body.merge || r.release)
      throw Error('Check the merged revision and release status.')
    const evidence = body.evidence?.trim()
    if (!evidence || evidence.length > 1000)
      throw Error('Provide deployment evidence for this revision.')
    markReleased(r, evidence, by)
    return
  }
  if (p.state !== 'OPEN' || body.base !== p.base)
    throw Error('PR or base changed. Refresh and review the latest revision.')
  if (action === 'approve-pr') {
    if (r.approval) throw Error('Already approved.')
    if (p.draft) await gh('pr', 'ready', n, '--repo', f.github)
    const current = await sync(f, r, by)
    if (current.draft || !current.matches || current.state !== 'OPEN' || current.base !== p.base)
      throw Error('PR changed while marking ready. Review again.')
    r.approval = { by, at: Date.now(), head: p.head, base: p.base }
    event(r, 'Dashboard approval · PR #' + n + ' · ' + by, by, { head: p.head, base: p.base })
  } else if (action === 'merge-pr') {
    if (!r.approval || r.approval.head !== p.head || r.approval.base !== p.base || p.draft)
      throw Error('Approve the current PR first.')
    if (
      p.mergeState !== 'CLEAN' ||
      ['CHANGES_REQUESTED', 'REVIEW_REQUIRED'].includes(p.review) ||
      p.checks.some((c) => !['SUCCESS', 'SKIPPED', 'NEUTRAL'].includes(c.state))
    )
      throw Error('Resolve pending checks, required reviews or merge conflicts on GitHub first.')
    const answer = JSON.parse(
      await gh(
        'api',
        '--method',
        'PUT',
        'repos/' + f.github + '/pulls/' + n + '/merge',
        '-f',
        'sha=' + p.head,
        '-f',
        'merge_method=squash',
      ),
    )
    if (!answer.merged) throw Error('GitHub did not confirm the merge. Refresh the PR.')
    event(r, 'Squash merged PR #' + n, by, { merge: answer.sha })
    await sync(f, r, by)
  } else throw Error('Unknown PR action.')
}
