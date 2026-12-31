import { test } from 'node:test'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import {
  learningSuggestions,
  learningView,
  captureLearning,
  learningContext,
  updateLearning,
  reconcileLearning,
} from '../server/learning.js'
import { applyRules } from '../server/rules.js'

const owner = { name: 'Operator', owner: true }
const config = {
  agents: [
    { stage: 'Spec', enabled: true, optional: true },
    { stage: 'Verify', enabled: true },
    { stage: 'Draft', enabled: false },
  ],
}
const base = {
  title: 'Queue',
  entry: 'Three items',
  behavior: 'Focus stays in the queue',
  steps: 'Tab to Next, press Enter twice.',
  pitfalls: 'Counting alone is insufficient.',
  evidence: 'Show both directions',
  stages: ['Verify'],
}
const run = (number, history = []) => ({
  id: randomUUID(),
  number,
  config: structuredClone(config),
  history,
  source: 'Manual',
})
const factory = (runs = []) => ({ id: randomUUID(), runs, config: structuredClone(config), version: 2 })
const correction = {
  user: true,
  at: 32,
  step: 1,
  author: 'Operator',
  text: 'The end of the queue should keep focus.',
}
const finding = (tree, at = 31) => ({
  step: 1,
  at,
  tree,
  verdict: { blockers: ['Keyboard focus lost'], results: [] },
})
const submit = (f, values) =>
  updateLearning(f, owner, { version: f.learning?.version || 0, configVersion: f.version, ...values })

test('suggestions use attributed change requests and repeated findings, with revision evidence', () => {
  const one = run(1, [
    { text: 'Unstructured report' },
    finding('abc'),
    finding('abc', 33),
    correction,
    { ...correction, approvedGroup: 'Spec' },
    { ...correction, decisions: [] },
    { ...correction, managerShift: '001', text: 'Gather more proof.' },
    finding(undefined),
    { paused: true, ...finding('def') },
  ])
  const two = run(2, [
    {
      step: 1,
      at: 35,
      tree: 'def',
      verdict: { results: [{ status: 'fail', evidence: 'keyboard   FOCUS lost' }] },
    },
  ])
  const f = factory([one, { ...two, benchmark: true }])
  assert.equal(learningSuggestions(f).length, 1)
  assert.equal(learningSuggestions(f)[0].text, correction.text)
  f.runs.unshift(two)
  const rows = learningSuggestions(f)
  assert.equal(rows.length, 2)
  assert.equal(rows[0].kind, 'finding')
  assert.deepEqual(
    rows[0].refs.map((r) => r.tree),
    ['def', 'abc'],
  )
  assert.equal(rows[1].refs[0].tree, 'abc')
  assert.equal(rows[1].refs[0].index, 3)
  assert.equal(f.learning, undefined)
  assert.equal(f.rules, undefined)
  const incoming = run(3)
  captureLearning(f, incoming)
  assert.equal(incoming.learned, undefined)
})

test('stale, unscoped or forged decisions cannot change checks or approval rules', () => {
  const f = factory([run(1, [correction])])
  const suggestion = learningSuggestions(f)[0].id
  const payload = { action: 'save', check: base, suggestion, version: 0, configVersion: 2 }
  for (const actor of [{ role: 'admin' }, { ...owner, control: true }]) {
    assert.throws(() => updateLearning(f, actor, payload), /owner/)
    assert.equal(learningView(f, actor).suggestions, undefined)
  }
  assert.throws(() => submit(f, { ...payload, configVersion: 1 }), /changed/)
  assert.throws(() => submit(f, { ...payload, suggestion: '0'.repeat(64) }), /current suggestion/)
  assert.throws(() => submit(f, { ...payload, by: 'attacker' }))
  assert.throws(() => submit(f, { ...payload, check: { ...base, command: 'deploy' } }))
  assert.throws(() => submit(f, { ...payload, check: { ...base, stages: ['Draft'] } }), /enabled/)
  assert.throws(
    () => submit(f, { ...payload, check: { ...base, stages: ['Verify', 'Verify'] } }),
    /enabled/,
  )
  assert.equal(f.learning, undefined)
  f.runs[0].history[0] = { ...correction, text: 'New evidence' }
  assert.throws(() => submit(f, payload), /current suggestion/)
  assert.equal(f.rules, undefined)
})

