import test from 'node:test'
import assert from 'node:assert/strict'
import { routing, portfolio } from '../server/ownership.js'
const assignment = { id: 'person', name: 'QA' }
const record = { ...assignment, role: 'operator', workspace: 'red', type: 'member' }
const delegate = { name: 'QA', role: 'operator', member: 'person' }
const owner = { name: 'Owner', role: 'admin', owner: true }
test('explicit assignment is bound to one live workspace key with an owner fallback', () => {
  const db = { resources: new Map([['person', record]]) }
  const gate = (actor) => routing(db, 'red', assignment, actor)
  assert.equal(gate(delegate).allowed, true)
  assert.equal(gate(owner).allowed, true)
  assert.equal(gate(owner).mine, false)
  assert.equal(gate({ ...owner, source: 'GitHub' }).allowed, false)
  assert.equal(gate({ ...delegate, member: 'sibling' }).allowed, false)
  assert.equal(gate({ ...delegate, role: 'viewer' }).allowed, false)
  assert.equal(routing(db, 'blue', assignment, delegate).allowed, false)
  db.resources.delete('person')
  assert.equal(gate(delegate).allowed, false)
  assert.equal(gate(owner).mine, true)
  assert.equal(gate(owner).fallback, true)
})
test('portfolio never returns run bodies and counts only the current reviewer’s decisions', () => {
  const db = { resources: new Map([['person', record]]) }
  const run = {
    workspace: 'red',
    status: 'Waiting',
    id: 'run',
    intake: true,
    reviewOwner: assignment,
    title: 'PRIVATE CONTENT',
  }
  const list = [
    {
      id: 'first',
      workspace: 'red',
      runs: [run, { status: 'Blocked', blockers: [{ id: 'run', run: 1, until: 'completed' }] }],
    },
  ]
  const [row] = portfolio(db, list, delegate)
  assert.equal(row.decisions, 1)
  assert.equal(row.waiting, 1)
  assert.equal(JSON.stringify(row).includes(run.title), false)
  assert.equal(portfolio(db, list, owner)[0].team, 1)
})
