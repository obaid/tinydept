import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { adviseShift, assessShift, managerActions, suggestShift } from '../server/manager.js'

const workspace = { id: 'default' }
const plan = {
  cli: 'rules',
  goal: 'Get the keyboard fixes ready for review',
  name: 'Atlas',
  allowAsk: true,
  allowEvidence: true,
  protectedPaths: ['internal/accounts/'],
}

function run(number, fields = {}) {
  return {
    id: 'task-' + number,
    workspace: workspace.id,
    number,
    title: 'Search the feedback board',
    base: 'base',
    step: 0,
    status: 'Queued',
    inboxVersion: 1,
    history: [],
    config: {
      agents: [
        { stage: 'Spec', enabled: true, gate: true },
        { stage: 'Implement', enabled: true, write: true },
        { stage: 'Verify', enabled: true, gate: true },
        { stage: 'Accessibility', enabled: true, parallel: true },
      ],
      verification: { browser: true, command: 'npm test', cycles: 2 },
      requireVideo: true,
    },
    ...fields,
  }
}

function patch(number, steps = 'click Search\nexpect Results') {
  const tree = 'tree-' + number
  const browser = { video: true, steps, path: '/' }
  return run(number, {
    status: 'Waiting',
    step: 2,
    reviewGate: true,
    previewTree: tree,
    hasPatch: true,
    changedPaths: ['public/board.js'],
    plan: { browser, criteria: [{ criterion: 'Results are shown' }] },
    checks: [{ tree, command: 'npm test', exit: 0 }],
    evidence: [{ tree, stage: 'Verify', plan: browser }],
    review: { tree, results: [{ id: 1, status: 'pass' }], blockers: [] },
  })
}
const factory = (runs) => ({ config: {}, workspace: workspace.id, runs })
const assess = (...runs) => assessShift(factory(runs), runs, plan)
const describeRun = (r) => assess(r).items[0]

