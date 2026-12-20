// Local integrations only. Never place provider secrets in factory or run state.
import { promisify } from 'node:util'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'

const exec = promisify(execFile)
export const providers = ['GitHub', 'Linear', 'Jira', 'Slack']
export function vault(f, kind) {
  const id = createHash('sha256')
    .update(JSON.stringify([f.repo, f.id, kind]))
    .digest('hex')
  async function use(operation) {
    try {
      const { AsyncEntry } = await import('@napi-rs/keyring')
      // The original keyring service name keeps existing project credentials accessible.
      return await operation(new AsyncEntry('dev-factory', id))
    } catch {
      throw Error('Unlock the operating system credential store and try again.')
    }
  }
  return {
    read: () => use(async (entry) => JSON.parse((await entry.getPassword()) || '{}')),
    put: (data) => use((entry) => entry.setPassword(JSON.stringify(data))),
    remove: () => use((entry) => entry.deleteCredential()),
  }
}

async function command(binary, args, env = {}) {
  try {
    const { stdout } = await exec(binary, args, {
      timeout: 45000,
      maxBuffer: 16 * 1024 * 1024,
      env: { ...process.env, ...env, NO_COLOR: '1', GH_PROMPT_DISABLED: '1' },
    })
    return stdout.trim()
  } catch {
    throw Error(
      binary === 'gh'
        ? 'Check GitHub sign-in, repository access and permissions.'
        : 'Check acli jira auth status, project access and permissions.',
    )
  }
}
async function post(url, token, body) {
  const get = url.endsWith('/conversations.list')
  if (get) url += '?' + new URLSearchParams({ ...body, cursor: body.cursor || '' })
  const res = await fetch(url, {
    method: get ? 'GET' : 'POST',
    headers: { Authorization: token, 'Content-Type': 'application/json' },
    body: get ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(18000),
    redirect: 'error',
  })
  if (!res.ok)
    throw Error(
      res.status === 429
        ? 'Rate limited. Wait before trying again.'
        : 'Check connection and permissions (HTTP ' + res.status + ').',
    )
  return res.json()
}
const rows = (data, field) => {
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.[field])) return data[field]
  throw Error('Unexpected response. Check the installed CLI version.')
}
function description(v) {
  if (typeof v === 'string') return v
  return v?.text || v?.content?.map(description).join(' ') || ''
}

