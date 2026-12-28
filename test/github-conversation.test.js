import test from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync } from 'node:crypto'
import { conversations, issueDigest } from '../server/conversations.js'
import { installation } from '../server/github-app.js'
import { attribute, record } from '../server/integrations.js'
import { answer, ask, finishDiscussion } from '../server/inbox.js'

function fixture(team = false) {
  const repo = 'owner/example'
  const link = { id: 'owner@' + repo, name: 'owner', userId: 10 }
  const a = {
    kind: 'GitHub',
    id: 'rule',
    scope: repo,
    enabled: true,
    pollMinutes: 1,
    updates: true,
    conversation: true,
    teamCommands: team,
    githubLabels: ['factory'],
  }
  const issue = {
    number: 42,
    title: 'Example',
    body: 'Request',
    state: 'open',
    labels: ['factory'],
    repository_url: 'https://api.github.com/repos/' + repo,
  }
  const r = {
    id: 'run',
    githubIssue: repo + '#42',
    number: 5,
    prompt: 'Issue',
    status: 'Waiting',
    intake: true,
    created: Date.now() - 50,
    updated: 7,
    step: 0,
    history: [],
    config: {
      agents: [
        { name: 'Scout', stage: 'Triage', enabled: true },
        { name: 'Comet', stage: 'Ship', enabled: true },
      ],
    },
  }
  const f = {
    deliveryMode: 'draft',
    github: repo,
    integrations: { GitHub: link },
    automations: [a],
    runs: [r],
  }
  attribute(f, a, r, { repo, number: 42 })
  const t = r.issueThread
  t.digest = issueDigest(issue)
  const rows = [],
    actions = []
  const create = (body, changes = {}) => {
    const stamp = new Date().toISOString()
    const c = {
      id: rows.length + 100,
      body,
      created_at: stamp,
      updated_at: stamp,
      user: { type: 'User', id: 10, login: 'owner' },
      issue_url: issue.repository_url + '/issues/42',
      ...changes,
    }
    rows.push(c)
    return c
  }
  const api = {
    comments: async (_, since, page) => rows.slice((page - 1) * 100, page * 100),
    issue: async () => issue,
    permission: async (_, login) => ({
      permission: login === 'reader' ? 'read' : 'write',
      user: { id: login === 'owner' ? 10 : 20 },
    }),
    localUser: async () => ({ id: 10 }),
    async comment(_, text, id) {
      if (id) {
        const prev = rows.find((c) => c.id === id)
        prev.body = text
        return prev
      }
      return create(text)
    },
  }
  const options = {
    record,
    save: () => {},
    current: () => a.enabled,
    client: async () => api,
    patchHash: async () => 'patch',
    runAction: async (f, r, actor, body) => {
      assert.equal(body.expected, r.updated)
      actions.push(body)
      if (body.action === 'ask') {
        ask(r, body, actor.name)
        r.discussion.at(-1).github = true
        return
      }
      if (body.action === 'answer') answer(r, body, actor.name)
      r.intake = false
      r.updated++
      r.status = 'Queued'
    },
  }
  const sync = async () => conversations(options).sync(f, a)
  return { a, f, t, r, rows, api, issue, actions, create, sync }
}

