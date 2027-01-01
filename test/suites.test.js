import test from 'node:test'
import assert from 'node:assert/strict'
import { config, defaults } from '../server/schema.js'
import { suiteBindings, suiteDefaultStep, suiteFailures, suiteJobs } from '../src/suites.js'
import { requireSuiteGrant, suiteGrant, runSuites, suiteEvidence } from '../server/suites.js'
import { draftText, reviewProblem } from '../src/delivery.js'
import { resolveReview } from '../server/verification.js'

const id = '3142691b-cf0b-42e1-b6c5-09ce4f0098d2'
const required = [{ id, mode: 'required' }]
const advisory = [{ id, mode: 'advisory' }]
function setup() {
  const c = defaults('claude', 'loop')
  c.testSuites = [{ id, name: 'Smoke', commands: ['test -f x', 'node --test'] }]
  c.suitePolicy = required
  c.agents[4].suitePolicy = advisory
  return {
    config: config.parse(c),
    step: 3,
    previewTree: 'abc',
    history: [],
    title: 'Example',
    hasPatch: true,
  }
}
async function checks(r, exits) {
  const calls = []
  await runSuites(
    r,
    async () => ({ tree: r.previewTree, repo: 'repo' }),
    new AbortController().signal,
    () => {},
    async (opts) => {
      const exit = exits[calls.length]
      calls.push(opts)
      if (exit === null) throw Error('Runner unavailable')
      return { ...opts, exit, duration: 22, output: exit ? 'mismatch' : 'done' }
    },
  )
  return calls
}

test('suite policy selects one default per plan and stage overrides follow the run snapshot', () => {
  const r = setup()
  assert.equal(suiteDefaultStep(r), 3)
  assert.deepEqual(suiteBindings(r, 2), [])
  assert.deepEqual(suiteBindings(r, 3), required)
  assert.deepEqual(suiteBindings(r, 4), advisory)
  r.config.agents[4].suitePolicy = 'factory'
  r.config.agents[3].suitePolicy = []
  assert.deepEqual(suiteBindings(r, 4), required)
  assert.deepEqual(suiteBindings(r, 3), [])
  assert.deepEqual(suiteJobs({ ...r, benchmark: {} }, [4]), [])
  assert.deepEqual(suiteJobs({ ...r, reviewOnly: true }, [4]), [])
  r.config.agents[3].enabled = false
  assert.equal(suiteDefaultStep(r), 4)
  r.config.agents[4].enabled = false
  assert.equal(suiteDefaultStep(r), 2)
  r.config.agents[2].write = false
  assert.equal(suiteDefaultStep(r), 5)
})

test('validation rejects invalid commands, duplicate IDs, names, modes and dangling references', () => {
  const { config: c } = setup()
  const s = c.testSuites[0]
  const next = { ...s, id: crypto.randomUUID(), name: 'Tests' }
  for (const testSuites of [
    [],
    [s, next, { ...s, name: 'Clash' }],
    [s, { ...next, name: ' smoke ' }],
    [{ ...s, commands: [] }],
    [{ ...s, commands: [' '] }],
    [{ ...s, commands: ['test\nsecret'] }],
    [{ ...s, commands: ['test\0'] }],
    [{ ...s, commands: Array(7).fill('test') }],
  ]) {
    assert.equal(config.safeParse({ ...c, testSuites }).success, false)
  }
  for (const suitePolicy of [
    [...required, ...advisory],
    [{ id, mode: 'skip' }],
    [{ id: next.id, mode: 'required' }],
  ])
    assert.equal(config.safeParse({ ...c, suitePolicy }).success, false)
  c.agents[1].enabled = false
  c.agents[1].suitePolicy = [{ id: next.id, mode: 'required' }]
  assert.throws(() => config.parse(c), /existing suites/)
})

