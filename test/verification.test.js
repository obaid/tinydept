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
      r.evidence = [
        {
          tree: 'abc',
          stage: 'Verify',
          plan: r.plan.browser,
          error: 'Step 1 failed · exact Saved · Expected text not found',
          failure: 'check',
        },
      ]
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

test('agent watchdog uses activity, not wall time or noisy status lines', async (t) => {
  const { watchAgent } = await import('../server/recovery.js')
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const r = { ...run(), activeSteps: [3, 4], checkpoint: 'input', resilient: true }
  r.config.stallMinutes = 1
  let stalls = 0
  const cb = () => {
    stalls++
  }
  const a = watchAgent(r, 'claude', cb)
  const b = watchAgent({ ...r, step: 4 }, 'codex', cb)
  t.mock.timers.tick(44000)
  a.progress({ type: 'assistant' })
  b.progress({ type: 'item.completed' })
  t.mock.timers.tick(17000)
  assert.equal(stalls, 0)
  a.progress({ type: 'system' })
  b.stop()
  t.mock.timers.tick(44000)
  assert.equal(stalls, 1)
  a.stop()
  for (const changes of [
    { asking: true },
    { reviewingBrowser: true },
    { benchmark: true },
    { resilient: false },
    { checkpoint: 'joined' },
    { activeSteps: [] },
    { config: { stallMinutes: 0 } },
  ])
    assert.equal(watchAgent({ ...r, ...changes }, 'claude', cb), undefined)
})

test('a stalled group replays at most once and never crosses a side-effect boundary', () => {
  const r = { ...run(), resilient: true, checkpoint: 'input', activeSteps: [3, 4], status: 'Running' }
  for (const extra of [
    { externalAction: true },
    { pr: {} },
    { shipping: true },
    { publishCommit: 'sha' },
    { paused: true },
    { managerRecheck: true },
    { questions: [{}] },
    { committing: true },
    { checkpoint: 'joined' },
    { config: { ...r.config, mcp: [{ stages: ['Accessibility'] }] } },
  ]) {
    assert.equal(recover({ ...r, ...extra }, 'stall'), false, JSON.stringify(extra))
  }
  assert(recover(r, 'stall', undefined, 100))
  assert.equal(r.status, 'Queued')
  assert.equal(r.recovery.retryAt, 2100)
  assert.equal(r.recovery.reason, 'stall')
  assert.equal(r.step, 3)
  assert.equal(r.activeSteps, undefined)
  assert.equal(recover(JSON.parse(JSON.stringify(r)), 'stall'), false)
})

test('incomplete measurements, ambiguous targets and unavailable previews hold for review', () => {
  for (const item of [
    undefined,
    { failure: 'timeout', error: 'Command timed out' },
    { failure: 'preview', error: 'Preview unavailable' },
    { failure: 'check', error: 'Multiple visible matches' },
    { widths: [] },
  ]) {
    const r = run()
    r.config.verification.responsive = true
    r.plan.browser = { steps: 'exact Saved', responsive: true }
    if (item) r.evidence = [{ stage: 'Verify', tree: 'abc', plan: r.plan.browser, ...item }]
    assert.equal(resolveReview(r), 'hold')
    assert.equal(r.corrections, undefined)
  }
})

test('layout failures carry evidence to the configured editor and never auto-approve', () => {
  const r = run()
  r.plan.browser = { steps: 'exact Saved', responsive: true }
  r.config.agents[2].name = 'Taylor'
  r.config.agents[3].name = 'Lin'
  r.evidence = [
    {
      tree: 'abc',
      stage: 'Verify',
      plan: r.plan.browser,
      failure: 'check',
      error: 'Layout failed at 761px · Horizontal overflow by 25px',
    },
  ]
  assert.equal(resolveReview(r), 'revise')
  assert.match(r.rework, /Lin → Taylor.*abc/)
  assert.match(r.rework, /761px/)
  assert.deepEqual(r.reviews[0].handoff, { from: 'Lin', to: 'Taylor' })
  assert.equal(r.config.agents[3].gate, true)
  r.step = 3
  assert.equal(resolveReview(r), 'hold')
})

test('responsive verification prioritizes named sizes and regression widths over newly discovered CSS', async () => {
  const { sampleWidths, layoutWidths } = await import('../server/browser-exercise.js')
  const { layoutPlan } = await import('../server/verification.js')
  const r = run()
  r.plan.criteria[0].widths = [320, 768]
  r.plan.criteria[0].criterion = 'Fits at 820px'
  r.evidence = [
    { tree: 'older', stage: 'Verify', widths: [{ width: 1024, problem: 'Clipped' }, { width: 1153 }] },
    { tree: 'older', stage: 'Other', widths: [{ width: 1180, problem: 'Clipped' }] },
  ]
  const check = layoutPlan(r, r.config.agents[3], { responsive: true, widths: [1280, 768] })
  assert.deepEqual(check.widths, [320, 768, 820, 1024, 1280])
  const sizes = sampleWidths(
    check.widths,
    Array.from({ length: 100 }, (_, i) => 400 + i),
  )
  assert.equal(sizes.length, 32)
  assert.ok([...check.widths, ...layoutWidths].every((w) => sizes.includes(w)))
  assert.ok([1023, 1024, 1025].every((w) => sampleWidths([], [1024]).includes(w)))
  assert.throws(() =>
    sampleWidths(
      Array.from({ length: 32 }, (_, i) => 700 + i),
      [],
    ),
  )
})

