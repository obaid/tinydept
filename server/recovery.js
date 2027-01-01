import { group } from './stages.js'

export function providerError(message, resetAt) {
  const error = Error(String(message))
  if (
    /(?:rate[ _-]?limit|too many requests|usage (?:cap|limit)|(?:hit|reached|exceeded) (?:your |the )?(?:claude |session |weekly |plan )?limit|quota exceeded|\b429\b)/i.test(
      error.message,
    )
  ) {
    error.quota = true
    if (Number.isFinite(resetAt)) error.resetAt = resetAt
  }
  return error
}

// Watch individual CLI calls, never the age of the run. Idle siblings cannot
// hide behind other agents' tool traffic, questions or human browser sessions.
export function watchAgent(r, cli, onIdle) {
  const minutes = r.config.stallMinutes ?? 5
  if (
    !minutes ||
    !r.resilient ||
    r.benchmark ||
    // A read-only planner can run before the group starts.
    (r.activeSteps ? !r.activeSteps.includes(r.step) : r.status !== 'Running') ||
    r.designing ||
    r.asking ||
    r.reviewingBrowser ||
    r.checkpoint !== 'input'
  )
    return
  const arm = () => setTimeout(() => onIdle(minutes), minutes * 60000)
  let timer = arm()
  return {
    progress(event) {
      // Ignore heartbeat, auth, stderr and quota noise.
      if (
        (cli === 'claude'
          ? ['assistant', 'user', 'result']
          : ['item.started', 'item.updated', 'item.completed', 'turn.completed']
        ).includes(event.type)
      ) {
        clearTimeout(timer)
        timer = arm()
      }
    },
    stop() {
      clearTimeout(timer)
    },
  }
}

// Replay a disposable stage checkout only. Never infer a successful gate or replay publication.
export function recover(r, reason, resetAt, now = Date.now()) {
  if (
    !r.resilient ||
    r.shipping ||
    r.pr ||
    r.publishCommit ||
    r.benchmark ||
    r.committing ||
    !r.checkpoint
  )
    return false
  const stalled = reason === 'stall'
  if (
    stalled &&
    (r.checkpoint !== 'input' || r.paused || r.shiftHold || r.questions?.length || r.managerRecheck)
  )
    return false
  const quota = reason === 'quota'
  const current = group(r).map((i) => r.config.agents[i].stage)
  if (
    r.checkpoint !== 'joined' &&
    (r.config.mcp?.some((b) => b.stages.some((s) => current.includes(s))) || r.externalAction)
  )
    return false
  const attempts = (r.recovery?.step === r.step ? r.recovery.attempts : 0) + 1
  if (attempts > (stalled ? 1 : quota ? 5 : 3)) return false
  const delay = quota ? [60000, 300000, 900000, 1800000, 3600000][attempts - 1] : 2000
  const retryAt =
    quota && resetAt > now
      ? Math.min(now + 86400000, Math.max(now + delay, resetAt + 5000))
      : now + delay
  r.recovery = { step: r.step, reason, attempts, retryAt }
  r.status = 'Queued'
  r.error = null
  r.updated = Math.max(now, (r.updated || 0) + 1)
  r.progress = null
  delete r.activeSteps
  const text =
    (stalled
      ? 'Agent stalled · retry 1 of 1 from clean worktree'
      : quota
        ? 'Subscription limit'
        : 'Runner interrupted') +
    ' · ' +
    current.join(' + ') +
    ' queued for recovery · ' +
    new Date(retryAt).toISOString()
  ;(r.activity ??= []).push({ at: now, kind: 'recovery', step: r.step, reason, text })
  return true
}
