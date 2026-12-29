import test from 'node:test'
import assert from 'node:assert/strict'
import { pending, parseQuestions, answer, checkScope, feedbackOrigin } from '../server/inbox.js'
import { groups, scopeEnabled, revisionGroup } from '../src/groups.js'
import { revise } from '../server/stages.js'

test('feedback targets the actual editing group and respects disabled stages and skipped specs', () => {
  const agents = ['Spec', 'Draft', 'Polish', 'Verify', 'Ship'].map((stage, step) => ({
    stage,
    enabled: true,
    optional: step === 0,
    write: [1, 2, 4].includes(step),
    parallel: step === 2,
  }))
  const run = { step: 0, config: { agents } }
  assert.deepEqual(revisionGroup(run), [0])
  run.step = 3
  run.skipSpec = true
  assert.deepEqual(revisionGroup(run), [1, 2])
  agents[1].enabled = false
  assert.deepEqual(revisionGroup(run), [2])
  revise(run)
  assert.equal(run.step, 2)
})

test('feedback drafts require a completed reply from this decision or an explicit manual draft', () => {
  const run = {
    step: 0,
    status: 'Waiting',
    updated: 7,
    base: 'base',
    inboxVersion: 1,
    config: { agents: [{ enabled: true }] },
    discussion: [
      { pause: 4, step: 0, reply: 'Old approval' },
      { pause: 7, step: 0, error: 'Stopped' },
      { pause: 7, step: 0, reply: 'Current approval' },
    ],
  }
  const body = { expected: 7, feedback: 'Make this change', handoff: { from: 2, count: 3 } }
  assert.deepEqual(feedbackOrigin(run, body), { feedbackTurn: 2 })
  assert.deepEqual(feedbackOrigin(run, { ...body, handoff: { from: null, count: 3 } }), {})
  for (const from of [-1, 0, 1, 3, '2', undefined])
    assert.throws(() => feedbackOrigin(run, { ...body, handoff: { from, count: 3 } }))
  for (const feedback of ['', '  ', 'x'.repeat(8001)])
    assert.throws(() => feedbackOrigin(run, { ...body, feedback }))
  for (const changes of [
    { updated: 8 },
    { intake: true },
    { status: 'Failed' },
    { asking: 'queued' },
    { questions: [{}] },
  ])
    assert.throws(() => feedbackOrigin({ ...run, ...changes }, body))
  run.discussion.push({ pause: 7, step: 0, reply: 'Newer reply' })
  assert.throws(() => feedbackOrigin(run, body))
})
test('legacy spec questions stay together and ignore unrelated sections', () => {
  const r = {
    updated: 1,
    status: 'Waiting',
    step: 0,
    config: { agents: [{ enabled: true }] },
    history: [
      {
        step: 0,
        text: '## Decisions needed before implementation\n1. **Which scope?** A choice\n2. **Change the heading?** More context\n## Tests\n1. **Ignore this?**',
      },
    ],
  }
  assert.deepEqual(
    pending(r).map((q) => q.question),
    ['Which scope?', 'Change the heading?'],
  )
  answer(r, { expected: 1, answers: ['Only copy', 'No'] }, 'Reviewer')
  assert.equal(r.status, 'Queued')
  assert.equal(r.history.at(-1).author, 'Reviewer')
  r.status = 'Waiting'
  assert.deepEqual(pending(r), [])
})
test('question format is bounded and accepts fenced JSON, without treating prose as an instruction', () => {
  const parsed = parseQuestions('```json\n{"factoryQuestions":[{"question":"Which account?"}]}\n```', 2)
  assert.deepEqual(parsed, [{ step: 2, question: 'Which account?', options: [] }])
  assert.deepEqual(parseQuestions('Ordinary review. Any questions?', 1), [])
  assert.throws(() => parseQuestions('{"factoryQuestions":[]}', 0))
  assert.throws(() => parseQuestions('{"factoryQuestions":[{"question":" " }]}', 0))
})

test('only task text and submitted human answers support the Triage handoff', () => {
  const r = {
    step: 0,
    prompt: 'Change the hero background to blue.',
    history: [{ text: 'Fix pricing' }],
    discussion: [{ question: 'Should we fix pricing?' }],
  }
  const output = (outcome) => JSON.stringify({ factoryTriage: { outcome, report: '## Plan' } })
  for (const response of ['Fix pricing', output('Fix pricing'), '{"factoryTriage":null}', output('')]) {
    assert.equal(checkScope(response, r).questions[0].step, 0)
  }
  r.history.push({
    user: true,
    decisions: [{ question: 'Fix pricing?', answer: 'Visual redesign only' }],
  })
  assert.ok(checkScope(output('Fix pricing'), r).questions)
  assert.deepEqual(checkScope('```json\n' + output('Visual redesign') + '\n```', r), {
    text: '## Plan',
    outcome: 'Visual redesign',
  })
  assert.equal(checkScope(output('Change the hero background to blue'), r).text, '## Plan')
})

test('scope clarification is configurable and keeps legacy runs and benchmarks intact', () => {
  const first = { enabled: true, stage: 'Triage' }
  const config = { agents: [first, { enabled: true, parallel: true, stage: 'Spec' }] }
  const run = { config, id: 'new', scopeVersion: 1 }
  assert.deepEqual(groups(run), [[0], [1]])
  for (const pinned of [
    { config, id: 'legacy' },
    { ...run, benchmark: {} },
  ]) {
    assert.equal(scopeEnabled(pinned), false)
    assert.deepEqual(groups(pinned), [[0, 1]])
  }
  first.clarify = false
  assert.deepEqual(groups(run), [[0, 1]])
  first.stage = 'Intake'
  first.clarify = true
  assert.deepEqual(groups(run), [[0], [1]])
  first.write = true
  assert.deepEqual(groups(run), [[0, 1]])
})
