import { test } from 'node:test'
import assert from 'node:assert/strict'
import { projectTools } from '../server/factory-mcp.js'

const proposal = {
  title: 'Improve focus',
  task: 'Preserve focus after switching threads.',
  reason: 'The list rerenders on selection.',
}
function setup() {
  const config = { agents: [{ name: 'Lens', stage: 'Review', enabled: true }] }
  const parent = {
    number: 1,
    id: 'p',
    status: 'Running',
    config,
    step: 0,
    title: 'Review focus',
    activity: [
      { kind: 'command', text: 'sensitive' },
      { kind: 'stage', text: 'Review started' },
    ],
  }
  const f = { runs: [parent], config }
  function enqueue(f, { prompt }) {
    const r = {
      id: String(f.runs.length + 1),
      number: f.runs.length + 1,
      created: Date.now(),
      title: prompt.split('\n')[0],
      prompt,
      status: 'Queued',
      config,
      step: 0,
    }
    f.runs.unshift(r)
    return r
  }
  const bind = (r) => projectTools(f, enqueue, () => {}, r, 0)
  return { parent, f, bind, tools: bind(parent) }
}
test('project tools scope reads and proposals to one stage, enforce live policy and prevent recursion', () => {
  const { f, parent, bind, tools } = setup()
  assert.throws(() => tools.call('factory_get_run', { run: 2 }))
  assert.throws(() => tools.call('factory_get_run', { run: 1, workspace: 'elsewhere' }))
  assert.throws(() => tools.call('factory_create_run', { ...proposal, author: 'owner' }))
  assert.throws(() => tools.call('factory_approve', { run: 1 }))
  assert.doesNotMatch(JSON.stringify(tools.call('factory_get_logs', { run: 1 })), /sensitive/)
  assert.equal(tools.call('factory_get_blueprint').followUps, 'suggest')
  const created = tools.call('factory_create_run', proposal)
  assert.equal(created.needsApproval, true)
  assert.equal(f.runs[0].proposal.agent, 'Lens')
  assert.equal(f.runs[0].proposal.parentId, parent.id)
  assert.equal(
    tools.call('factory_propose_improvement', { ...proposal, title: 'IMPROVE focus!' }).duplicate,
    true,
  )
  assert.throws(() =>
    tools.call('factory_create_run', { ...proposal, title: 'Second', task: 'Another task requested' }),
  )
  f.runs[0].status = 'Running'
  assert.throws(() => bind(f.runs[0]).call('factory_create_run', proposal))
  assert.equal(f.runs.length, 2)
  f.projectAccess = 'observe'
  assert.equal(tools.list().length, 4)
  assert.throws(() => tools.call('factory_create_run', proposal))
  f.projectAccess = 'off'
  assert.deepEqual(tools.list(), [])
  assert.throws(() => tools.call('factory_get_blueprint'))
})
test('autonomous creation requires both opt-ins and never applies to reviews, external clients or suggestions', () => {
  for (const type of ['manual', 'review', 'suggest', 'external', 'revoked', 'existing', 'dependency']) {
    const { parent, f, tools, bind } = setup()
    f.projectAccess = type === 'revoked' ? 'suggest' : 'autonomous'
    parent.autonomous = type !== 'existing'
    parent.reviewOnly = type === 'review'
    const target = type === 'external' ? bind() : tools
    const result = target.call(
      type === 'suggest' ? 'factory_propose_improvement' : 'factory_create_run',
      type === 'dependency' ? { ...proposal, dependsOn: 1 } : proposal,
    )
    assert.equal(result.status, type === 'manual' ? 'Queued' : 'Waiting', type)
  }
})
test('external clients share a rolling quota, including declined requests', () => {
  const { bind } = setup()
  for (let i = 0; i < 5; i++)
    bind().call('factory_create_run', {
      ...proposal,
      title: proposal.title + i,
      task: proposal.task + i,
    })
  assert.throws(() => bind().call('factory_create_run', proposal), /five/)
})
