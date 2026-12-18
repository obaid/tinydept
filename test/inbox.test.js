import test from 'node:test'
import assert from 'node:assert/strict'
import { pending, parseQuestions, answer } from '../server/inbox.js'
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
