import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate as flush } from 'node:timers/promises'
import { integrations, attribute } from '../server/integrations.js'
import { provider } from '../server/providers.js'

function setup() {
  const f = { id: 'test', github: 'owner/site', automations: [], runs: [] }
  const secrets = new Map(),
    writes = [],
    requests = []
  const fixture = { issues: [], merged: false }
  const store = (_, kind) => ({
    put: (x) => secrets.set(kind, x),
    remove: () => secrets.delete(kind),
    read: () => secrets.get(kind),
  })
  class Socket {
    constructor(url) {
      this.url = url
      fixture.socket = this
    }
    send(message) {
      this.last = JSON.parse(message)
    }
    close() {
      this.closed = true
    }
  }
  const run = async (bin, args, env) => {
    const cmd = args.join(' ')
    if (bin === 'gh') {
      if (cmd.includes('/comments')) writes.push(cmd)
      return cmd.endsWith(' user') ? '{"login":"developer"}' : '[]'
    }
    if (cmd.includes('auth status')) return 'Site: acme.atlassian.net'
    if (cmd.includes('project list')) return JSON.stringify([{ key: 'WEB', name: 'Site' }])
    if (cmd.includes('workitem search')) {
      assert.match(cmd, /project = "WEB"/)
      return JSON.stringify(
        fixture.issues.map((i) => ({
          key: 'WEB-' + i,
          fields: {
            summary: 'Test',
            status: { name: 'Ready' },
            description: { content: [{ text: 'Example' }] },
          },
        })),
      )
    }
    writes.push(cmd)
  }
  const request = async (url, key, body) => {
    requests.push(url)
    if (url.includes('slack.com')) {
      if (url.endsWith('auth.test'))
        return { ok: true, team_id: 'T1', user_id: 'U1', team: 'Team', user: 'bot' }
      if (url.endsWith('connections.open')) return { ok: true, url: 'wss://wss-primary.slack.com/a' }
      if (url.endsWith('conversations.list'))
        return {
          ok: true,
          channels: [
            { id: 'C1', is_member: true, name: 'dev' },
            { id: 'C2', name: 'other' },
          ],
        }
      writes.push(body)
      return { ok: true }
    }
    assert.equal(key, 'fake_secret')
    if (body.query.includes('viewer'))
      return {
        data: { viewer: { id: 'u', name: 'Name', organization: { id: 'w', name: 'Workspace' } } },
      }
    if (body.query.startsWith('mutation')) {
      writes.push(body.variables)
      return {
        data: {
          [body.query.includes('issueUpdate') ? 'issueUpdate' : 'commentCreate']: { success: true },
        },
      }
    }
    const field = ['teams', 'workflowStates', 'issues'].find((field) => body.query.includes(field + '('))
    let nodes = [{ id: 'a', name: 'Team' }]
    if (field === 'issues') {
      assert.equal(body.variables.filter.state.id.eq, 'ready')
      nodes = fixture.issues.map((i) => ({
        id: 'i' + i,
        title: 'Test',
        identifier: 'WEB-' + i,
        description: 'Details',
      }))
    }
    return { data: { [field]: { nodes, pageInfo: { hasNextPage: false } } } }
  }
  const service = integrations({
    store,
    make: (kind, keys) => provider(kind, keys, { request, run }),
    Socket,
    read: async () => ({ matches: true, state: fixture.merged ? 'MERGED' : 'OPEN' }),
    save: () => {},
    enqueue: (f, input, kind) => {
      const r = { ...input, source: kind, number: f.runs.length + 1, id: 'run' + f.runs.length }
      f.runs.push(r)
      return r
    },
  })
  const connect = (kind) =>
    service.connect(f, kind, {
      action: 'connect',
      token: kind === 'Slack' ? 'xoxb-demo' : 'fake_secret',
      appToken: 'xapp-demo',
    })
  return { f, service, fixture, connect, secrets, writes, requests }
}
for (const kind of ['Jira', 'Linear']) {
  test(
    kind +
      ' snapshots current matches, polls once, requires approval, posts opt-in transitions and disconnects',
    async () => {
      const { f, service, fixture, connect, writes, secrets } = setup()
      await connect(kind)
      await connect('Slack')
      fixture.issues = [1]
      const a = {
        id: 'one',
        kind,
        scope: kind === 'Jira' ? 'WEB' : 'team',
        condition: 'ready',
        connected: true,
        pollMinutes: 5,
        enabled: true,
        updates: true,
        startState: 'Started',
        reviewState: 'Review',
        mergeState: 'Done',
        notifyChannel: 'C1',
      }
      assert.equal((await service.options(f, kind)).length, 1)
      assert.equal((await service.options(f, kind, a.scope)).length, 1)
      assert.equal((await service.inspect(f, a)).length, 1)
      assert.equal(f.runs.length, 0)
      Object.assign(a, await service.prepare(f, a))
      f.automations.push(a)
      await assert.rejects(service.prepare(f, { ...a, id: 'two' }), /already/)
      assert.equal((await service.poll(f, a)).received, 0)
      fixture.issues.push(2)
      const results = await Promise.all([service.poll(f, a), service.poll(f, a)])
      assert.equal(results[0].received, 1)
      assert.equal(f.runs.length, 1)
      assert.equal((await service.poll(f, a)).received, 0)
      const r = f.runs[0]
      assert(r.intake && r.status === 'Waiting')
      await service.send(f, a, r)
      assert.equal(writes.length, 0)
      r.intake = false
      r.status = 'Running'
      await service.send(f, a, r)
      await service.send(f, a, r)
      assert.equal(writes.length, 2)
      r.pr = 'https://github.com/owner/site/pull/1'
      await service.send(f, a, r)
      assert.equal(writes.length, 4)
      fixture.merged = true
      r.nextIntegrationCheck = 0
      await service.send(f, a, r)
      assert.equal(writes.length, 7)
      assert.match(writes[6].text, /Merged/)
      assert.equal(writes[6].channel, 'C1')
      assert(!JSON.stringify(f).includes('fake_secret'))
      await service.connect(f, kind, { action: 'disconnect' })
      assert(!secrets.has(kind))
      assert(!f.automations[0].enabled)
      assert.equal(f.runs.length, 1)
      service.stop()
    },
  )
}
test('Slack Socket Mode scopes human mentions and acknowledges duplicates, responds in thread after approval', async () => {
  const { f, fixture, service, writes, connect } = setup()
  await connect('Slack')
  const a = { kind: 'Slack', id: 'slack', connected: true, scope: 'C1', enabled: true, updates: true }
  Object.assign(a, await service.prepare(f, a))
  f.automations.push(a)
  service.tick(f)
  await flush()
  const socket = fixture.socket
  socket.onopen()
  const push = (event, team_id = 'T1') =>
    socket.onmessage({
      data: JSON.stringify({
        envelope_id: 'ack',
        payload: {
          event_id: 'request',
          team_id,
          event: {
            type: 'app_mention',
            text: '<@U1> Fix login',
            user: 'U2',
            channel: 'C1',
            ts: '123',
            ...event,
          },
        },
      }),
    })
  push({ bot_id: 'bot' })
  push({ channel: 'C2' })
  push({}, 'T2')
  assert.equal(f.runs.length, 0)
  push({})
  push({})
  assert.equal(socket.last.envelope_id, 'ack')
  assert.equal(f.runs.length, 1)
  const r = f.runs[0]
  assert(r.intake && r.prompt === 'Fix login')
  r.intake = false
  r.status = 'Running'
  await service.send(f, a, r)
  assert.equal(writes[0].thread_ts, '123')
  await service.connect(f, 'Slack', { action: 'disconnect' })
  assert(socket.closed)
  service.stop()
})
test('GitHub updates require a verified account and opt-in on intake, even if enabled later', async () => {
  const { f, service, connect, writes } = setup()
  const a = { kind: 'GitHub', scope: f.github, pollMinutes: 1, enabled: true, id: 'rule', updates: true }
  await assert.rejects(service.prepare(f, a), /verify/)
  await connect('GitHub')
  f.automations.push(a)
  const r = { id: 'x', number: 42, status: 'Running' }
  attribute(f, { ...a, updates: false }, r, { number: 4, repo: f.github })
  assert(!r.originTicket)
  attribute(f, a, r, { number: 4, repo: f.github })
  await service.send(f, a, r)
  assert.match(writes[0], /repos\/owner\/site\/issues\/4\/comments/)
  await service.connect(f, 'GitHub', { action: 'disconnect' })
  assert(!f.automations[0].updates)
  service.stop()
})
test('late replies cannot recreate intake after disconnect and failure does not clear the baseline', async () => {
  const f = { id: 'test', runs: [], integrations: { Linear: { id: 'id' } }, automations: [] }
  const a = {
    id: 'one',
    kind: 'Linear',
    scope: 't',
    connected: true,
    condition: 'ready',
    enabled: true,
    pollMinutes: 1,
    baseline: ['existing'],
  }
  f.automations.push(a)
  let release,
    fail = true
  const service = integrations({
    save() {},
    make: () => ({
      identify: async () => ({ id: 'id' }),
      issues: async () => {
        if (fail) throw Error('do not return provider tokens')
        return new Promise((resolve) => {
          release = resolve
        })
      },
    }),
  })
  await service.poll(f, a)
  assert.deepEqual(a.baseline, ['existing'])
  assert.equal(f.automationHistory[0].error, true)
  assert(!JSON.stringify(f).includes('provider tokens'))
  fail = false
  const request = service.poll(f, a)
  await flush()
  await service.connect(f, 'Linear', { action: 'disconnect' })
  release([{ id: 'new', title: 'new' }])
  assert((await request).stopped)
  assert.equal(f.runs.length, 0)
  service.stop()
})