test('a positive verdict needs complete captures and matching failure injection for this revision', async () => {
  const { sampleWidths } = await import('../server/browser-exercise.js')
  const { verificationHold } = await import('../src/delivery.js')
  const r = run()
  r.status = 'Waiting'
  r.reviewGate = true
  r.plan.criteria[0].via = 'browser'
  r.plan.criteria[0].widths = [768]
  const plan = (r.plan.browser = {
    responsive: true,
    video: true,
    steps: 'fail-next PATCH /api/deals/\nclick Save\nexact Try again',
  })
  const sizes = sampleWidths([768], [1024])
  const evidence = {
    id: 'current',
    stage: 'Verify',
    tree: 'abc',
    plan,
    sizes,
    widths: sizes.map((width) => ({ width, frame: true })),
    faults: [{ step: 1, method: 'PATCH', status: 503 }],
  }
  for (const missing of [
    { faults: [] },
    { widths: evidence.widths.slice(1) },
    { widths: evidence.widths.map((w) => ({ ...w, frame: w.width !== 1024 })) },
    { sizes: [...sizes, 1536] },
    { tree: 'old' },
  ]) {
    const copy = structuredClone(r)
    copy.evidence = [{ ...evidence, ...missing }]
    assert.equal(resolveReview(copy), 'hold')
    assert.equal(verificationHold(copy), 'Needs evidence')
    assert.ok(reviewProblem(copy))
  }
  r.evidence = [evidence]
  assert.equal(resolveReview(r), 'pass')
  assert.equal(verificationHold(r), '')
  assert.equal(r.review.results[0].proof, 'current')
  r.evidence = []
  assert.match(reviewProblem(r), /evidence is missing/)
})

test('failure injection requires a local write, immediate trigger and a subsequent assertion', async () => {
  const { visualCheck } = await import('../server/schema.js')
  const parse = (steps) => visualCheck.safeParse({ path: '/', steps }).success
  for (const bad of ['GET /api/foo', 'PATCH https://example.test/', 'PUT //foo', 'POST /api/?token'])
    assert.equal(parse('fail-next ' + bad + '\nclick Save\nexact Error'), false)
  assert.equal(parse('fail-next POST /api/foo\nclick Save'), false)
  assert.equal(parse('fail-next PUT /api/foo\nreload\nexact Error'), false)
  assert.equal(parse('fail-next PATCH /api/foo/\nselect #stage = Won\nvalue #stage = Open'), true)
})

test('a layout-only failure preserves proven interactions and does not trigger redundant evidence work', () => {
  const r = run()
  r.plan.criteria[0].via = 'browser'
  const plan = (r.plan.browser = { responsive: true, steps: 'click Save\nexact Saved' })
  r.evidence = [
    {
      id: 'proof',
      stage: 'Verify',
      tree: 'abc',
      plan,
      failure: 'check',
      error: 'Layout failed at 1024px · clipped',
    },
  ]
  assert.equal(resolveReview(r), 'revise')
  assert.equal(r.review.results[0].status, 'pass')
  assert.equal(r.review.results[0].proof, 'proof')
  assert.equal(r.expand, undefined)
  assert.equal(r.corrections, 1)
})

test('missing, empty and superseded review files prevent a release', async (t) => {
  const { checkArtifacts } = await import('../server/visual.js')
  const { mkdtemp, rm, writeFile } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { randomUUID } = await import('node:crypto')
  const dir = await mkdtemp(join(tmpdir(), 'tinydept-proof-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const id = randomUUID()
  const r = {
    previewTree: 'abc',
    review: { proofIds: [id] },
    evidence: [{ id, tree: 'abc', plan: { video: true }, widths: [{ width: 1024, frame: true }] }],
  }
  for (const suffix of ['.png', '.webm', '-1024.png']) {
    const path = join(dir, id + suffix)
    assert.equal(await checkArtifacts(dir, r), false)
    await writeFile(path, '')
    assert.equal(await checkArtifacts(dir, r), false)
    await writeFile(path, 'present')
  }
  assert.equal(await checkArtifacts(dir, r), true)
  r.previewTree = 'other'
  assert.equal(await checkArtifacts(dir, r), false)
})
