import { suiteFailures, suiteSummary } from './suites.js'
import { groups } from './groups.js'

export function beforeShip(r) {
  if (
    r.questions?.length ||
    r.benchmark ||
    r.status !== 'Waiting' ||
    r.intake ||
    !r.branch ||
    r.linkedChanges ||
    !r.hasPatch
  )
    return false
  const plan = groups(r)
  const final = plan.at(-1)
  if (plan.at(-2)?.[0] !== r.step || final.length !== 1) return false
  const agent = r.config.agents[final[0]]
  return agent.stage === 'Ship' && !agent.write && !agent.gate
}
export const needsPr = (r) =>
  !!r.pr && !r.approval && (!r.pull || (r.pull.state === 'OPEN' && r.pull.matches))
export const needsApproval = (r) => r.status === 'Waiting' || needsPr(r)

export const needsAttention = (r) =>
  needsApproval(r) || r.status === 'Blocked' || r.status === 'Failed' || !!r.shipError

export function matchesRun(r, query) {
  const q = query.trim().toLowerCase()
  const number = q.match(/^(?:run\s*#?\s*|#)(\d+)$/)
  if (number) return r.number === Number(number[1])
  return [r.title, r.number, r.source, r.pr, ...(r.agentNames || []), ...(r.stages || [])]
    .join(' ')
    .toLowerCase()
    .includes(q)
}

export const replayable = (r) =>
  r.status === 'Completed' &&
  !r.benchmark &&
  !r.reviewOnly &&
  !r.knowledge?.managed &&
  !r.scopedRepositories &&
  !!r.base

// Approval is a human event. The first checkout or stage permanently pins the run.
export function canSchedule(r) {
  return (
    !r.benchmark &&
    !r.base &&
    !r.worktree &&
    !r.started &&
    !r.firstStarted &&
    r.history?.every((h) => h.user && h.approvedGroup === 'Intake') &&
    ((r.status === 'Waiting' && r.intake) || (r.status === 'Blocked' && r.blockedFrom === 'Queued'))
  )
}

// Match explicit issue dependencies, never arbitrary mentions or factory run numbers.
export function issueDependencies(f, r) {
  if (!r.intake || !r.githubIssue || !f.github) return []
  const result = new Map()
  for (const [, line] of r.prompt.matchAll(
    /^\s*(?:[-*]\s+)?(?:depends on|blocked by)\s*:?\s*([^\n]+)/gim,
  )) {
    let rest = line
    while (rest) {
      const match = rest.match(
        /^(?:https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/issues\/|(?:([\w.-]+\/[\w.-]+))?#)([1-9]\d*)(?=$|[\s,.;])/i,
      )
      if (!match) break
      const repo = (match[1] || match[2] || r.githubIssue.split('#')[0]).toLowerCase()
      const issue = repo + '#' + match[3]
      const targets = f.runs.filter(
        (a) => a.githubIssue?.toLowerCase() === issue && a.id !== r.id && !a.benchmark,
      )
      const parent = targets.length === 1 && targets[0]
      const reason =
        repo !== f.github.toLowerCase()
          ? 'Different repository'
          : !targets.length
            ? 'No matching run'
            : !parent
              ? 'Multiple matching runs'
              : parent.intake
                ? 'Approve its intake first'
                : parent.status === 'Cancelled'
                  ? 'Run cancelled'
                  : ''
      result.set(issue, { issue, reason, run: reason ? null : parent.number })
      rest = rest.slice(match[0].length).replace(/^\s*(?:[,;]\s*)?(?:and\s+)?/i, '')
    }
  }
  return [...result.values()]
}

export function deliveryStatus(r) {
  if (r.release) return 'Released'
  if (r.pull?.state === 'CLOSED') return 'Closed without merge'
  if (r.pull && !r.pull.matches) return 'PR changed'
  if (r.pull?.state === 'MERGED') return 'Merged'
  if (r.pr)
    return r.approval
      ? 'Approved · awaiting merge'
      : r.pull?.draft === false
        ? 'Awaiting approval'
        : 'Draft awaiting approval'
  if (r.shipping) return 'Publishing draft'
  if (r.shipError) return 'Publishing failed'
  return r.linkedChanges ? 'Repository patches' : r.hasPatch ? 'Local patch' : ''
}

export const currentChecks = (r) =>
  (r.evidence || []).filter((e) => r.previewTree && e.tree === r.previewTree)

// Only the target of a failed generated action can be corrected. Keep the
// original expectations, data, viewport, video requirement and team checks.
export function failedTarget(r) {
  const plan = r.plan?.browser
  if (!plan || !r.reviewGate || !r.config.verification?.browser) return
  const lead = r.config.agents[r.step]
  if (lead?.visual) return
  const proof = currentChecks(r).findLast((e) => e.stage === lead?.stage)
  if (!proof || proof.plan.steps !== plan.steps) return
  const failed = proof.error?.match(/^Step (\d+) failed · /)
  if (!failed) return
  const index = Number(failed[1]) - 1
  const step = plan.steps.split('\n')[index]?.trim()
  const target = step?.match(/^(click-css|focus-css) (.+)$/)
  if (target) return { index, command: target[1], selector: target[2], evidence: proof.id }
}
// Repeated attempts remain playable in Visual evidence. Summarize a given
// interaction once, keeping separate plans and viewport sizes distinct.
export function latestChecks(r) {
  const byPlan = new Map()
  for (const item of currentChecks(r)) {
    const { path, mobile, steps, video, responsive } = item.plan
    // The new run of a stage supersedes its failed generated attempt, even
    // after correcting a selector. Keep other distinct passing plans.
    if (item.stage !== 'Manual review') {
      for (const [key, previous] of byPlan)
        if (previous.error && previous.stage === item.stage) byPlan.delete(key)
    }
    const key = JSON.stringify([
      item.stage,
      path,
      !!mobile,
      steps,
      !!video,
      !!responsive,
      item.plan.widths,
    ])
    byPlan.delete(key)
    byPlan.set(key, item)
  }
  return [...byPlan.values()]
}
export function needsVideo(r) {
  if (!r.config.requireVideo || !r.hasPatch) return false
  const latest = currentChecks(r).findLast((e) => e.plan.video && e.plan.steps.trim())
  return !latest || !!latest.error
}
export function proofLines(r) {
  return latestChecks(r)
    .slice(-6)
    .map((e) => {
      const origin = e.stage === 'Manual review' ? 'Reviewer' : 'Agent · ' + e.by + ' / ' + e.stage
      return (
        '- ' +
        origin +
        ' · ' +
        (e.plan.mobile ? '390px' : 'Desktop') +
        ' · ' +
        (e.plan.video ? 'video and screenshot' : 'screenshot') +
        ' · ' +
        (e.error ? 'FAILED · ' + e.error : e.plan.steps ? 'Passed' : 'Capture only') +
        ' · ' +
        e.plan.path +
        (e.faults?.length
          ? ' · Simulated local failures: ' +
            e.faults.map((f) => 'step ' + f.step + ' ' + f.method + ' → ' + f.status).join(', ')
          : '') +
        (e.widths?.length
          ? ' · Widths: ' + e.widths.map((w) => w.width + 'px ' + (w.problem || 'OK')).join(', ')
          : '') +
        (e.plan.steps ? '\n  ' + e.plan.steps.split('\n').join(' → ') : '')
      )
    })
}
export function sourceIssue(r, github) {
  const ticket = r.originTicket
  if (
    ticket?.kind === 'Linear' &&
    /^https:\/\/linear\.app\/[\w-]+\/issue\/[\w-]+(?:\/[\w%.-]+)?$/.test(ticket.url)
  )
    return ticket.url
  const [repo, number] = r.githubIssue?.split('#') || []
  return repo?.toLowerCase() === github?.toLowerCase() && /^[1-9]\d*$/.test(number) ? '#' + number : ''
}
export function draftText(r) {
  const checks = [...suiteSummary(r).map((line) => '- ' + line), ...proofLines(r)]
  const test = r.checks?.at(-1)
  if (test && test.tree === r.previewTree)
    checks.unshift(
      '- Required tests · ' +
        test.command +
        ' · exit ' +
        test.exit +
        ' · tree ' +
        test.tree.slice(0, 10),
    )
  const report = r.history.findLast((h) => !h.user && r.config.agents[h.step]?.stage === 'Ship')?.text
  const summary =
    report
      ?.replace(
        /^\s*(?:#{1,6}\s*|\*\*)?(?:pull request|(?:pr\s+)?title|pr\s+title)\s*[:\u2014-][^\n]*(?:\n|$)/i,
        '',
      )
      .replace(/^\s*#\s+[^\n]+\n+/, '')
      .trim() || r.title.replace(/^GitHub #\d+ · /, '')
  return [
    ...(r.review && r.review.tree === r.previewTree && !report
      ? [
          summary,
          '## Acceptance criteria',
          ...r.review.results.map(
            ({ id, status }) =>
              '- ' + status + ' · ' + (r.plan?.criteria[id - 1]?.criterion || 'Criterion ' + id),
          ),
          ...(r.review.risks.length
            ? ['## Review notes', ...[...new Set(r.review.risks)].map((t) => '- ' + t)]
            : []),
        ]
      : [summary]),
    '## Verification',
    ...(checks.length ? checks : ['No browser checks recorded for this revision.']),
    'CI status is tracked separately on GitHub.',
  ]
    .join('\n\n')
    .replace(
      /\b(?:fix(?:es|ed)?|clos(?:e|es|ed)|resolv(?:e|es|ed))\b(?=\s*:?\s*(?:[\w.-]+\/[\w.-]+)?#\d+|\s*:?\s*https:\/\/github\.com\/)/gi,
      'Refs',
    )
    .slice(0, 49000)
}

// A failed, incomplete or superseded verification never authorizes delivery.
export function reviewProblem(r) {
  const [failure] = suiteFailures(r, r.status === 'Completed' ? Infinity : r.step)
  if (failure) return failure
  if (!r.config?.verification || r.benchmark || r.reviewOnly || !r.hasPatch) return ''
  const tests = r.checks?.at(-1)
  if (
    !tests ||
    tests.tree !== r.previewTree ||
    tests.exit !== 0 ||
    tests.command !== r.config.verification.command
  )
    return 'Required tests have not passed for this revision.'
  if (r.review?.tree === r.previewTree && r.review.evidenceOnly)
    return 'Missing evidence. Add review notes or capture a visual check, then select Recheck this patch.'
  if (!r.review || r.review.tree !== r.previewTree || r.review.blockers.length)
    return 'Resolve the outstanding verification findings before approval.'
  if (r.review.proofIds?.some((id) => !currentChecks(r).some((e) => e.id === id && !e.error)))
    return 'Review evidence is missing for this revision. Recheck this patch.'
  if (needsVideo(r)) return 'Record a passing video check on this revision first.'
  if (currentChecks(r).at(-1)?.error) return 'The latest browser check failed. Rerun it before approval.'
  return ''
}

export function verificationHold(r) {
  if (r.status !== 'Waiting' || r.intake || r.questions?.length) return ''
  if (r.verificationHold) return r.verificationHold
  if (!r.reviewGate && !r.suiteGate) return ''
  if (r.review?.missingProof || r.review?.evidenceOnly) return 'Needs evidence'
  if (r.review?.blockers?.length || r.suiteGate) return 'Changes needed'
  if (r.config && (reviewProblem(r) || needsVideo(r))) return 'Needs evidence'
  return ''
}
