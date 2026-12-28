import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { conversations, issueDigest } from '../server/conversations.js'
import { linearProvider } from '../server/linear.js'
import { attribute, record, integrations } from '../server/integrations.js'
import { ask, finishDiscussion, discussionPrompt } from '../server/inbox.js'
import { sourceIssue } from '../src/delivery.js'

function setup() {
  const team = randomUUID(),
    label = randomUUID(),
    owner = randomUUID(),
    peer = randomUUID()
  const issue = {
    id: randomUUID(),
    identifier: 'ENG-22',
    title: 'Confirmation',
    body: 'Toggle behavior',
    state: { id: 'ready' },
    labelIds: [label],
    url: 'https://linear.app/sample/issue/ENG-22/confirmation',
  }
  const a = {
    id: 'linear',
    kind: 'Linear',
    connected: true,
    enabled: true,
    scope: team,
    condition: 'ready',
    linearLabels: [label],
    linearReviewers: [peer],
    conversation: true,
    updates: true,
    publisher: 5,
    pollMinutes: 1,
  }
  const r = {
    id: 'run',
    number: 7,
    integrationIssue: 'Linear/account/' + issue.id,
    step: 0,
    history: [],
    created: 1,
    updated: 1,
    status: 'Waiting',
    intake: true,
    config: {
      agents: [
        { stage: 'Triage', name: 'Scout', enabled: true },
        { stage: 'Ship', name: 'Ship', enabled: true },
      ],
    },
  }
  const f = {
    automations: [a],
    integrations: { Linear: { id: 'account', userId: owner } },
    github: 'example/app',
    deliveryMode: 'draft',
    runs: [r],
  }
  attribute(f, a, r, { id: issue.id, identifier: issue.identifier, url: issue.url })
  const t = r.issueThread
  t.digest = issueDigest(issue)
  const rows = [],
    actions = []
  function comment(body, id = owner, fields = {}) {
    const data = {
      id: randomUUID(),
      issueId: issue.id,
      createdAt: new Date(1000 + rows.length).toISOString(),
      body,
      user: { id, name: 'Same display name', active: true },
      ...fields,
    }
    rows.push(data)
    return data
  }
  const api = {
    thread: async () => ({ issue, comments: rows.slice() }),
    members: async () => [{ id: owner }, { id: peer }],
    localUser: async () => ({ id: 5 }),
    comment: async (target, body, id) => comment(body, owner, { id }),
  }
  const sync = () =>
    conversations({
      record,
      current: () => a.enabled,
      save: () => {},
      client: async () => api,
      patchHash: async () => r.previewTree,
      runAction: async (f, r, actor, body) => {
        actions.push({ actor, body })
        if (body.action === 'ask') {
          ask(r, body, actor.name)
          r.discussion.at(-1).source = actor.source
          return
        }
        r.updated++
        r.status = 'Queued'
        r.intake = false
      },
    }).sync(f, a)
  return { a, r, t, issue, api, rows, actions, comment, sync, peer, owner, f }
}

test('Linear intake survives a lost receipt and restart, follows a status change and keeps local discussions private', async () => {
  const { r, t, rows, api, issue, actions, comment, sync, peer } = setup()
  const send = api.comment
  api.comment = async (...args) => {
    await send(...args)
    throw Error('lost response')
  }
  await sync()
  assert(t.outbox)
  assert.equal(rows.length, 1)
  api.comment = send
  await sync()
  assert.equal(rows.length, 1)
  assert(!t.outbox)
  const c = comment('/dept approve ' + t.gate.ref, peer)
  await sync()
  await sync()
  assert.equal(actions.length, 1)
  assert.equal(actions[0].actor.commentId, c.id)
  assert(!actions[0].actor.owner)
  issue.state.id = 'started'
  r.status = 'Waiting'
  r.questions = [{ step: 0, question: 'Which message?' }]
  r.base = 'commit'
  r.discussion = [{ pause: r.updated, step: 0, reply: 'private context', finished: true }]
  await sync()
  const ref = t.gate.questions[0]
  comment('/dept ask Scout What if the write fails?')
  await sync()
  assert.equal(r.asking, 'queued')
  const prompt = discussionPrompt(r, r.config.agents[0])
  assert.match(prompt, /Linear issue/)
  assert.doesNotMatch(prompt, /private context/)
  finishDiscussion(r, { reply: 'Keep the error text.' })
  await sync()
  assert.equal(r.status, 'Waiting')
  assert.match(rows.at(-1).body, /Keep the error text/)
  assert(!rows.some((c) => c.body.includes('private context')))
  comment('/dept answer ' + ref + ' Show confirmation.')
  await sync()
  assert.equal(actions.at(-1).body.answers[0], 'Show confirmation.')
  assert.equal(sourceIssue(r), issue.url)
})

test('Linear rejects bots, quotes, edits, unknown or removed reviewers, closed or relabeled issues and mismatched intake', async () => {
  const { a, t, issue, api, owner, peer, actions, comment, sync } = setup()
  await sync()
  const command = '/dept approve ' + t.gate.ref
  for (const flag of ['editedAt', 'archivedAt', 'quotedText', 'externalUser', 'onBehalfOf', 'botActor'])
    comment(command, owner, { [flag]: true })
  comment(command, randomUUID())
  comment(command, owner, { user: { id: owner, app: true, active: true } })
  comment(command, owner, { user: { id: owner, active: false } })
  comment('> ' + command)
  const members = api.members
  api.members = async () => [{ id: owner }]
  comment(command, peer)
  await sync()
  api.members = members
  a.linearReviewers = []
  comment(command, peer)
  await sync()
  const labels = issue.labelIds
  issue.labelIds = []
  comment(command)
  await sync()
  issue.labelIds = labels
  issue.completedAt = 'now'
  comment(command)
  await sync()
  delete issue.completedAt
  issue.state.id = 'other'
  comment(command)
  await sync()
  issue.state.id = 'ready'
  issue.title = 'Edited title'
  comment(command)
  await sync()
  assert.equal(actions.length, 0)
  issue.title = 'Confirmation'
  await sync()
  assert.equal(actions.length, 0)
  comment(command)
  await sync()
  assert.equal(actions.length, 1)
})