test('queue-time snapshots pin only active check content, history and source data stay local', () => {
  const f = factory([run(1, [correction])])
  const suggestion = learningSuggestions(f)[0].id
  submit(f, { action: 'save', check: base, suggestion })
  const first = f.learning.checks[0]
  assert.equal(first.origin[0].run, f.runs[0].id)
  assert.deepEqual(learningView(f, owner).suggestions, [])
  const old = run(2)
  captureLearning(f, old)
  assert.deepEqual(learningContext(old, 'Spec'), [])
  assert.match(learningContext(old, 'Verify')[0], /reference data/)
  assert.match(learningContext(old, 'Verify')[0], /Tab to Next/)
  assert.equal(old.learned[0].origin, undefined)
  assert.equal(old.learned[0].by, undefined)
  assert.doesNotMatch(JSON.stringify(old), /end of the queue/)
  const id = first.id
  submit(f, { action: 'save', id, check: { ...base, steps: 'Changed procedure' } })
  assert.equal(f.learning.checks[0].history[0].version, 1)
  assert.equal(learningView(f, { role: 'operator' }).checks[0].history, undefined)
  assert.equal(learningView(f, { role: 'operator' }).checks[0].origin, undefined)
  const newer = run(3)
  captureLearning(f, newer)
  assert.equal(newer.learned[0].version, 2)
  assert.match(learningContext(newer, 'Verify')[0], /Changed procedure/)
  assert.throws(() => submit(f, { action: 'archive', id, version: 1 }), /changed/)
  submit(f, { action: 'archive', id })
  const afterArchive = run(4)
  captureLearning(f, afterArchive)
  assert.equal(afterArchive.learned, undefined)
  assert.equal(learningView(f, { role: 'viewer' }).checks.length, 0)
  assert.match(learningContext(old, 'Verify')[0], /Tab to Next/)
  submit(f, { action: 'save', check: base, id })
  assert.equal(f.learning.checks[0].version, 4)
  assert.equal(f.learning.checks[0].history.length, 3)
  assert.equal(f.learning.checks[0].archived, false)
})

test('removed or disabled stages cannot regain knowledge on a later blueprint edit', () => {
  const f = factory()
  submit(f, { action: 'save', check: { ...base, stages: ['Spec', 'Verify'] } })
  reconcileLearning(f, { agents: [config.agents[0]] })
  assert.deepEqual(f.learning.checks[0].stages, ['Spec'])
  reconcileLearning(f, config)
  assert.deepEqual(f.learning.checks[0].stages, ['Spec'])
  for (const extra of [{ skipSpec: true }, { benchmark: true }, { reviewOnly: true }]) {
    const r = { ...run(1), ...extra }
    captureLearning(f, r)
    assert.equal(r.learned, undefined)
  }
  reconcileLearning(f, { agents: [{ stage: 'Spec', enabled: false }] })
  assert.equal(f.learning.checks[0].archived, true)
})

test('only the reviewed rule type can affect a later run and dismissals are reversible', () => {
  for (const kind of ['memory', 'approval']) {
    const f = factory([run(1, [correction])])
    const suggestion = learningSuggestions(f)[0].id
    submit(f, { action: 'dismiss', suggestion })
    assert.equal(learningView(f, owner).suggestions.length, 0)
    submit(f, { action: 'reopen', suggestion })
    assert.equal(learningView(f, owner).suggestions[0].id, suggestion)
    const input = {
      action: 'rule',
      kind,
      stage: 'Spec',
      source: 'manual',
      text: 'Owner decision',
      suggestion,
    }
    assert.throws(() => submit(f, { ...input, stage: 'Disabled' }), /enabled/)
    assert.equal(f.rules, undefined)
    submit(f, input)
    assert.equal(f.rules.length, 1)
    assert.equal(f.rules[0].text, 'Owner decision')
    assert.equal(f.rules[0].id, f.learning.decisions[0].target)
    const r = run(2)
    applyRules(f, r)
    assert.equal(!!r.config.agents[0].gate, kind === 'approval')
    assert.equal(f.runs[0].config.agents[0].gate, undefined)
    assert.throws(() => submit(f, input), /current suggestion/)
  }
})
