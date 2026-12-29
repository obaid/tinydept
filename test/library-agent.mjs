#!/usr/bin/env node
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
if (process.argv.includes('login')) {
  console.error('Logged in using ChatGPT')
  process.exit(0)
}
if (process.argv.includes('--version')) process.exit(0)
const prompt = readFileSync(0, 'utf8')
assert.deepEqual(readdirSync('.'), [])
assert(
  process.argv.includes('shell_tool') &&
    process.argv.includes('unified_exec') &&
    process.argv.includes('read-only'),
)
const entry = process.argv.find((a) => a.startsWith('mcp_servers.foundry.url='))
const url = JSON.parse(entry.split('=')[1])
const tool = async (name, repo, path, text, deny = false) => {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: { repo, path, text } },
    }),
  })
  const { result } = await res.json()
  assert.equal(!!result.isError, deny, JSON.stringify([name, repo, path, result]))
  return deny ? null : JSON.parse(result.content[0].text)
}
const read = (alias, path, deny) => tool('repo_read', alias, path, undefined, deny)
const write = (alias, path, text, deny) => tool('repo_write', alias, path, text, deny)
const api = prompt.includes('Current stage: Backend.')
const all = prompt.includes('Current stage: Inspect.')
const conflict = prompt.includes('Task: Conflict')
assert.equal(prompt.includes('Keep IDs stable'), api)
assert.equal(prompt.includes('Contract version 7'), api)
await read('unknown', 'README.md', true)
await read('api', '../README.md', true)
await read('api', 'private-link', true)
await read('api', '.env', true)
if (api) {
  await read('primary', 'README.md', true)
  assert.match((await read('api', 'contract.md')).text, /version 7/)
  await write('primary', 'web.txt', 'unwanted', true)
  await write('api', 'private-link', 'overwrite', true)
  await write('api', 'private-link/child', 'overwrite', true)
  await write('api', 'api.txt', 'service\n')
} else if (!all) {
  assert((await tool('repo_list', 'api')).paths.includes('contract.md'))
  await write('api', 'api.txt', 'conflicting\n', !conflict)
  await write('primary', 'web.txt', 'app\n')
} else {
  assert.equal((await read('api', 'api.txt')).text, 'service\n')
  if (!prompt.includes('Task: API only')) assert.equal((await read('primary', 'web.txt')).text, 'app\n')
  await write('api', 'api.txt', 'bad', true)
}
console.log(
  JSON.stringify({
    type: 'item.completed',
    item: { type: 'agent_message', text: 'Repository checks passed.' },
  }),
)
console.log(JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 50, output_tokens: 20 } }))