test('same GitHub identity can approve intake, ask, answer multiple questions, and resume exactly once across restarts', async () => {
  const { sync, create, r, t, rows, actions } = fixture()
  create('/dept pause')
  await sync()
  const intake = t.gate.ref
  assert.match(rows.at(-1).body, /Review intake/)
  create('/dept approve ' + intake)
  await sync()
  assert.equal(actions.length, 1)
  r.status = 'Waiting'
  r.base = 'tree'
  r.questions = [
    { question: 'Which behavior?', step: 0 },
    { question: 'Which color?', step: 0 },
  ]
  await sync()
  const [q1, q2] = t.gate.questions
  create('/dept approve ' + intake)
  create('/dept ask Scout What do you recommend?')
  await sync()
  assert.equal(r.asking, 'queued')
  assert.equal(actions.length, 2)
  finishDiscussion(r, { reply: 'I recommend mint.' })
  await sync()
  assert.equal(r.status, 'Waiting')
  assert.equal(rows.filter((c) => c.body.includes('I recommend mint.')).length, 1)
  create('/dept answer ' + q2 + ' Mint')
  await sync()
  assert.equal(r.status, 'Waiting')
  create('/dept answer ' + q2 + ' Blue')
  create('/dept answer ' + q1 + ' Undo')
  await sync()
  await sync()
  assert.deepEqual(
    actions.map((a) => a.action),
    ['approve', 'ask', 'answer'],
  )
  assert.deepEqual(actions[2].answers, ['Undo', 'Mint'])
  assert.equal(r.status, 'Queued')
  assert.equal(t.notes.length, 0)
})
test('ignore untrusted authors, bots, cross-ticket events, edited commands and conversation text', async () => {
  const { sync, create, t, actions, api, issue, r } = fixture(true)
  await sync()
  const cmd = '/dept approve ' + t.gate.ref
  for (const extra of [
    { user: { id: 20, type: 'User', login: 'reader' } },
    { user: { id: 10, type: 'Bot', login: 'owner' } },
    { issue_url: 'https://api.github.com/repos/other/repo/issues/42' },
    { updated_at: 'edited' },
    { performed_via_github_app: { id: 1 } },
  ])
    create(cmd, extra)
  create('Looks good to me!\n' + cmd)
  create('> ' + cmd)
  await sync()
  assert.equal(t.notes.length, 2)
  create(cmd)
  issue.state = 'closed'
  await sync()
  issue.state = 'open'
  issue.title = 'Updated'
  create(cmd)
  await sync()
  issue.title = 'Example'
  create(cmd)
  api.permission = async () => {
    r.updated++
    return { permission: 'admin', user: { id: 10 } }
  }
  await sync()
  assert.equal(actions.length, 0)
})
test('optional writers can review but cannot publish, stale patch references and mismatched CLI are refused', async () => {
  const { sync, create, t, r, actions, api, rows } = fixture(true)
  r.intake = false
  r.base = 'commit'
  r.branch = 'main'
  r.hasPatch = true
  r.previewTree = 'a'
  r.history = [{ step: 0, text: 'token=supersecret' }]
  await sync()
  assert.ok(!rows.at(-1).body.includes('supersecret'))
  const old = t.gate.ref
  create('/dept approve ' + old, { user: { type: 'User', login: 'writer', id: 20 } })
  await sync()
  api.localUser = async () => ({ id: 20 })
  create('/dept approve ' + old)
  await sync()
  api.localUser = async () => ({ id: 10 })
  r.previewTree = 'b'
  create('/dept approve ' + old)
  await sync()
  assert.equal(actions.length, 0)
  create('/dept approve ' + t.gate.ref)
  await sync()
  assert.equal(actions[0].shipDraft, true)
  assert.equal(actions[0].patch, 'patch')
})
test('only explicit opt-in, page through comments, reconcile lost writes and stop on disconnect', async () => {
  const { a, sync, create, t, api, rows, actions } = fixture()
  a.conversation = false
  await sync()
  assert.equal(rows.length, 0)
  a.conversation = true
  const send = api.comment
  api.comment = async (...args) => {
    await send(...args)
    throw Error('lost acknowledgement')
  }
  await sync()
  assert(a.conversationError)
  api.comment = send
  await sync()
  assert.equal(rows.length, 2)
  for (let i = 0; i < 104; i++) create('other', { issue_url: 'elsewhere' })
  create('/dept status')
  await sync()
  assert.match(rows.at(-1).body, /Intake approval/)
  create('/dept approve ' + t.gate.ref)
  api.issue = async () => {
    a.enabled = false
    return {}
  }
  await sync()
  assert.equal(actions.length, 0)
})
test('one unavailable ticket does not prevent intake or approval on other tickets', async () => {
  const { f, r, t, api, create, sync, actions, a } = fixture()
  const locked = structuredClone(r)
  locked.githubIssue = 'owner/example#41'
  locked.originTicket.number = 41
  locked.number = 4
  locked.id = 'locked'
  f.runs.unshift(locked)
  const send = api.comment
  api.comment = async (ticket, ...args) => {
    if (ticket.number === 41) throw Error('locked')
    return send(ticket, ...args)
  }
  await sync()
  assert(a.conversationError)
  assert(locked.issueThread.outbox)
  create('/dept approve ' + t.gate.ref)
  await sync()
  await sync()
  assert.equal(actions.length, 1)
  assert.equal(actions[0].action, 'approve')
})
test('granting write access does not revive a rejected command', async () => {
  const { sync, t, api, actions, create } = fixture(true)
  await sync()
  const command = '/dept approve ' + t.gate.ref
  const author = { user: { type: 'User', login: 'reader', id: 20 } }
  create(command, author)
  await sync()
  api.permission = async () => ({ user: { id: 20 }, permission: 'write' })
  await sync()
  assert.equal(actions.length, 0)
  create(command, author)
  await sync()
  assert.equal(actions.length, 1)
})
test('dependency changes require a new intake decision, revisions carry the requested feedback', async () => {
  const { sync, create, f, t, actions, r } = fixture()
  f.runs.push({ number: 4, githubIssue: 'owner/example#41', status: 'Running' })
  await sync()
  const initial = t.gate.ref
  create('/dept depends #41')
  await sync()
  assert.notEqual(t.gate.ref, initial)
  create('/dept approve ' + initial)
  await sync()
  assert.equal(actions.length, 0)
  create('/dept approve ' + t.gate.ref)
  await sync()
  assert.equal(actions[0].blockers[0].run, 4)
  assert.equal(actions[0].blockers[0].until, 'merged')
  r.status = 'Waiting'
  await sync()
  create('/dept changes ' + t.gate.ref + ' Keep the existing shortcut.')
  await sync()
  assert.equal(actions[1].action, 'retry')
  assert.equal(actions[1].feedback, 'Keep the existing shortcut.')
})
test('Ship finishing during a summary update cannot leave a stale progress comment', async () => {
  const { sync, api, r, t, rows } = fixture()
  r.intake = false
  r.status = 'Completed'
  r.shipping = true
  const write = api.comment
  api.comment = async (...args) => {
    const sent = await write(...args)
    r.shipping = false
    r.pr = 'https://github.com/owner/example/pull/43'
    return sent
  }
  await sync()
  assert.equal(rows.length, 1)
  assert.match(rows[0].body, /PR opened/)
  assert.ok(rows[0].body.includes(r.pr))
  assert.equal(t.closed, t.summary)
  // Recover a stale persisted acknowledgment on restart, without a second post.
  t.summary = 'Publishing draft'
  rows[0].body = t.summary
  await sync()
  assert.equal(rows.length, 1)
  assert.match(rows[0].body, /PR opened/)
  assert.equal(t.closed, t.summary)
})
test('App token is scoped to one repository and does not carry the PEM', async () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const keys = { appId: '123', pem: privateKey.export({ type: 'pkcs8', format: 'pem' }) }
  const calls = []
  const result = await installation({ github: 'org/sample' }, keys, async (url, opts) => {
    calls.push([url, opts])
    return {
      ok: true,
      json: async () =>
        calls.length === 1
          ? { id: 22, app_slug: 'demo' }
          : { token: 'fixture', expires_at: new Date(Date.now() + 100000).toISOString() },
    }
  })
  assert.equal(result.app.name, 'demo[bot]')
  assert.deepEqual(JSON.parse(calls[1][1].body), {
    repositories: ['sample'],
    permissions: { issues: 'write' },
  })
  assert(!JSON.stringify([calls, result]).includes('PRIVATE KEY'))
})

test('assigned review requires dashboard identity even for the connected GitHub user', async () => {
  const { r, t, sync, create, rows, actions } = fixture()
  r.reviewOwner = { id: 'member', name: 'Internal reviewer' }
  await sync()
  assert.match(rows.at(-1).body, /dashboard/)
  assert.doesNotMatch(rows.at(-1).body, /Internal reviewer|\/dept approve/)
  create('/dept approve ' + t.gate.ref)
  await sync()
  assert.equal(actions.length, 0)
  assert.equal(r.status, 'Waiting')
})