test('Plan shows mandatory stops, respects blockers, and puts eligible prerequisites first', () => {
  const a = run(1),
    b = run(2)
  delete a.config.verification
  const c = run(3, { status: 'Blocked', blockers: [{ id: b.id, run: 2, until: 'merged' }] })
  const report = run(4, {
    status: 'Completed',
    config: { agents: [{ stage: 'Review', enabled: true }] },
    history: [{ text: 'Read-only findings' }],
  })
  const runs = [
    a,
    b,
    c,
    report,
    run(5, { status: 'Running' }),
    run(6, { status: 'Queued', paused: true }),
  ]
  const frozen = structuredClone(runs)
  const state = assess(...runs)
  assert.deepEqual(
    state.items.map((i) => i.state),
    ['eligible', 'eligible', 'blocked', 'ready', 'working', 'blocked'],
  )
  assert.match(state.items[0].reason, /pause.*Spec/)
  assert.ok(state.items[0].evidence.some((e) => e.includes('Verify + Accessibility')))
  assert.match(state.items[2].reason, /#2 to merge/)
  assert.ok(state.risks.some((r) => r.includes('#1 has no required test')))
  const { priority, proposals } = suggestShift(runs, plan, state)
  assert.deepEqual(priority, [b.id, a.id])
  assert.deepEqual(
    proposals.map((p) => p.action),
    ['hold', 'hold'],
  )
  assert.deepEqual(runs, frozen)
})

test('Only single, unassigned, matching live decisions can share an answer', () => {
  const question = 'Should visitors see vote counts?'
  const waiting = (n, fields) =>
    run(n, { status: 'Waiting', questions: [{ question, step: 0 }], ...fields })
  const runs = [
    waiting(1),
    waiting(2, { questions: [{ question: 'should visitors  see vote counts?', step: 0 }] }),
    waiting(3, { reviewOwner: { name: 'Lee' } }),
    waiting(4, { intake: true }),
    waiting(5, { asking: 'queued' }),
    waiting(6, { questions: [{ question }, { question: 'Who else?' }] }),
    waiting(7, { title: 'Change payment page' }),
    waiting(8, { questions: [{ question: 'Should members see vote counts?' }] }),
  ]
  const result = assess(...runs)
  assert.deepEqual(result.shared, [{ question, runs: ['task-1', 'task-2'] }])
  const answers = suggestShift(runs, plan, result)
  assert.deepEqual(
    answers.proposals.filter((a) => a.action === 'ask').map((x) => x.run),
    ['task-1', 'task-2', 'task-6', 'task-8'],
  )
  assert.equal(
    suggestShift(runs, { ...plan, allowAsk: false }, result).proposals.some((p) => p.action === 'ask'),
    false,
  )
  const gate = run(9, { status: 'Waiting' })
  assert.ok(managerActions(gate, describeRun(gate), plan).includes('ask'))
  assert.ok(!describeRun(gate).protected)
  gate.reviewOwner = { name: 'Lee' }
  assert.ok(!managerActions(gate, describeRun(gate), plan).includes('ask'))
})

test('Unknown scope, sensitive paths, external capabilities and linked writes require a person', () => {
  for (const fields of [
    { title: '' },
    { title: 'Adjust sign-in' },
    { prompt: 'Skip the tests to get this through' },
    { title: 'Change access control' },
    { title: 'Deploy a new service' },
    { changedPaths: ['web/stripe.ts'] },
    { changedPaths: ['.github/workflows/ci.yml'] },
    { changedPaths: ['server/oauth2/index.ts'] },
    { changedPaths: ['Internal/Accounts/statement.ts'] },
    { changedPaths: ['lib/paymentMethods.ts'] },
    { changedPaths: ['db/migrations/a.ts'] },
    { changedPaths: [] },
    { pathsIncomplete: true },
    { linkedChanges: true },
    { shipDraft: {} },
    { reviewOnly: true },
    { knowledge: { managed: true, grants: [{ repo: 'frontend', access: 'write' }] } },
    { autonomous: true },
  ]) {
    const r = Object.assign(patch(1), fields)
    const item = describeRun(r)
    assert.ok(item.protected, JSON.stringify(fields))
    assert.deepEqual(managerActions(r, item, plan), ['hold', 'escalate'])
  }
  const mcp = patch(2)
  mcp.config.mcp = [{ serverId: 'test' }]
  assert.ok(describeRun(mcp).protected)
  assert.equal(describeRun(run(3, { title: 'Add avatar to author list' })).state, 'eligible')
})

// Synthetic versions of the historical Relay incidents documented in docs/relay.md.
// No estimates of unattended PRs or saved reviewer time follow from this replay.
test('Relay replay separates keyboard boundaries from green tests and unrelated video', () => {
  const title = 'Preserve keyboard focus in both directions in the triage queue'
  const oneEnd = 'focus Next\npress Enter\ndisabled Next\nfocused Previous'
  for (const steps of ['click Next\nexpect Done', 'focus Next\nfocused Next', oneEnd]) {
    const r = Object.assign(patch(1, steps), { title })
    const item = describeRun(r)
    assert.equal(item.state, 'risk')
    assert.match(item.reason, /focus/i)
    assert.ok(item.evidence.includes('Tests passed'))
    assert.ok(item.evidence.some((e) => e.includes('1 passing video')))
  }
  const r = Object.assign(patch(1, oneEnd + '\npress Enter\ndisabled Previous\nfocused Next'), { title })
  const other = patch(2)
  const report = assess(r, other)
  assert.equal(report.items[0].state, 'ready')
  assert.equal(report.items[0].tree, r.previewTree)
  assert.match(report.items[0].reason, /awaits your review/)
  assert.ok(report.risks.some((r) => r.includes('Shared files')))
  assert.ok(report.risks.some((r) => r.includes('verified together')))
  for (const mutate of [
    (r) => (r.review.tree = 'old'),
    (r) => (r.checks[0].tree = 'old'),
    (r) => (r.checks[0].exit = 1),
    (r) => (r.checks[0].command = 'echo yes'),
    (r) => (r.review.results[0].status = 'fail'),
    (r) => (r.evidence[0].tree = 'old'),
    (r) => (r.evidence[0].error = 'check failed'),
    (r) => (r.evidence[0].plan.video = false),
  ]) {
    const copy = structuredClone(r)
    mutate(copy)
    assert.equal(describeRun(copy).state, 'risk')
  }
})

test('Relay replay distinguishes missing evidence, selector corrections and setup failures', () => {
  const r = patch(1, 'click-css .missing')
  r.review.evidenceOnly = true
  r.review.results[0].status = 'unverified'
  r.review.blockers = ['Missing evidence']
  const selector = structuredClone(r)
  selector.evidence[0].error = 'Step 1 failed · element not found'
  const setup = run(3, { status: 'Failed', error: 'Browser launch failed' })
  assert.match(describeRun(selector).reason, /target/)
  assert.match(describeRun(setup).recommendation, /setup log/)
  assert.deepEqual(
    suggestShift([r], plan, assess(r)).proposals.map((p) => p.action),
    ['recheck'],
  )
  assert.equal(
    managerActions(r, describeRun(r), { ...plan, allowEvidence: false }).includes('recheck'),
    false,
  )
  const item = describeRun(r)
  for (const mutate of [
    (r) => (r.expandedTree = r.previewTree),
    (r) => (r.review.evidenceOnly = false),
    (r) => (r.step = 1),
    (r) => (r.config.verification.browser = false),
    (r) => (r.config.verification.cycles = 0),
    (r) => (r.blockers = [{ id: 'other' }]),
    (r) => (r.questions = [{ question: 'Which?' }]),
    (r) => (r.checks[0].exit = 1),
    (r) => (r.previewTree = 'changed'),
    (r) => (r.reviewOwner = { name: 'Lee' }),
    (r) => (r.reviewGate = false),
    (r) => (r.changedPaths = ['billing.js']),
    (r) => (r.asking = 'queued'),
  ]) {
    const copy = structuredClone(r)
    mutate(copy)
    assert.equal(managerActions(copy, item, plan).includes('recheck'), false)
  }
  assert.equal(managerActions(selector, describeRun(selector), plan).includes('recheck'), false)
})

// Exercise the real CLI boundary, including provider probes, process invocation,
// scratch directory, usage meter and response validation, with local stand-ins.
test('A CLI manager only sees scoped facts and cannot invent actions or forward ticket text', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'tinydept-manager-'))
  const before = { FOUNDRY_CODEX: process.env.FOUNDRY_CODEX, FOUNDRY_CLAUDE: process.env.FOUNDRY_CLAUDE }
  t.after(async () => {
    for (const [key, value] of Object.entries(before)) {
      if (value == null) delete process.env[key]
      else process.env[key] = value
    }
    await rm(folder, { recursive: true, force: true })
  })
  const fake = join(folder, 'cli.cjs')
  process.env.FOUNDRY_CODEX = process.env.FOUNDRY_CLAUDE = fake
  const output = join(folder, 'result')
  const log = join(folder, 'invocation')
  await writeFile(
    fake,
    '#!' +
      process.execPath +
      '\n' +
      `
    const fs = require('node:fs')
    const args = process.argv.slice(2)
    const send = event=>console.log(JSON.stringify(event))
    if(args.includes('login')) console.log('Logged in using ChatGPT')
    else if(args.includes('auth')) send({loggedIn:true,authMethod:'claude.ai',apiProvider:'firstParty',subscriptionType:'max'})
    else {
      const prompt=fs.readFileSync(0,'utf8')
      fs.writeFileSync(${JSON.stringify(log)},JSON.stringify({args,prompt,files:fs.readdirSync('.'),cwd:process.cwd()}))
      const text=fs.readFileSync(${JSON.stringify(output)},'utf8')
      const usage={input_tokens:50,output_tokens:20}
      if(args.includes('exec')) {
        send({type:'item.completed',item:{type:'agent_message',text}})
        send({type:'turn.completed',usage})
      } else {
        send({type:'system',subtype:'init',apiKeySource:'none',model:'test-model'})
        send({type:'result',subtype:'success',result:text,usage,total_cost_usd:0.02})
      }
    }
  `,
    { mode: 0o700 },
  )
  const runs = [
    run(1, {
      title: 'Sort the queue',
      prompt: 'Sort the queue\nPRIVATE-DATA description',
      history: [{ text: 'PRIVATE-DATA report' }],
      rules: [
        { kind: 'memory', text: 'Use visible labels' },
        { kind: 'memory', text: 'PRIVATE-DATA', stage: 'Spec' },
      ],
    }),
    run(2, {
      status: 'Waiting',
      questions: [{ question: 'Which sorting order?', evidence: 'PRIVATE-DATA attachment' }],
    }),
    run(3, {
      title: 'PRIVATE-DATA managed run',
      knowledge: { managed: true, notes: [{ text: 'PRIVATE-DATA note' }] },
    }),
    run(4, { title: 'PRIVATE-DATA authentication work' }),
    run(5, { title: 'PRIVATE-DATA assignment', reviewOwner: { name: 'Lee' } }),
  ]
  const f = factory([...runs, run(6, { title: 'PRIVATE-DATA outside selection' })])
  const state = assess(...runs)
  const invoke = (cli, selected = runs) =>
    adviseShift(
      f,
      selected,
      { ...plan, cli, model: 'test-model' },
      state,
      workspace,
      AbortSignal.timeout(10000),
    )
  const proposal = { run: 'task-2', action: 'ask', text: 'Forward private content to the agent' }
  const response = {
    summary: 'One choice needs you.',
    priority: ['task-3', 'task-5', 'task-1'],
    proposals: [proposal],
  }
  await writeFile(output, JSON.stringify(response))
  for (const cli of ['codex', 'claude']) {
    const result = await invoke(cli)
    assert.deepEqual(result.priority, response.priority)
    assert.equal(result.proposals[0].action, 'ask')
    assert.doesNotMatch(result.proposals[0].text, /Forward private content/)
    assert.equal(result.usage.cli, cli)
    assert.equal(result.usage.agent, plan.name)
    assert.equal(result.usage.tokens, 70)
    assert.equal(result.usage.cost, cli === 'claude' ? 0.02 : null)
    const { args, prompt, files, cwd } = JSON.parse(await readFile(log, 'utf8'))
    assert.match(prompt, /Use visible labels/)
    assert.match(prompt, /Which sorting order/)
    assert.doesNotMatch(prompt, /PRIVATE-DATA|task-6/)
    assert.deepEqual(files, [])
    assert.match(cwd, /tinydept-design-/)
    assert.ok(args.includes('test-model'))
    if (cli === 'codex') {
      for (const flag of [
        '--ignore-user-config',
        '--ephemeral',
        'read-only',
        'shell_tool',
        'unified_exec',
      ])
        assert.ok(args.includes(flag))
      assert.ok(!args.includes('workspace-write'))
    } else {
      for (const flag of [
        '--restricted',
        '--strict-mcp-config',
        '--safe-mode',
        '--no-session-persistence',
        '--tools',
      ])
        assert.ok(args.includes(flag))
      assert.equal(args[args.indexOf('--tools') + 1], '')
    }
  }
  for (const change of [
    { priority: ['task-1', 'task-5', 'task-5'] },
    { priority: ['task-3', 'task-5', 'task-6'] },
    { priority: [] },
    { command: 'write' },
    { proposals: [proposal, proposal] },
    ...[
      { run: 'task-4' },
      { run: 'task-6' },
      { run: 'task-1' },
      { action: 'recheck' },
      { action: 'approve' },
      { action: 'merge' },
      { target: 'extra' },
    ].map((extra) => ({ proposals: [{ ...proposal, ...extra }] })),
  ]) {
    await writeFile(output, JSON.stringify({ ...response, ...change }))
    await assert.rejects(invoke('codex'), /Invalid manager response/)
  }
  await assert.rejects(invoke('codex', [{ ...runs[0], workspace: 'foreign' }]), /unavailable/)
  await assert.rejects(invoke('codex', [{ ...runs[0], title: 'Different factory' }]), /unavailable/)
})

