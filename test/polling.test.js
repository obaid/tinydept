import test from 'node:test'
import assert from 'node:assert/strict'
import { issuePoller, pollSettings } from '../server/issue-polling.js'

const repo = 'example/project'
const item = (number, attrs = {}) => ({
  number,
  state: 'open',
  title: 'Issue ' + number,
  body: 'Details',
  created_at: new Date().toISOString(),
  repository_url: 'https://api.github.com/repos/' + repo,
  ...attrs,
})
function fixture(fetchPage, labelAdded) {
  const f = { github: repo, automations: [], runs: [] }
  const a = {
    id: 'one',
    kind: 'GitHub',
    pollMinutes: 1,
    enabled: true,
    scope: repo,
    prompt: 'Inspect first.',
  }
  Object.assign(a, pollSettings(f, a, null, true, Date.now() - 60000))
  f.automations.push(a)
  const snapshots = []
  const polling = issuePoller({
    fetchPage,
    labelAdded,
    save(f) {
      snapshots.push(structuredClone(f))
    },
    enqueue(f, { prompt }, source) {
      const r = { prompt, source }
      f.runs.push(r)
      return r
    },
  })
  return { f, a, polling, snapshots }
}
test('GitHub matches any exact label, including later additions, and never imports an older backlog', async () => {
  const old = { created_at: '2020-01-01T00:00:00Z', labels: [{ name: 'Bug' }] }
  const rows = [
    item(1),
    item(2, { labels: ['debug'] }),
    item(3, { labels: [{ name: 'Help Wanted' }] }),
    item(4, old),
    item(5, old),
    item(6, { labels: ['bug', 'help wanted'] }),
    item(7, { ...old, pull_request: {} }),
    item(8, { ...old, state: 'closed' }),
  ]
  const history = []
  const { f, a, polling } = fixture(
    async () => rows,
    async (scope, number, labels, since) => {
      assert.equal(scope, repo)
      assert.deepEqual(labels, ['bug'])
      assert.equal(since, a.pollFrom)
      history.push(number)
      return number === 5
    },
  )
  a.githubLabels = ['BUG', 'help wanted']
  assert.equal((await polling.poll(f, a)).received, 3)
  assert.deepEqual(history, [4, 5])
  rows[0].labels = ['bug']
  assert.equal((await polling.poll(f, a)).received, 1)
  assert.deepEqual(
    f.runs.map((r) => r.githubIssue),
    [3, 5, 6, 1].map((n) => repo + '#' + n),
  )
  assert(f.runs.every((r) => r.intake && r.status === 'Waiting'))
  const edit = (githubLabels) => pollSettings(f, { ...a, githubLabels }, a, true, 123456)
  assert.equal(edit(['Help Wanted', 'bug']).pollFrom, a.pollFrom)
  assert.equal(edit(['factory']).pollFrom, 123456)
  assert.equal(edit(undefined).pollFrom, 123456)
})
test('GitHub polls ignore old issues, PRs, other repos and closed issues, page and persist deduplication', async () => {
  const rows = [
    item(1, { pull_request: {} }),
    item(2, { state: 'closed' }),
    item(3, { created_at: '2000-01-01T01:00:00Z' }),
    item(4, { repository_url: 'https://api.github.com/repos/other/project' }),
    item(5, { body: 'x'.repeat(13000) }),
  ]
  const { f, a, polling, snapshots } = fixture(async (scope, since, page) => {
    assert.equal(scope, repo)
    return page === 1 ? [...rows, ...Array(45).fill(rows[0])] : [item(6)]
  })
  assert.equal((await polling.poll(f, a)).received, 2)
  assert.equal(f.runs.length, 2)
  assert.equal(f.runs[0].intake, true)
  assert.equal(f.runs[0].status, 'Waiting')
  assert.equal(f.runs[0].source, 'GitHub')
  assert.equal(f.runs[0].githubIssue, 'example/project#5')
  assert(f.runs[0].prompt.length <= 10000)
  assert.match(
    f.runs[1].prompt,
    /https:\/\/github.com\/example\/project\/issues\/6\nInspect first\.\n\nDetails/,
  )
  const restarted = snapshots.at(-1)
  rows[4].title = 'Changed'
  const r = await polling.poll(restarted, restarted.automations[0])
  assert.equal(r.received, 0)
  assert.equal(restarted.runs.length, 2)
})
test('shared in-flight checks discard late responses on edit or shutdown', async () => {
  for (const change of ['edit', 'stop']) {
    let resolve,
      calls = 0
    const { f, a, polling } = fixture(() => {
      calls++
      return new Promise((done) => {
        resolve = done
      })
    })
    const first = polling.poll(f, a)
    const second = polling.poll(f, a)
    assert.equal(calls, 1)
    if (change === 'edit') f.automations[0] = { ...a, enabled: false }
    else polling.stop()
    resolve([item(7)])
    assert((await first).stopped)
    assert((await second).stopped)
    assert.equal(f.runs.length, 0)
  }
})
test('polling is local, repo-scoped, unique, and resumes without importing paused issues', async () => {
  const { f, a, polling } = fixture(async () => [item(7)])
  assert.throws(() => pollSettings(f, a, a, false), /local project/)
  assert.throws(() => pollSettings(f, { ...a, scope: 'example/private' }, a, true), /repository/)
  assert.throws(() => pollSettings(f, a, null, true), /already/)
  const edited = pollSettings(f, { ...a, pollMinutes: 5 }, a, true)
  assert.equal(edited.pollFrom, a.pollFrom)
  const paused = { ...a, enabled: false }
  Object.assign(paused, pollSettings(f, paused, a, true))
  f.automations[0] = paused
  assert.throws(() => polling.poll(f, paused), /Enable/)
  const future = Date.now() + 5000
  Object.assign(a, pollSettings(f, a, paused, true, future))
  f.automations[0] = a
  assert.equal((await polling.poll(f, a)).received, 0)
})
test('errors and a full Inbox preserve the last checkpoint and retry without duplicates', async () => {
  let fail = true
  const { f, a, polling } = fixture(async () => {
    if (fail) throw Error('private gh output')
    return [item(7), item(8)]
  })
  const prior = (a.checked = Date.now() - 5000)
  await polling.poll(f, a)
  assert.equal(a.checked, prior)
  assert(!a.pollError.includes('private'))
  fail = false
  f.runs = Array.from({ length: 49 }, () => ({ status: 'Waiting', intake: true }))
  assert.equal((await polling.poll(f, a)).received, 1)
  assert.equal(a.checked, prior)
  assert.match(a.pollError, /full/)
  f.runs[0].status = 'Cancelled'
  assert.equal((await polling.poll(f, a)).received, 1)
  assert.equal(a.pollError, undefined)
  assert(a.checked > prior)
})
