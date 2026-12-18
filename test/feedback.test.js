import { test } from 'node:test'
import assert from 'node:assert/strict'
import { measure } from '../server/feedback.js'
test('comparisons keep a stable baseline, require release, count elements and report failed requests separately', async () => {
  const r = { pull: { matches: true, state: 'OPEN' }, activity: [] }
  const checks = [
    {
      name: 'Labeled player',
      url: 'https://example.org/',
      tag: 'button',
      attributes: { type: 'button', 'aria-label': 'Play demo' },
      count: 1,
    },
  ]
  const read = async () => '<button type="button" aria-label="Play demo"></button>'
  const initial = async () => '<button aria-label="Play"></button>'
  await measure(r, checks, 'owner', initial)
  assert.equal(r.baseline.passed, 0)
  await assert.rejects(measure(r, checks, 'owner', read))
  r.pull.state = 'MERGED'
  r.pull.merge = 'sha'
  await assert.rejects(measure(r, checks, 'owner', read))
  r.release = { commit: 'sha' }
  await assert.rejects(measure(r, [{ ...checks[0], count: 2 }], 'owner', read))
  await assert.rejects(
    measure(r, checks, 'owner', async () => {
      throw Error('offline')
    }),
  )
  assert.equal(r.activity.length, 1)
  await measure(r, checks, 'owner', read)
  assert.equal(r.production.passed, 1)
  assert.equal(r.activity.at(-1).result, 'Improved after release')
  assert.equal(r.activity.at(-1).release, 'sha')
  await measure(r, checks, 'owner', initial)
  assert.equal(r.activity.at(-1).result, 'No improvement')
})
