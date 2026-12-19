// Explicit opt-in. Runs one parallel group using real subscription CLIs.
// No application data, repository credentials or project files are copied.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { defaults, config } from '../server/schema.js'
const home = mkdtempSync(join(tmpdir(), 'foundry-mcp-'))
process.env.FOUNDRY_HOME = home
const { run } = await import('../server/runner.js')
try {
  const repo = join(home, 'source')
  execFileSync('git', ['init', '-q', '-b', 'main', repo])
  execFileSync('git', [
    '-C',
    repo,
    '-c',
    'user.name=Tiny Dept.',
    '-c',
    'user.email=test@example.invalid',
    'commit',
    '--allow-empty',
    '-qm',
    'test',
  ])
  const server = {
    type: 'server',
    workspace: 'default',
    id: randomUUID(),
    name: 'Project',
    endpoint: { type: 'stdio', command: process.execPath, args: [resolve('test/mcp.mjs')] },
    approved: true,
  }
  const db = {
    resources: new Map([
      [server.id, server],
      ['default', { id: 'default' }],
    ]),
  }
  const c = defaults('codex', 'minimal')
  const stages = ['Orchid', 'Kite']
  c.agents = stages.map((stage, i) => ({
    ...c.agents[0],
    name: stage,
    stage,
    parallel: i > 0,
    cli: i ? 'codex' : 'claude',
    instructions:
      'Call the Tiny Dept. MCP tool t1_project_context once with project "' +
      stage +
      '". Reply with only its exact result. No other tools or file access.',
  }))
  c.mcp = [{ serverId: server.id, tool: 'project_context', mode: 'agent', stages }]
  const r = {
    id: randomUUID(),
    workspace: 'default',
    config: config.parse(c),
    prompt: 'Retrieve the requested project context.',
    step: 0,
    elapsed: 0,
    tokens: 0,
    history: [],
  }
  await run({ repo }, r, () => {}, db)
  assert.equal(r.status, 'Completed', r.error)
  assert.ok(r.activity.some((e) => e.apiKeySource === 'none'))
  assert.equal(r.history.length, 2)
  for (const h of r.history) {
    assert.ok(
      r.activity.some((e) => e.step === h.step && e.mode === 'agent' && e.text.startsWith('Completed')),
    )
    assert.ok(h.text.includes('Context for ' + stages[h.step]))
    console.log(h.cli, h.account, h.text.trim(), h.tokens + ' tokens')
  }
  assert.ok(
    Math.max(...r.history.map((h) => h.at - h.duration)) < Math.min(...r.history.map((h) => h.at)),
  )
  console.log('PASS · both stages overlapped and received their own tool results')
} finally {
  rmSync(home, { recursive: true, force: true })
}
