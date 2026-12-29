import test from 'node:test'
import { strict as assert } from 'node:assert'
import { readPlan, plannedConfig } from '../server/blueprint-draft.js'
import { wave } from '../server/voice-note.js'
const role = {
  name: 'Atlas',
  stage: 'Inspect',
  instructions: 'Check the UI',
  gate: true,
  reviewer: true,
  write: false,
}
const draft = { context: 'Relay', pending: ['Connect CI'], agents: [role] }
test('designer suggestions are inert until reviewed and restricted to the editable blueprint schema', () => {
  assert.deepEqual(readPlan(JSON.stringify(draft)), draft)
  for (const change of [
    { tools: ['shell'] },
    { agents: [{ ...role, command: 'ls' }] },
    { agents: [role, role] },
    { agents: [] },
    { agents: [{ ...role, gate: 'false' }] },
  ])
    assert.throws(() => readPlan(JSON.stringify({ ...draft, ...change })), /invalid blueprint/)
  assert.throws(() => plannedConfig({ ...draft, cli: 'codex' }), /approve/)
  const conf = plannedConfig({ ...draft, approved: true, cli: 'codex', reviewCli: 'claude' })
  assert.equal(conf.context, 'Relay')
  assert.deepEqual(conf.mcp, [])
  assert.deepEqual(conf.tools, [])
  assert.equal(conf.agents[0].cli, 'claude')
  assert.equal(conf.agents[0].write, false)
  assert.equal(conf.agents[0].gate, true)
})
test('voice notes are bounded PCM and get a new WAV header', () => {
  const bytes = wave(Buffer.alloc(64000))
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF')
  assert.equal(bytes.readUInt32LE(24), 16000)
  assert.equal(bytes.readUInt32LE(40), 64000)
  for (const data of [Buffer.alloc(100), Buffer.alloc(32001), Buffer.alloc(5760002), {}])
    assert.throws(() => wave(data), /voice note/)
})
