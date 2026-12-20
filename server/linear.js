// Linear supports client-assigned UUIDs for comments. Reuse the persisted
// outbox key across retries, including after a lost response or restart.
export function linearProvider(query) {
  async function pages(request, select) {
    const rows = []
    let after = null
    do {
      const { nodes, pageInfo } = select(await request(after))
      rows.push(...nodes)
      if (!pageInfo.hasNextPage) break
      if (!pageInfo.endCursor || after === pageInfo.endCursor) throw Error('Invalid Linear cursor.')
      after = pageInfo.endCursor
    } while (after)
    return rows
  }
  function list(field, selection, type, filter) {
    const declaration = type ? ', $filter: ' + type : ''
    const args = type ? ', filter: $filter' : ''
    return pages(
      (after) =>
        query(
          `query($after: String${declaration}) {
           ${field}(first: 100, after: $after${args}) {
             nodes { ${selection} } pageInfo { hasNextPage endCursor }
           }
         }`,
          { after, filter },
        ),
      (data) => data[field],
    )
  }
  async function members(team, ids) {
    const users = await pages(
      (after) =>
        query(
          `query($team: String!, $after: String, $filter: UserFilter) {
         team(id: $team) {
           members(first: 100, after: $after, filter: $filter) {
             nodes { id name active app } pageInfo { hasNextPage endCursor }
           }
         }
       }`,
          { team, after, filter: ids ? { id: { in: ids } } : undefined },
        ),
      (data) => data.team.members,
    )
    return users.filter((u) => u.active && !u.app).map(({ id, name }) => ({ id, name }))
  }
  return {
    async identify() {
      const { viewer } = await query('{viewer{id name active app organization{id name}}}')
      if (!viewer?.id || viewer.app || viewer.active === false)
        throw Error('Connect a personal Linear account.')
      return {
        id: viewer.organization.id + '/' + viewer.id,
        name: viewer.organization.name + ' · ' + viewer.name,
        operator: viewer.name,
        userId: viewer.id,
      }
    },
    members,
    options: (scope, field) => {
      if (!scope) return list('teams', 'id name')
      if (field === 'members') return members(scope)
      if (field === 'labels')
        return list('issueLabels', 'id name', 'IssueLabelFilter', {
          isGroup: { eq: false },
          or: [{ team: { id: { eq: scope } } }, { team: { null: true } }],
        })
      return list('workflowStates', 'id name', 'WorkflowStateFilter', { team: { id: { eq: scope } } })
    },
    async issues(a) {
      const data = await list('issues', 'id identifier title description url', 'IssueFilter', {
        team: { id: { eq: a.scope } },
        state: { id: { eq: a.condition } },
        ...(a.linearLabels?.length ? { labels: { some: { id: { in: a.linearLabels } } } } : {}),
      })
      return data.map((i) => ({
        id: i.id,
        identifier: i.identifier,
        url: i.url,
        title: i.identifier + ' · ' + i.title,
        body: [i.url, i.description].filter(Boolean).join('\n'),
        original: { title: i.title, body: i.description },
      }))
    },
    async checkTeam(target) {
      const { issue } = await query('query($id:String!){ issue(id:$id){id archivedAt team{id}} }', {
        id: target.id,
      })
      if (issue?.id !== target.id || issue.team.id !== target.scope || issue.archivedAt)
        throw Error('Linear issue moved or archived.')
    },
    async thread(target, since) {
      let issue
      const comments = await pages(
        async (after) => {
          const data = await query(
            `query($id: String!, $filter: CommentFilter, $after: String) {
          issue(id: $id) {
            id identifier title description labelIds archivedAt canceledAt completedAt
            team { id } state { id }
          }
          comments(first: 50, after: $after, filter: $filter) {
            nodes {
              id issueId createdAt editedAt archivedAt body url quotedText
              botActor { __typename } externalUser { __typename } onBehalfOf { id }
              user { id name active app }
            }
            pageInfo { hasNextPage endCursor }
          }
        }`,
            {
              id: target.id,
              after,
              filter: {
                issue: { id: { eq: target.id } },
                createdAt: { gte: new Date(since).toISOString() },
              },
            },
          )
          issue = data.issue
          if (issue?.id !== target.id || issue.team.id !== target.scope || issue.archivedAt)
            throw Error('Linear issue moved or archived.')
          return data
        },
        (data) => data.comments,
      )
      return {
        issue: { ...issue, body: issue.description },
        comments: comments
          .filter((c) => c.issueId === target.id)
          .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id)),
      }
    },
    async comment(target, text, key) {
      const { commentCreate } = await query(
        `mutation($input: CommentCreateInput!) {
        commentCreate(input: $input) { success comment { id issueId createdAt } }
      }`,
        { input: { id: key, issueId: target.id, body: text } },
      )
      const sent = commentCreate?.comment
      if (!commentCreate?.success || sent?.id !== key || sent.issueId !== target.id)
        throw Error('Unconfirmed Linear comment.')
      return sent
    },
    async update(target, text, state) {
      const result = state
        ? await query(
            'mutation($id:String!,$state:String!){issueUpdate(id:$id,input:{stateId:$state}){success}}',
            { id: target.id, state },
          )
        : await query(
            'mutation($id:String!,$body:String!){commentCreate(input:{issueId:$id,body:$body}){success}}',
            { id: target.id, body: text },
          )
      if (!(result.issueUpdate || result.commentCreate)?.success) throw Error('Linear update failed.')
    },
  }
}
