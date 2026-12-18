import { createHmac, timingSafeEqual, createHash } from 'node:crypto'
import { matchingLabels } from './issue-labels.js'

const matches = (left, right) => {
  const a = Buffer.from(left || ''),
    b = Buffer.from(right)
  return a.length === b.length && timingSafeEqual(a, b)
}
export function eventFor(a, req) {
  const b = req.body,
    h = req.headers
  const key = a.kind === 'Webhook' ? a.secret : process.env[a.secretRef]
  if (!key) return null
  const signature = (prefix = '') =>
    createHmac('sha256', key).update(prefix).update(req.rawBody).digest('hex')
  const fingerprint = createHash('sha256').update(req.rawBody).digest('hex')
  if (a.kind === 'Webhook') {
    if (!matches(h.authorization, 'Bearer ' + key)) return null
    return { prompt: b.prompt, id: h['idempotency-key']?.slice(0, 100) }
  }
  if (a.kind === 'GitHub') {
    if (!matches(h['x-hub-signature-256'], 'sha256=' + signature())) return null
    if (
      h['x-github-event'] !== 'issues' ||
      b.repository?.full_name !== a.scope ||
      !b.issue ||
      b.issue.pull_request ||
      b.issue.state === 'closed'
    )
      return {}
    const matchesIssue = matchingLabels(a.githubLabels, b.issue.labels)
    if (b.action === 'labeled' && a.githubLabels) {
      // An unrelated label added to an already matching issue isn't a new request.
      if (!matchingLabels(matchesIssue, [b.label]).length) return {}
    } else if (b.action !== 'opened') return {}
    if (a.githubLabels && !matchesIssue.length) return {}
    return {
      id: fingerprint,
      githubIssue: Number.isSafeInteger(b.issue.number)
        ? a.scope.toLowerCase() + '#' + b.issue.number
        : undefined,
      prompt: b.issue.title + '\n' + (b.issue.body || ''),
    }
  }
  if (a.kind === 'Slack') {
    const time = h['x-slack-request-timestamp']
    if (
      !(Math.abs(Date.now() - Number(time) * 1000) < 300000) ||
      !matches(h['x-slack-signature'], 'v0=' + signature('v0:' + time + ':'))
    )
      return null
    if (b.type === 'url_verification') return { challenge: b.challenge }
    if (b.event?.type !== 'app_mention' || b.event.channel !== a.scope || b.event.bot_id) return {}
    return { id: b.event_id || fingerprint, prompt: b.event.text.replace(/^<@[^>]+>/, '').trim() }
  }
  if (a.kind === 'Linear') {
    if (
      !matches(h['linear-signature'], signature()) ||
      !(Math.abs(Date.now() - b.webhookTimestamp) < 60000)
    )
      return null
    if (b.type !== 'Issue' || b.action !== 'create' || b.data?.teamId !== a.scope) return {}
    return { id: b.data.id || fingerprint, prompt: b.data.title + '\n' + (b.data.description || '') }
  }
  return null
}
