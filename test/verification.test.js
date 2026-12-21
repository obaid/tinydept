import test from 'node:test'
import assert from 'node:assert/strict'
import { config, defaults } from '../server/schema.js'
import { contract, decode, resolveReview, policy } from '../server/verification.js'
import { providerError, recover } from '../server/recovery.js'
import { reviewProblem, draftText } from '../src/delivery.js'

function run() {
  const blueprint = defaults('claude', 'loop')
  blueprint.verification = { command: 'npm test', browser: true, cycles: 1 }
  const r = {
    config: config.parse(blueprint),
    scopeVersion: 1,
    step: 3,
    hasPatch: true,
    previewTree: 'abc',
    plan: { criteria: [{ criterion: 'Save', check: 'reload' }] },
    checks: [{ tree: 'abc', command: 'npm test', exit: 0, output: 'ok' }],
    title: 'Feature',
  }
  r.history = [3, 4].map((step) => ({
    step,
    tree: 'abc',
    text: 'checked',
    verdict: {
      blockers: [],
      risks: [],
      results: step === 3 ? [{ id: 1, status: 'pass', evidence: 'test passes' }] : [],
    },
  }))
  return r
}

test('verification follows the frozen write and review groups and validates browser plans', () => {
  const r = run()
  assert.deepEqual(policy(r).review, [3, 4])
  assert.equal(policy(r).spec, 1)
  r.step = 1
  assert.match(contract(r), /factoryPlan/)
  const parse = (steps) =>
    decode(
      JSON.stringify({ factoryPlan: { ...r.plan, report: 'Scope', browser: { steps } } }),
      r,
      null,
      'plan',
    )
  for (const text of [
    'click Save',
    'shell npm test',
    'reload\nfetch https://example.com',
    'press F5\nexpect ok',
  ])
    assert.throws(() => parse(text))
  assert.equal(parse('click Save\nreload\nexact Saved').fields.plan.browser.video, true)
  assert(parse('press Tab\nfocused Save\ndisabled Undo\nenabled Save'))
  r.config.agents[3].visual = { path: '/', steps: 'exact Human', video: true }
  assert.equal(
    decode(JSON.stringify({ factoryPlan: { ...r.plan, report: 'Scope' } }), r, null, 'plan').fields.plan
      .browser,
    undefined,
  )
  r.config.agents.splice(3, 2)
  assert.equal(config.safeParse(r.config).success, false)
})

test('one result per criterion, no duplicate ids, no substitution for human questions', () => {
  const r = run()
  const read = (results) =>
    decode(
      JSON.stringify({ factoryReview: { report: 'ok', results, risks: [], blockers: [] } }),
      r,
      null,
      'review',
    )
  const a = { id: 1, status: 'pass', evidence: 'e' }
  for (const rows of [[], [a, a], [{ ...a, id: 2 }], [{ ...a, status: 'maybe' }]])
    assert.throws(() => read(rows))
  assert.equal(read([a]).fields.verdict.results.length, 1)
  assert.equal(
    decode('{"factoryQuestions":[{"question":"Which audience?"}]}', r, null, 'review').questions.length,
    1,
  )
  assert.throws(() => decode('{"factoryQuestions":[]}', r, null, 'review'))
  assert.throws(() => decode('{factoryQuestions:[{"question":"Target?"}]}', r, null, null))
})

test('a failed test, a blocker or a failed criterion returns to editing and stops at the retry bound', () => {
  for (const fail of [
    (r) => {
      r.checks[0].exit = 1
    },
    (r) => {
      r.history[1].verdict.blockers.push('Focus lost')
    },
    (r) => {
      r.history[0].verdict.results[0].status = 'fail'
    },
    (r) => {
      r.plan.browser = { steps: 'exact Saved' }
    },
  ]) {
    const r = run()
    r.config.verification.browser = false
    fail(r)
    assert.equal(resolveReview(r), 'revise')
    assert(r.rework)
    assert.equal(r.step, 2)
    r.step = 3
    assert.equal(resolveReview(r), 'hold')
    assert(reviewProblem(r))
    assert.equal(r.corrections, 1)
  }
})
test('missing evidence waits for a same-tree recheck without wasting editing cycles', () => {
  for (const browser of [false, true]) {
    const r = run()
    r.config.verification.browser = browser
    const item = r.history[0].verdict.results[0]
    item.status = 'unverified'
    if (browser) {
      assert.equal(resolveReview(r), 'expand')
      r.expandedTree = r.previewTree
    }
    assert.equal(resolveReview(r), 'hold')
    assert.equal(r.step, 3)
    assert.equal(r.corrections, undefined)
    assert.ok(r.review.evidenceOnly)
    assert.match(reviewProblem(r), /evidence/i)
    item.status = 'pass'
    assert.equal(resolveReview(r), 'pass')
    assert.equal(reviewProblem(r), '')
  }
})
test('real defects alongside missing evidence still return to the editor', () => {
  const r = run()
  r.config.verification.browser = false
  r.history[0].verdict.results[0].status = 'unverified'
  r.history[1].verdict.blockers.push('Missing label')
  assert.equal(resolveReview(r), 'revise')
  assert.equal(r.corrections, 1)
})
test('a manual editing gate is never silently bypassed', () => {
  const r = run()
  r.config.agents[2].gate = true
  r.checks[0].exit = 1
  assert.equal(resolveReview(r), 'hold')
  assert.equal(r.step, 3)
})
test('failed, missing or stale proof blocks delivery even if the agents recommend approval', () => {
  const r = run()
  assert.equal(resolveReview(r), 'pass')
  assert.equal(reviewProblem(r), '')
  assert.match(draftText(r), /npm test · exit 0/)
  r.evidence = [{ tree: 'abc', error: 'bad' }]
  assert(reviewProblem(r))
  r.evidence = []
  r.previewTree = 'other'
  assert(reviewProblem(r))
  assert.throws(() => resolveReview(r))
  r.previewTree = 'abc'
  r.checks = []
  assert(reviewProblem(r))
})

