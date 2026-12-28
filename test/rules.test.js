import test from 'node:test'
import assert from 'node:assert/strict'
import { updateRules, applyRules, memoryContext, checkRules } from '../server/rules.js'
const owner = { name: 'Test', owner: true }
const rule = {
  version: 0,
  stage: 'Verify',
  source: 'external',
  kind: 'memory',
  text: 'Check the dialog',
  archived: false,
}
const config = {
  agents: [
    { stage: 'Verify', enabled: true },
    { stage: 'Sign off', enabled: true, gate: true },
  ],
}
test('rules require the owner, valid answer provenance and enabled stages', () => {
  const f = { config, runs: [] }
  assert.throws(() => updateRules(f, { role: 'admin' }, rule), /owner/)
  assert.throws(() => updateRules(f, owner, { ...rule, stage: 'Old' }), /enabled/)
  assert.throws(
    () => updateRules(f, owner, { ...rule, answer: { run: crypto.randomUUID(), at: 1, index: 0 } }),
    /answer/,
  )
  assert.throws(() => updateRules(f, owner, { ...rule, kind: 'approval', stage: '' }), /stage/)
})
test('source filters and stages limit memory while review policies preserve other gates', () => {
  const f = { config }
  updateRules(f, owner, rule)
  updateRules(f, owner, { ...rule, kind: 'approval' })
  assert.throws(() => checkRules(f.rules, { agents: [] }), /archive/)
  const r = { config: structuredClone(config), source: 'Linear' }
  applyRules(f, r)
  assert.equal(memoryContext(r, 'Triage').length, 0)
  assert.match(memoryContext(r, 'Verify')[0], /Check the dialog/)
  assert.ok(r.config.agents.every((a) => a.gate))
  const manual = { config: structuredClone(config), source: 'Manual' }
  applyRules(f, manual)
  assert.deepEqual(manual.rules, [])
  assert.ok(!manual.config.agents[0].gate)
})
