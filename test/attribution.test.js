import test from 'node:test'
import assert from 'node:assert/strict'
import { attribution } from '../src/attribution.js'

const name = 'Local operator'
const { displayName, activityText, activityAgent } = attribution({ local: true, name })

test('only local sessions see the operator as You', () => {
  assert.equal(displayName(name), 'You')
  assert.equal(displayName(name, true), 'you')
  assert.equal(displayName('Kate'), 'Kate')
  assert.equal(attribution({ name }).displayName(name), name)
  assert.equal(attribution({ name: 'Kate' }).displayName(name), name)
})

test('rendered activity preserves original audit data, quoted content and agent names', () => {
  const event = Object.freeze({ by: name, kind: 'discussion', text: name + ' asked Scout a follow-up' })
  assert.equal(activityText(event), 'You asked Scout a follow-up')
  assert.equal(attribution({ name: 'Kate' }).activityText(event), event.text)
  assert.equal(event.text, 'Local operator asked Scout a follow-up')
  assert.equal(
    activityText({ kind: 'action', text: 'approve · Review · ' + name }),
    'approve · Review · You',
  )
  assert.equal(activityText({ ...event, kind: 'outcome' }), event.text)
  assert.equal(
    activityText({ kind: 'discussion', agent: name, text: name + ' replied' }),
    name + ' replied',
  )
  assert.equal(activityAgent({ kind: 'visual', agent: name, text: 'Verify · Preview captured' }), name)
  assert.equal(
    activityAgent({ kind: 'visual', agent: name, text: 'Manual review · Preview captured' }),
    'You',
  )
})
