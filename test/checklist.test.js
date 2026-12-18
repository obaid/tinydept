import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checklist } from '../src/checklist.js'

test('verification checklist shows the reached steps and hides input values', () => {
  const plan = { steps: 'fill input[type=email] = sensitive\nclick Vote\nexact 1 vote\nreload' }
  const result = checklist({ plan, error: 'Step 3 failed · exact 1 vote' })
  assert.deepEqual(
    result.map((r) => r.state),
    ['Passed', 'Passed', 'Failed', 'Skipped'],
  )
  assert.equal(result[0].label, 'Fill input[type=email]')
  assert.ok(checklist({ plan }).every((r) => r.state === 'Passed'))
  assert.ok(checklist({ plan, error: 'Navigation failed' }).every((r) => r.state === 'Unknown'))
  assert.deepEqual(checklist({ plan: { steps: '' } }), [])
})
