import test from 'node:test'
import assert from 'node:assert/strict'
import { pending, parseQuestions, answer, checkScope } from '../server/inbox.js'
import { groups, scopeEnabled } from '../src/groups.js'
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
