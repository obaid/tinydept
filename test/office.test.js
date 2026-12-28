import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { officeSnapshot, officeFeed, deskArtifact } from '../server/office.js'

const agents = [
  { name: 'Lens', stage: 'Verify', enabled: true, cli: 'claude' },
  { name: 'Echo', stage: 'Accessibility', parallel: true, enabled: true },
  { name: 'Lens', stage: 'Ship', enabled: false },
]
const run = (number, props = {}) => ({
  number,
  id: 'r' + number,
  title: 'Task ' + number,
  config: { agents },
  status: 'Running',
  activeSteps: [0, 1],
  step: 0,
  inboxVersion: 1,
  ...props,
})
const snapshot = (...runs) => officeSnapshot({ revision: 'v1', config: { agents }, runs }).desks

test('Office identifies the agent and the frozen stage, even when a teammate is renamed', () => {
  const frozen = [{ ...agents[0], name: 'Original' }, ...agents.slice(1)]
  const rows = snapshot(
    run(1, { config: { agents: frozen } }),
    run(2, { activeSteps: [1] }),
    run(3, { activeSteps: [0] }),
  )
  assert.deepEqual(
    rows.map((row) => row.jobs.map((j) => j.number)),
    [[3], [1, 2], [], [1]],
  )
  assert.equal(rows[2].enabled, false)
  assert.equal(rows[3].archived, true)
  assert.equal(rows[3].name, 'Original')
  assert.equal(rows[3].jobs[0].cli, 'claude')
  assert.equal(rows[3].jobs[0].state, 'Working')
})

test('Office separates follow-ups, approval gates, blockers, queue and intake', () => {
  const [lens, echo] = snapshot(
    run(1, { status: 'Waiting', questions: [{ step: 1 }] }),
    run(2, { status: 'Waiting', asking: 'running', discussion: [{ at: 100, step: 0 }] }),
    run(3, { status: 'Waiting', intake: true }),
    run(4, { status: 'Blocked', blockers: [{ run: 1 }] }),
    run(5, { status: 'Queued', recovery: { retryAt: Date.now() + 30000 } }),
    run(6, { status: 'Queued' }),
    run(7, { activeSteps: undefined, progress: 'Checking dependencies' }),
  )
  assert.deepEqual(
    lens.jobs.map((j) => j.state),
    ['Replying', 'Blocked', 'Retry scheduled', 'Queued', 'Preparing'],
  )
  assert.deepEqual(
    echo.jobs.map((j) => j.state),
    ['Question', 'Approval', 'Blocked', 'Retry scheduled', 'Queued'],
  )
  assert.equal(lens.jobs[1].detail, '#1')
  assert.equal(lens.jobs.at(-1).detail, 'Checking dependencies')
})

test('Recent office events stay with this attempt, exclude content and obey limits', () => {
  const activity = [
    { at: 0, step: 0, kind: 'tool', text: 'Old command' },
    { at: 1, step: 0, kind: 'stage', text: 'Verify started' },
    { at: 2, step: 0, kind: 'tool', agent: 'Echo', text: 'Wrong agent' },
    { at: 3, step: 1, kind: 'tool', text: 'Other step' },
    { at: 4, step: 0, kind: 'mcp', text: 'Git MCP · changes · file content' },
    { at: 5, step: 0, kind: 'tool', text: 'x'.repeat(500), payload: 'file content' },
  ]
  const [row] = snapshot(
    run(1, { activity, prompt: 'private input' }),
    run(2, {
      status: 'Completed',
      history: [
        { at: 99, step: 0, duration: 123, text: 'private report' },
        { at: 100, step: 0, user: true, text: 'private input' },
      ],
    }),
  )
  const events = row.jobs[0].events
  assert.deepEqual(
    events.map((e) => e.at),
    [5, 4, 1],
  )
  assert.equal(events[0].text.length, 220)
  assert.equal(events[1].text, 'Git MCP · changes')
  assert.equal(row.recent.number, 2)
  assert.doesNotMatch(JSON.stringify(row), /private|file content/)
  const [long] = snapshot(run(3, { activity: Array(20).fill(activity.at(-1)) }))
  assert.equal(long.jobs[0].events.length, 6)
})

test('Office subscriptions notify only the right factory and release closed connections', () => {
  const feed = officeFeed()
  const f = { id: 'one', revision: 'v1', config: { agents }, runs: [] }
  function listen(after = 'v1') {
    const res = Object.assign(new EventEmitter(), {
      status(value) {
        this.code = value
        return this
      },
      end() {
        this.ended = true
      },
      json(body) {
        this.body = body
      },
    })
    feed.read({ f, query: { after } }, res)
    return res
  }
  try {
    assert.deepEqual(listen('old').body, officeSnapshot(f))
    const a = listen(),
      b = listen(),
      c = listen()
    a.emit('close')
    feed.changed({ id: 'two' })
    assert.equal(b.ended, undefined)
    feed.changed(f)
    assert.equal(a.ended, undefined)
    for (const res of [b, c]) {
      assert.equal(res.code, 204)
      assert.equal(res.body, undefined)
      assert.equal(res.listenerCount('close'), 0)
    }
    const last = listen()
    feed.close()
    assert.equal(last.ended, true)
  } finally {
    feed.close()
  }
})

test('agent screens use matching activity and session without copying other desks or raw results', () => {
  const r = run(1, {
    created: 1,
    history: [],
    activity: [
      { step: 0, at: 2, kind: 'mcp', agent: 'Lens', text: 'Git MCP · diff · private payload' },
      { step: 1, at: 3, kind: 'tool', agent: 'Echo', text: 'git status' },
    ],
  })
  const session = { step: 1, id: 'live', phase: 'Checking', controller: 'private' }
  const lens = deskArtifact(r, 0, [session])
  assert.equal(lens.text, 'Git MCP · diff')
  assert.equal(lens.room, undefined)
  const echo = deskArtifact(r, 1, [session])
  assert.equal(echo.room, 'live')
  assert.ok(!JSON.stringify(echo).includes('private'))
  assert.equal(deskArtifact(r, 1, [{ ...session, expires: 1 }]).room, undefined)
  assert.equal(deskArtifact(r, 9), null)
})