test('Only the pinned Linear operator can authorize the current draft with matching GitHub sign-in', async () => {
  const { r, t, api, actions, comment, sync, peer } = setup()
  Object.assign(r, { intake: false, hasPatch: true, branch: 'test', previewTree: 'old' })
  await sync()
  const first = t.gate.ref
  assert.match(first, /^P/)
  r.previewTree = 'current'
  await sync()
  comment('/dept approve ' + first)
  comment('/dept approve ' + t.gate.ref, peer)
  await sync()
  api.localUser = async () => ({ id: 6 })
  comment('/dept approve ' + t.gate.ref)
  await sync()
  assert.equal(actions.length, 0)
  api.localUser = async () => ({ id: 5 })
  comment('/dept approve ' + t.gate.ref)
  await sync()
  assert.equal(actions.length, 1)
  assert.equal(actions[0].body.patch, 'current')
  assert(actions[0].body.shipDraft)
})

test('Linear filters intake by team, status and any selected label, handles comment pages in order and rejects a moved issue', async () => {
  let team = 'team'
  const issue = {
    id: 'id',
    identifier: 'ENG-1',
    team: { id: team },
    title: 'One',
    description: 'Details',
  }
  const provider = linearProvider(async (query, vars) => {
    if (query.includes('issues(')) {
      assert.deepEqual(vars.filter, {
        team: { id: { eq: 'team' } },
        state: { id: { eq: 'ready' } },
        labels: { some: { id: { in: ['a', 'b'] } } },
      })
      return { issues: { nodes: [issue], pageInfo: {} } }
    }
    assert.equal(vars.filter.issue.id.eq, 'id')
    const page = vars.after
    return {
      issue: { ...issue, team: { id: team } },
      comments: {
        nodes: [
          { id: page ? 'a' : 'b', issueId: 'id', createdAt: new Date(page ? 5 : 10).toISOString() },
          { id: 'x', issueId: 'other' },
        ],
        pageInfo: page ? {} : { hasNextPage: true, endCursor: 'cursor' },
      },
    }
  })
  const [item] = await provider.issues({ scope: team, condition: 'ready', linearLabels: ['a', 'b'] })
  assert.equal(issueDigest(item.original), issueDigest({ title: 'One', body: 'Details' }))
  const ref = { id: 'id', scope: team }
  assert.deepEqual(
    (await provider.thread(ref, 0)).comments.map((c) => c.id),
    ['a', 'b'],
  )
  team = 'moved'
  await assert.rejects(provider.thread(ref, 0), /moved/)
})

test('Linear baseline, pinned publisher, reviewer checks, deduplication and status changes without duplicate comments', async () => {
  const { a, f, owner, peer, issue } = setup()
  f.runs = []
  f.automations = []
  const items = [],
    updates = []
  const api = {
    identify: async () => f.integrations.Linear,
    localUser: async () => ({ id: 9 }),
    members: async () => [{ id: owner }, { id: peer }],
    options: async () => [{ id: a.linearLabels[0] }],
    issues: async () => items,
    checkTeam: async (t) => assert.equal(t.scope, a.scope),
    update: async (...args) => updates.push(args),
  }
  const svc = integrations({
    save: () => {},
    make: () => api,
    enqueue: (f, input) => {
      f.runs.push(input)
      return input
    },
  })
  await assert.rejects(svc.prepare(f, { ...a, linearReviewers: [randomUUID()] }), /active members/)
  await assert.rejects(svc.prepare(f, { ...a, linearLabels: [randomUUID()] }), /labels/)
  Object.assign(a, await svc.prepare(f, a))
  assert.equal(a.publisher, 9)
  f.automations.push(a)
  items.push({ ...issue, original: issue })
  assert.equal((await svc.poll(f, a)).received, 1)
  const [r] = f.runs
  assert.equal(r.issueThread.publisher, 9)
  assert.equal(r.issueThread.digest, issueDigest(issue))
  assert.equal((await svc.poll(f, a)).received, 0)
  assert.equal((await svc.prepare(f, { ...a, linearLabels: undefined }, a)).baseline.length, 1)
  r.status = 'Running'
  r.intake = false
  r.originTicket.startState = a.startState = 'started'
  await svc.send(f, a, r)
  await svc.send(f, a, r)
  assert.equal(updates.length, 1)
  assert.equal(updates[0][2], 'started')
  assert.equal(f.runs.length, 1)
})

test('assigned Linear reviews cannot be cleared by a ticket comment', async () => {
  const { r, t, sync, comment, rows, actions } = setup()
  r.reviewOwner = { id: 'member', name: 'Internal reviewer' }
  await sync()
  assert.match(rows.at(-1).body, /dashboard/)
  comment('/dept approve ' + t.gate.ref)
  await sync()
  assert.equal(actions.length, 0)
  assert.equal(r.status, 'Waiting')
})
