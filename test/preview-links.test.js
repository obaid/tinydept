import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readRoute, routePath } from '../src/routes.js'

const run = randomUUID()
const factory = randomUUID()
const base = new URL('https://factory.example.com/')
const read = (path) => readRoute({ Runs: {}, Overview: {} }, new URL(path, base))

test('live preview URLs preserve run, factory, workspace and only the Git revision', () => {
  for (const live of ['f'.repeat(40), 'a'.repeat(64)]) {
    const route = { page: 'Runs', run, filters: { live }, modal: null }
    const path = routePath(
      { ...route, filters: { live, id: randomUUID(), session: 'private' } },
      factory,
      'web',
    )
    assert.equal(path, '/runs/' + run + '?factory=' + factory + '&workspace=web&live=' + live)
    assert.deepEqual(read(path), route)
  }
})

test('invalid preview links cannot open a stream or replace an agent walkthrough', () => {
  const path = '/runs/' + run
  for (const bad of [randomUUID(), 'a'.repeat(47), 'A'.repeat(40), 'latest', '../']) {
    assert.deepEqual(read(path + '?live=' + bad).filters, {})
    assert.equal(routePath({ page: 'Runs', run, filters: { live: bad } }), path)
  }
  const live = 'a'.repeat(40)
  const watch = randomUUID()
  assert.deepEqual(read('/runs?live=' + live).filters, {})
  assert.deepEqual(read(path + '?watch=' + watch + '&live=' + live).filters, { watch })
  assert.equal(read(path + '?preview=' + randomUUID() + '&live=' + live).modal, null)
  assert.equal(read('/runs?preview=' + run).modal.value, run)
})
