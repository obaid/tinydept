import assert from 'node:assert/strict'
import test from 'node:test'
import { today } from '../src/attention.js'
const parent = { id: 'p', number: 1, status: 'Waiting', updated: 1 }
const child = {
  id: 'c',
  status: 'Blocked',
  updated: 2,
  blockers: [{ id: 'p', run: 1, until: 'merged' }],
}
test('one decision across multiple dependent runs without hiding history', () => {
  const s = today([parent, child, { ...child, id: 'second' }])
  assert.deepEqual(s.decisions, [parent])
  assert.equal(s.all.length, 3)
  assert.equal(s.automatic.length, 2)
  assert.equal(s.dependents.get('p').length, 2)
  assert.match(s.reasons.get('c'), /#1 to merge/)
})
test('manual release, missing parent, PR drift and failures still need a person', () => {
  for (const p of [
    null,
    { status: 'Failed' },
    { status: 'Cancelled' },
    { status: 'Completed' },
    { shipError: 'error' },
    { pr: 'x', pull: { matches: false } },
    { pr: 'x', pull: { state: 'CLOSED' } },
  ]) {
    assert.ok(today([child, ...(p ? [{ ...parent, ...p }] : [])]).decisions.includes(child))
  }
  assert.equal(
    today([parent, { ...child, blockers: [...child.blockers, { id: 'p', until: 'confirmed' }] }])
      .decisions.length,
    2,
  )
  assert.equal(
    today([
      parent,
      { ...child, mergeWait: 'Unable to verify the PR on GitHub. Retrying automatically.' },
    ]).decisions.length,
    2,
  )
})
test('approval alone never counts as a merge', () => {
  const p = { ...parent, status: 'Completed', pr: 'url', approval: {}, updated: Date.now() }
  assert.equal(today([p, child]).automatic.length, 2)
  assert.equal(today([{ ...p, pull: { matches: true, state: 'MERGED' } }]).handled.length, 1)
})