test('quota delays are bounded, survive serialization, and never replay side effects or incomplete writes', () => {
  assert.equal(providerError('Provider rate limit').quota, true)
  assert.equal(providerError('Invalid login').quota, undefined)
  const r = { ...run(), resilient: true, checkpoint: 'input' }
  assert(recover(r, 'quota', 100000, 100))
  assert.equal(r.status, 'Queued')
  assert.equal(r.recovery.retryAt, 105000)
  const copy = JSON.parse(JSON.stringify(r))
  for (let i = 0; i < 4; i++) assert(recover(copy, 'quota'))
  assert.equal(recover(copy, 'quota'), false)
  for (const changes of [
    { committing: true },
    { shipping: true },
    { publishCommit: 'commit' },
    { externalAction: true },
    { resilient: false },
    { checkpoint: null },
  ]) {
    assert.equal(recover({ ...r, ...changes }, 'restart'), false)
  }
  r.config.mcp = [{ stages: ['Verify'] }]
  assert.equal(recover(r, 'restart'), false)
  r.checkpoint = 'joined'
  assert(recover(r, 'restart'))
})

test('missing browser evidence triggers one extra verification on the same tree, with no editor call', () => {
  const r = run()
  r.history[0].verdict.results[0].status = 'unverified'
  assert.equal(resolveReview(r), 'expand')
  assert.equal(r.step, 3)
  assert(r.expand)
  r.expandedTree = r.previewTree
  assert.equal(resolveReview(r), 'hold')
})

test('only an admin can retarget a failed generated action and no assertion can change', async () => {
  const { correctTarget } = await import('../server/verification.js')
  const { failedTarget } = await import('../src/delivery.js')
  const r = run()
  const actor = { role: 'admin', name: 'Team' }
  const plan = { steps: 'click-css .row\nexact Saved', path: '/', video: true }
  r.plan.browser = plan
  r.reviewGate = true
  r.status = 'Failed'
  const item = {
    id: 'attempt',
    stage: 'Verify',
    tree: 'abc',
    plan,
    error: 'Step 1 failed · click-css .row · Command timed out',
  }
  r.evidence = [item]
  const target = { selector: '.request:first-child', evidence: 'attempt' }
  assert(failedTarget(r))
  assert.throws(() => correctTarget(r, target, { role: 'operator' }))
  assert.throws(() => correctTarget(r, { ...target, evidence: 'old' }, actor))
  assert.throws(() => correctTarget(r, { ...target, selector: 'button\nreload' }, actor))
  item.error = 'Step 2 failed · exact Saved'
  assert.throws(() => correctTarget(r, target, actor))
  item.error = 'Step 1 failed · click-css .row'
  r.config.agents[3].visual = plan
  assert.throws(() => correctTarget(r, target, actor))
  delete r.config.agents[3].visual
  correctTarget(r, target, actor)
  assert.equal(r.plan.browser.steps, 'click-css .request:first-child\nexact Saved')
  assert.equal(item.plan.steps, 'click-css .row\nexact Saved')
  assert.equal(r.activity.length, 1)
  assert.equal(failedTarget(r), undefined)
})
test('draft uses the reviewed criteria and latest identical browser attempts while keeping different viewports', async () => {
  const r = run()
  resolveReview(r)
  const item = {
    stage: 'Verify',
    by: 'Lens',
    tree: 'abc',
    plan: { steps: 'exact Saved', video: true, path: '/' },
  }
  r.evidence = [
    { ...item, error: 'old failure' },
    item,
    { ...item, plan: { ...item.plan, mobile: true } },
  ]
  const text = draftText(r)
  assert.match(text, /pass · Save/)
  assert.match(text, /390px/)
  assert.match(text, /Desktop/)
  assert.doesNotMatch(text, /old failure/)
  assert.equal(r.evidence.length, 3)
})

test('bad generated selector pauses instead of spending revisions changing the product to fit the test', async () => {
  const { correctTarget } = await import('../server/verification.js')
  const r = run()
  r.status = 'Running'
  r.reviewGate = true
  const plan = {
    path: '/',
    video: true,
    steps: 'click-css .row\nexact Saved\nreload\nclick-css .row\nexact Saved',
  }
  r.plan.browser = plan
  r.evidence = [
    {
      id: 'prior',
      stage: 'Verify',
      tree: 'abc',
      plan,
      error: 'Step 1 failed · click-css .row · Command timed out',
    },
  ]
  assert.equal(resolveReview(r), 'hold')
  assert.equal(r.corrections, undefined)
  const change = () =>
    correctTarget(
      r,
      { selector: '#requests button:first-child', evidence: 'prior' },
      { role: 'admin', name: 'Team' },
    )
  assert.throws(change)
  r.status = 'Waiting'
  change()
  assert.equal(r.plan.browser.steps, plan.steps.replaceAll('.row', '#requests button:first-child'))
})
