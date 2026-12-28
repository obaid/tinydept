import { deliveryStatus, needsAttention, needsPr } from './delivery.js'

const byUpdate = (a, b) => b.updated - a.updated
export const brokenPR = (r) =>
  !!r.pr && !r.release && (r.pull?.state === 'CLOSED' || r.pull?.matches === false)
export const inInbox = (r) => needsAttention(r) || brokenPR(r)

export function waitingReason(r, index) {
  if (r.status !== 'Blocked' || !r.blockers?.length || r.shipError) return ''
  if (
    r.mergeWait &&
    !/^Waiting for run #\d+ to publish a linked PR\.$|^Run #\d+ PR is awaiting merge\.$/.test(
      r.mergeWait,
    )
  )
    return ''
  const waiting = []
  for (const b of r.blockers) {
    const parent = index.get(b.id)
    if (
      !parent ||
      parent.shipError ||
      ['Failed', 'Cancelled'].includes(parent.status) ||
      !['completed', 'merged'].includes(b.until)
    )
      return ''
    if (
      b.until === 'merged' &&
      (brokenPR(parent) || (!parent.pr && !parent.shipping && parent.status === 'Completed'))
    )
      return ''
    waiting.push('#' + b.run + (b.until === 'merged' ? ' to merge' : ' to finish'))
  }
  return 'Waiting for ' + waiting.join(' and ') + '. The runner checks automatically.'
}

export function decisionTitle(r) {
  if (r.shipError || r.status === 'Failed') return 'Inspect the failure'
  if (brokenPR(r)) return deliveryStatus(r) + ' · inspect delivery'
  if (r.status === 'Blocked') return r.mergeWait || 'Check the blocker'
  if (r.questions?.length) return r.questions[0].question || r.questions[0].text || 'Answer the team'
  if (needsPr(r))
    return r.pull?.draft === false
      ? 'Review PR #' + r.pr.split('/').at(-1)
      : 'Mark draft PR #' + r.pr.split('/').at(-1) + ' ready for review?'
  if (r.intake) return r.proposal ? 'Start this follow-up?' : 'Accept this request?'
  return 'Review ' + (r.stages || [r.stage]).join(' + ')
}

// Keep the queue and notifications in agreement. Display grouping never changes a release condition.
export function today(runs, now = new Date()) {
  const index = new Map(runs.map((r) => [r.id, r])),
    dependents = new Map(),
    reasons = new Map()
  const start = new Date(now).setHours(0, 0, 0, 0)
  const all = [],
    decisions = [],
    delegated = [],
    automatic = [],
    working = [],
    handled = []
  for (const r of runs) {
    if (r.status === 'Blocked')
      for (const b of r.blockers || []) {
        if (!dependents.has(b.id)) dependents.set(b.id, [])
        dependents.get(b.id).push(r)
      }
    if (inInbox(r)) {
      all.push(r)
      const reason = waitingReason(r, index)
      if (reason) {
        automatic.push(r)
        reasons.set(r.id, reason)
      } else if (r.reviewRouting && !r.reviewRouting.mine) delegated.push(r)
      else decisions.push(r)
    } else if (r.status === 'Running' || r.shipping || r.asking === 'running') working.push(r)
    else if (r.pr && r.pull?.state !== 'MERGED' && r.approval) {
      automatic.push(r)
      reasons.set(r.id, 'PR approved. Waiting for a verified merge.')
    } else if (r.status === 'Completed' && r.updated >= start) handled.push(r)
  }
  for (const list of [all, decisions, delegated, automatic, working, handled]) list.sort(byUpdate)
  return { all, decisions, delegated, automatic, working, handled, reasons, dependents }
}