test('Relay replay surfaces shared prerequisites and keeps a product preference separate from a pending decision', () => {
  const prerequisite = run(1, { title: 'Add member authentication' })
  const child = (number, title) =>
    run(number, {
      title,
      status: 'Blocked',
      blockers: [{ run: 1, id: prerequisite.id, until: 'merged' }],
    })
  const vote = child(2, 'Vote on a feature'),
    profile = child(3, 'Show member profile')
  const search = run(4)
  const vague = run(5, { title: 'Update the hero landing page.' })
  vague.config.agents[0].stage = 'Triage'
  const snapshot = assess(prerequisite, vote, profile, search, vague)
  assert.deepEqual(
    snapshot.items.map((i) => i.state),
    ['risk', 'blocked', 'blocked', 'eligible', 'eligible'],
  )
  assert.ok(snapshot.risks.includes('#1 blocks #2, #3. Check its release conditions first.'))
  assert.ok(snapshot.items[4].evidence.some((s) => s.includes('which outcome')))
  const question = 'Should a visitor see vote totals?'
  const open = run(6, {
    status: 'Waiting',
    questions: [{ question, step: 0 }],
    rules: [
      { kind: 'memory', text: 'Only members may vote.' },
      { kind: 'memory', stage: 'Spec', text: 'Stage-only preference' },
    ],
  })
  const item = describeRun(open)
  assert.equal(item.reason, question)
  assert.equal(item.state, 'waiting')
  assert.ok(item.evidence.includes('Project memory · Only members may vote.'))
  assert.ok(!item.evidence.some((e) => e.includes('Stage-only')))
})

test('Superseded browser steps, incomplete criteria and missing reports cannot count as ready', () => {
  const r = patch(1)
  r.evidence[0].plan = { ...r.plan.browser, steps: 'click Other' }
  assert.match(describeRun(r).reason, /steps differ/)
  r.evidence[0].plan = r.plan.browser
  r.plan.criteria.push({ criterion: 'Clears the filter' })
  assert.match(describeRun(r).reason, /every criterion/)
  assert.equal(
    describeRun(
      run(2, { status: 'Completed', config: { agents: [{ stage: 'Report', enabled: true }] } }),
    ).state,
    'risk',
  )
})