export function provider(kind, credentials = {}, { run = command, request = post } = {}) {
  const { token, appToken } = credentials
  if (kind === 'GitHub') {
    const gh = async (...args) =>
      run('gh', ['api', '--hostname', 'github.com', ...args], token ? { GH_TOKEN: token } : {})
    const path = (t) => 'repos/' + t.repo + '/issues/' + t.number
    const localUser = async () =>
      JSON.parse(await run('gh', ['api', '--hostname', 'github.com', 'user'], {}))
    return {
      localUser,
      async identify(f) {
        if (!/^[\w.-]+\/[\w.-]+$/.test(f.github))
          throw Error('Set a GitHub.com origin for this project.')
        const { login, id } = credentials.app ? await localUser() : JSON.parse(await gh('user'))
        await gh('repos/' + f.github + '/issues?per_page=1')
        return {
          ...(credentials.app || { name: login, id: login + '@' + f.github }),
          userId: id,
          operator: login,
        }
      },
      async issue(t) {
        return JSON.parse(await gh(path(t)))
      },
      async comments(repo, since, page) {
        const query = new URLSearchParams({
          since: new Date(since).toISOString(),
          sort: 'created',
          direction: 'asc',
          per_page: '100',
          page: String(page),
        })
        return rows(JSON.parse(await gh('repos/' + repo + '/issues/comments?' + query)))
      },
      async permission(repo, login) {
        if (!/^[a-z0-9-]+$/i.test(login)) return null
        return JSON.parse(await gh('repos/' + repo + '/collaborators/' + login + '/permission'))
      },
      async comment(t, text, id) {
        const args = id
          ? ['repos/' + t.repo + '/issues/comments/' + id, '--method', 'PATCH']
          : [path(t) + '/comments']
        return JSON.parse(await gh(...args, '-f', 'body=' + text))
      },
      async update(target, text) {
        await gh('repos/' + target.repo + '/issues/' + target.number + '/comments', '-f', 'body=' + text)
      },
    }
  }
  if (kind === 'Jira') {
    const jira = (...args) => run('acli', ['jira', ...args])
    const projectKey = (scope) => {
      if (!/^[A-Z][A-Z0-9_]*$/.test(scope)) throw Error('Select a Jira project.')
      return scope
    }
    async function search(scope, status) {
      const jql =
        'project = "' +
        projectKey(scope) +
        '"' +
        (status ? ' AND status = ' + JSON.stringify(status) : '')
      const data = JSON.parse(
        await jira(
          'workitem',
          'search',
          '--jql',
          jql,
          '--fields',
          status ? 'key,summary,description,status' : 'key,status',
          '--paginate',
          '--json',
        ),
      )
      return rows(data, 'issues')
    }
    return {
      async identify() {
        const info = await jira('auth', 'status')
        const site = info.match(/[a-z0-9-]+\.atlassian\.net\b/i)?.[0]
        if (!site) throw Error('Sign in with acli jira auth login --web first.')
        const account = info.match(/[\w.+-]+@[\w.-]+/)?.[0]
        return { name: site, id: [site, account].filter(Boolean).join('/') }
      },
      async options(scope) {
        if (!scope)
          return rows(JSON.parse(await jira('project', 'list', '--json', '--paginate')), 'values').map(
            (p) => ({ id: p.key, name: p.key + ' · ' + p.name }),
          )
        const statuses = (await search(scope)).map(
          (i) => i.fields?.status?.name || i.status?.name || i.status,
        )
        return [...new Set(statuses.filter((s) => typeof s === 'string'))].map((name) => ({
          id: name,
          name,
        }))
      },
      async issues(a) {
        const data = await search(a.scope, a.condition)
        return data.map((i) => {
          if (!/^[A-Z][A-Z0-9_]*-\d+$/.test(i.key) || !i.key.startsWith(a.scope + '-'))
            throw Error('Unexpected Jira issue.')
          const fields = i.fields || i
          return {
            id: i.key,
            title: i.key + ' · ' + fields.summary,
            body: description(fields.description),
          }
        })
      },
      async update(target, text, state) {
        if (state) await jira('workitem', 'transition', '--key', target.id, '--status', state, '--yes')
        else await jira('workitem', 'comment', 'create', '--key', target.id, '--body', text)
      },
    }
  }
  if (!token) throw Error('Connect ' + kind + ' in Settings first.')
  if (kind === 'Linear') {
    async function query(query, variables = {}) {
      const result = await request('https://api.linear.app/graphql', token, { query, variables })
      if (result.errors?.length || !result.data)
        throw Error('Linear request failed. Check team access and API key permissions.')
      return result.data
    }
    async function list(field, selection, filter) {
      const result = []
      let after = null
      do {
        const data = await query(
          'query($after: String' +
            (filter
              ? ', $filter: ' + (field === 'issues' ? 'IssueFilter' : 'WorkflowStateFilter')
              : '') +
            '){' +
            field +
            '(first: 100, after: $after' +
            (filter ? ', filter: $filter' : '') +
            '){nodes{' +
            selection +
            '} pageInfo{hasNextPage endCursor}}}',
          { after, filter },
        )
        const { nodes, pageInfo } = data[field]
        result.push(...nodes)
        after = pageInfo.hasNextPage ? pageInfo.endCursor : null
      } while (after)
      return result
    }
    return {
      async identify() {
        const { viewer } = await query('{viewer{id name organization{id name}}}')
        return {
          id: viewer.organization.id + '/' + viewer.id,
          name: viewer.organization.name + ' · ' + viewer.name,
        }
      },
      options: (scope) =>
        scope
          ? list('workflowStates', 'id name', { team: { id: { eq: scope } } })
          : list('teams', 'id name'),
      async issues(a) {
        const data = await list('issues', 'id identifier title description url', {
          team: { id: { eq: a.scope } },
          state: { id: { eq: a.condition } },
        })
        return data.map((i) => ({
          id: i.id,
          title: i.identifier + ' · ' + i.title,
          body: [i.url, i.description].filter(Boolean).join('\n'),
        }))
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
  if (kind !== 'Slack' || !appToken) throw Error('Both Slack tokens are required.')
  async function slack(method, body = {}, key = token) {
    const data = await request('https://slack.com/api/' + method, 'Bearer ' + key, body)
    if (!data.ok) throw Error('Check Slack permissions, tokens and Socket Mode.')
    return data
  }
  const socket = async () => (await slack('apps.connections.open', {}, appToken)).url
  return {
    socket,
    async identify() {
      const auth = await slack('auth.test')
      await socket()
      return { id: auth.team_id + '/' + auth.user_id, name: auth.team + ' · ' + auth.user }
    },
    async options() {
      const result = []
      let cursor
      do {
        const data = await slack('conversations.list', {
          limit: 200,
          exclude_archived: true,
          types: 'public_channel,private_channel',
          cursor,
        })
        for (const c of data.channels) if (c.is_member) result.push({ id: c.id, name: '#' + c.name })
        cursor = data.response_metadata?.next_cursor
      } while (cursor)
      return result
    },
    update: (target, text) =>
      slack('chat.postMessage', {
        channel: target.channel,
        thread_ts: target.thread,
        text,
        unfurl_links: false,
      }),
  }
}