test('grants are local to the factory and bind imported commands, targets and stage assignments', () => {
  const { config: c } = setup()
  assert.throws(() => requireSuiteGrant({ config: c }), /owner/)
  const f = { config: c, suiteGrant: suiteGrant(c) }
  requireSuiteGrant(f)
  for (const change of [
    (x) => x.testSuites[0].commands.reverse(),
    (x) => (x.agents[4].verificationEnvironment = 'mola-cloud'),
    (x) => (x.agents[4].suitePolicy = []),
  ]) {
    const altered = structuredClone(c)
    change(altered)
    assert.throws(() => requireSuiteGrant({ ...f, config: altered }), /owner/)
  }
})

test('required failure survives later success, limits delegation, and is not hidden by an advisory repeat', async () => {
  const r = setup()
  r.config.verificationEnvironment = 'mola-core'
  r.config.agents[4].verificationEnvironment = 'runner'
  r.verificationAccess = ['mola-core']
  const calls = await checks(r, [1, 0, 0, 0])
  assert.deepEqual(
    calls.map((c) => c.environment),
    ['mola-core', 'mola-core', undefined, undefined],
  )
  assert.equal(suiteFailures(r).length, 1)
  assert.match(reviewProblem(r), /Verify · Smoke/)
  assert.match(suiteEvidence(r), /mismatch/)
  assert.match(draftText(r), /required · failed/)
  await checks(r, [0, 0, 1, null])
  assert.equal(reviewProblem(r), '')
  assert.match(draftText(r), /advisory · unavailable/)
  assert.doesNotMatch(draftText(r), /required · failed/)
  r.previewTree = 'new'
  assert.match(reviewProblem(r), /needs a result/)
  r.previewTree = 'abc'
  r.suiteRuns.at(-1).results.shift()
  assert.match(reviewProblem(r), /needs a result/)
  r.verificationAccess = []
  await assert.rejects(checks(r, []), /Confirm Mola Core/)
})

test('structured review holds on missing infrastructure, revises on failures, and honors advisory status', async () => {
  const r = setup()
  r.plan = { criteria: [] }
  r.config.verification = { cycles: 1, browser: false, command: 'npm test' }
  r.checks = [{ tree: 'abc', exit: 0, command: 'npm test' }]
  r.history = [3, 4].map((step) => ({
    step,
    tree: 'abc',
    verdict: { blockers: [], risks: [], results: [] },
  }))
  await checks(r, [null, 0, 0, 0])
  assert.equal(resolveReview(r), 'hold')
  await checks(r, [1, 0, 0, 0])
  assert.equal(resolveReview(r), 'revise')
  assert.equal(r.step, 2)
  r.step = 3
  await checks(r, [0, 0, 1, 0])
  assert.equal(resolveReview(r), 'pass')
  assert.equal(reviewProblem(r), '')
})

test('standalone checkpoints accept earlier work before an edit, reject stale approvals and missing Ship checks', async () => {
  const r = setup()
  r.config.agents[0].suitePolicy = 'factory'
  r.config.agents[5].suitePolicy = 'factory'
  r.step = 0
  await checks(r, [0, 0])
  r.previewTree = 'after'
  assert.ok(reviewProblem(r))
  r.step = 3
  await checks(r, [0, 0, 1, 0])
  assert.equal(reviewProblem(r), '')
  r.status = 'Completed'
  assert.match(reviewProblem(r), /Ship/)
  r.step = 5
  for (let i = 0; i < 9; i++) await checks(r, [0, 0])
  assert.equal(reviewProblem(r), '')
  assert.equal(r.suiteRuns.length, 9)
  assert.equal(r.suiteRuns[0].step, 0)
})

test('cancellation does not record a false result or run the next command', async () => {
  const r = setup()
  const ctrl = new AbortController()
  let calls = 0
  await assert.rejects(
    runSuites(
      r,
      async () => ({ tree: 'abc' }),
      ctrl.signal,
      () => {},
      async () => {
        calls++
        ctrl.abort()
        throw Error('Aborted')
      },
    ),
    { name: 'AbortError' },
  )
  assert.equal(calls, 1)
  assert.ok(suiteFailures(r).length)
})
