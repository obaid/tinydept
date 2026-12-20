import { matchingLabels } from './issue-labels.js'

export function linkedGitHub(f, a, r) {
  const t = r.originTicket
  return (
    Number.isSafeInteger(r.issueThread?.userId) &&
    t?.kind === 'GitHub' &&
    t.account === f.integrations?.GitHub?.id &&
    r.issueThread.userId === f.integrations.GitHub.userId &&
    f.github === a.scope &&
    t.repo === a.scope &&
    Number.isSafeInteger(t.number) &&
    r.githubIssue === a.scope.toLowerCase() + '#' + t.number
  )
}

export async function githubComments(f, a, api, threads, current) {
  const since = Math.max(
    a.listenFrom || 0,
    (a.commentsChecked || Math.min(...threads.map((r) => r.created))) - 120000,
  )
  const rows = []
  for (let page = 1; ; page++) {
    const batch = await api.comments(a.scope, since, page)
    rows.push(...batch)
    if (batch.length < 100 || !current(f, a)) break
  }
  return rows.sort((l, r) => l.id - r.id)
}

export function githubThread(f, a, r, api, guard, rows) {
  const t = r.originTicket,
    thread = r.issueThread,
    user = f.integrations.GitHub
  const matching = rows.filter(
    (c) =>
      c.issue_url?.toLowerCase() ===
      'https://api.github.com/repos/' + r.githubIssue.replace('#', '/issues/'),
  )
  return {
    get incoming() {
      return matching.filter(
        (c) =>
          Number.isSafeInteger(c.id) &&
          c.id > Math.max(thread.last || 0, thread.summaryId) &&
          !thread.sent.includes(c.id) &&
          c.user?.type === 'User' &&
          !c.performed_via_github_app &&
          c.body &&
          c.created_at === c.updated_at &&
          Date.parse(c.created_at) >= (a.listenFrom || 0),
      )
    },
    cursor: (c) => c.id,
    async authorize(c) {
      const owner = c.user.id === user.userId
      const permission =
        owner || (thread.team && a.teamCommands) ? await api.permission(a.scope, c.user.login) : null
      guard()
      if (
        !Number.isSafeInteger(c.user.id) ||
        permission?.user?.id !== c.user.id ||
        !['write', 'admin', 'maintain'].includes(permission.permission)
      )
        return null
      const issue = await api.issue(t)
      guard()
      if (
        issue.state !== 'open' ||
        issue.pull_request ||
        issue.number !== t.number ||
        issue.repository_url?.toLowerCase() !==
          'https://api.github.com/repos/' + a.scope.toLowerCase() ||
        (a.githubLabels && !matchingLabels(a.githubLabels, issue.labels).length)
      )
        return null
      return {
        issue,
        actor: {
          name: 'GitHub · ' + c.user.login,
          owner,
          role: 'operator',
          github: true,
          source: 'GitHub',
          userId: c.user.id,
          commentId: c.id,
          url: c.html_url,
        },
      }
    },
    async post(text, edit) {
      const marker = '<!-- tinydept:' + thread.outbox.key + ' -->'
      const prior = matching.find((c) => c.body?.endsWith(marker) && c.user?.login === user.name)
      const sent = prior || (await api.comment(t, text + '\n\n' + marker, edit))
      guard()
      if (!Number.isSafeInteger(sent?.id)) throw Error('Invalid comment receipt.')
      return sent.id
    },
  }
}
