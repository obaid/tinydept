// A Linear workflow state triggers intake. From that point follow the UUID,
// even when our own "Started" transition moves it out of the intake state.
export function linkedLinear(f, a, r) {
  const t = r.originTicket
  const link = f.integrations?.Linear
  return !!(
    a.connected &&
    link?.userId &&
    t?.kind === 'Linear' &&
    t.account === link.id &&
    t.scope === a.scope &&
    t.id &&
    r.integrationIssue === ['Linear', link.id, t.id].join('/') &&
    r.issueThread?.userId === link.userId
  )
}

const stamp = (c) => Date.parse(c.createdAt)
export async function linearThread(f, a, r, api, guard) {
  const t = r.originTicket,
    thread = r.issueThread
  const { issue, comments } = await api.thread(
    t,
    Math.max(0, (thread.outbox ? r.created : thread.last?.time || r.created) - 60000),
  )
  guard()
  const author = f.integrations.Linear
  const eligible =
    !issue.canceledAt &&
    !issue.completedAt &&
    (!r.intake || issue.state.id === a.condition) &&
    [thread.labels, a.linearLabels].every(
      (ids) => !ids?.length || ids.some((id) => issue.labelIds.includes(id)),
    )
  const cursor = (c) => ({ time: stamp(c), id: c.id })
  const incoming = comments.filter(
    (c) =>
      typeof c.id === 'string' &&
      c.body &&
      stamp(c) >= Math.max(thread.opened || 0, a.listenFrom || 0) &&
      (!thread.last ||
        stamp(c) > thread.last.time ||
        (stamp(c) === thread.last.time && c.id.localeCompare(thread.last.id) > 0)) &&
      !thread.sent?.includes(c.id) &&
      c.id !== thread.outbox?.key,
  )
  let team
  return {
    incoming,
    cursor,
    async authorize(c) {
      const u = c.user
      if (
        !eligible ||
        !thread.opened ||
        stamp(c) < thread.opened ||
        c.editedAt ||
        c.archivedAt ||
        c.quotedText ||
        c.botActor ||
        c.externalUser ||
        c.onBehalfOf ||
        u?.app ||
        !u?.active ||
        !u.id
      )
        return null
      const owner = u.id === author.userId
      if (!owner && !(thread.reviewers?.includes(u.id) && a.linearReviewers?.includes(u.id))) return null
      team ??= await api.members(t.scope, [author.userId, ...(a.linearReviewers || [])])
      guard()
      if (!team.some((m) => m.id === u.id) || !team.some((m) => m.id === author.userId)) return null
      const actor = {
        name: 'Linear · ' + u.name,
        owner,
        role: 'operator',
        source: 'Linear',
        userId: u.id,
        commentId: c.id,
        url: c.url,
      }
      return { actor, issue }
    },
    async post(text) {
      const key = thread.outbox.key
      const prior = comments.find((c) => c.id === key && c.user?.id === author.userId)
      const sent = prior || (await api.comment(t, text, key))
      guard()
      if (!Number.isFinite(stamp(sent))) throw Error('Invalid Linear comment date.')
      thread.opened ??= stamp(sent)
      return sent.id
    },
  }
}
