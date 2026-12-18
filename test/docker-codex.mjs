#!/usr/bin/env node
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { networkInterfaces } from 'node:os'
const args = process.argv.slice(2)
assert.equal(process.getuid(), 1000)
assert.equal(process.env.HOME, '/home/node')
assert.equal(fs.existsSync('/var/run/docker.sock'), false)
assert.deepEqual(Object.keys(networkInterfaces()), ['lo'])
assert.ok(!process.env.FOUNDRY_MCP_TEST && !process.env.ANTHROPIC_API_KEY && !process.env.OPENAI_API_KEY)
if (args.includes('login')) {
  console.error('Logged in using ChatGPT')
  process.exit(0)
}
const prompt = fs.readFileSync(0, 'utf8')
assert.equal(process.cwd(), '/work')
assert.ok(fs.existsSync('.git/HEAD'))
assert.throws(() => fs.writeFileSync('/etc/out', 'x'))
if (prompt.includes('Current stage: Draft.')) {
  assert.match(prompt, /Context for Kite \[redacted\]/)
  assert.match(prompt, /Style check/)
  fs.writeFileSync('result.txt', prompt.includes('fix output') ? 'Updated\n' : 'Success\n')
}
if (prompt.includes('Current stage: Polish.')) {
  assert.ok(fs.existsSync('result.txt'))
  fs.writeFileSync('polished.txt', 'ready')
}
const url = args.find((a) => a.startsWith('mcp_servers.foundry.url='))
if (prompt.includes('Current stage: Verify.')) {
  assert.ok(url)
  const endpoint = JSON.parse(url.split('=')[1])
  const rpc = async (method, params) => {
    const result = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    })
    assert.equal(result.status, 200)
    return (await result.json()).result
  }
  const { tools } = await rpc('tools/list', {})
  assert.equal(tools.length, 2)
  const changes = await rpc('tools/call', { name: 'git_changes', arguments: {} })
  assert.match(changes.content[0].text, /polished.txt/)
  assert.equal((await rpc('tools/call', { name: 'unknown', arguments: {} })).isError, true)
  for (const project of ['Alpha', 'Beta']) {
    const reply = await rpc('tools/call', { name: tools[0].name, arguments: { project } })
    assert.equal(reply.content[0].text, 'Context for ' + project + ' [redacted]')
  }
} else assert.equal(url, undefined)
const text = prompt.includes('Return only a JSON') ? JSON.stringify({ score: 91, note: 'Pass' }) : 'Done'
console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text } }))
console.log(JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 100, output_tokens: 20 } }))
