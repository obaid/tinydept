import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as wait } from 'node:timers/promises'
import express from 'express'
import { signInRoutes, challenge } from '../server/signins.js'

test('only recognized CLI challenges reach the dashboard', () => {
  assert.equal(challenge('claude', 'https://claude.ai.example.org/oauth/authorize?no\n'), undefined)
  assert.equal(challenge('claude', 'https://claude.ai/oauth/authorize?partial'), undefined)
  assert.equal(challenge('codex', 'https://auth.openai.com/codex/device/x\nABCD-12345\n'), undefined)
  assert.equal(challenge('codex', 'https://auth.openai.com/codex/device\nABCD-1234'), undefined)
  assert.deepEqual(
    challenge('codex', 'https://auth.openai.com/codex/device\n  \x1b[1mABCD-12345\x1b[0m\nprivate'),
    { url: 'https://auth.openai.com/codex/device', code: 'ABCD-12345' },
  )
})

test('sign-ins are session-bound, single-use, cancellable and verified with the CLI', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'foundry-signin-'))
  const fake = join(dir, 'cli')
  const previous = { ...process.env }
  process.env.FOUNDRY_CLAUDE = process.env.FOUNDRY_CODEX = fake
  process.env.ANTHROPIC_API_KEY = process.env.OPENAI_API_KEY = 'fixture-key'
  writeFileSync(
    fake,
    `#!/usr/bin/env node
const fs=require('node:fs'),args=process.argv.slice(2),file=__filename+'.auth'
if(process.env.ANTHROPIC_API_KEY||process.env.OPENAI_API_KEY) process.exit(2)
if(args.includes('status')){
 if(args.includes('auth'))console.log(JSON.stringify({loggedIn:fs.existsSync(file),authMethod:'claude.ai',apiProvider:'firstParty',subscriptionType:'max',email:'hidden@example.test'}))
 else console.log('Not logged in')
}else if(args.join(' ')==='auth login --claudeai'){
 console.log('private output')
 process.stdout.write('https://claude.ai/oauth/authorize?test')
 setTimeout(()=>console.log('-flow\\nPaste code'),25)
 process.stdin.once('data',value=>{
   if(String(value)==='test-code#state\\n')fs.writeFileSync(file,'ok')
   process.exit(0)
 })
}else if(args.join(' ')==='login --device-auth'){
 console.log('https://auth.openai.com/codex/device\\nAAAA-11111')
 setInterval(()=>{},1000)
}else process.exit(1)
`,
    { mode: 0o700 },
  )
  const app = express(),
    owner = { owner: true },
    other = { owner: true }
  app.use(express.json())
  app.use((req, res, next) => {
    req.actor = req.headers.other ? other : owner
    req.workspace = { id: 'default' }
    next()
  })
  const stop = signInRoutes(app)
  const srv = app.listen(0, '127.0.0.1')
  t.after(() => {
    stop()
    srv.close()
    rmSync(dir, { recursive: true, force: true })
    for (const k of ['FOUNDRY_CLAUDE', 'FOUNDRY_CODEX', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY']) {
      if (previous[k] === undefined) delete process.env[k]
      else process.env[k] = previous[k]
    }
  })
  await once(srv, 'listening')
  const base = 'http://127.0.0.1:' + srv.address().port + '/api/workspaces/default/sign-ins'
  const post = (id, data) =>
    fetch(base + id, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
  const begin = async (provider) => '/' + (await (await post('', { provider })).json()).id
  async function poll(id, state) {
    for (let i = 0; i < 100; i++) {
      const view = await (await fetch(base + id)).json()
      if (view.state === state) return view
      await wait(30)
    }
    assert.fail('Expected ' + state)
  }
  const codex = await begin('codex')
  await poll(codex, 'waiting')
  assert.equal((await fetch(base + codex, { headers: { other: 'yes' } })).status, 404)
  assert.equal((await post('', { provider: 'codex' })).status, 409)
  assert.equal((await post(codex, { code: 'test-code' })).status, 409)
  assert.equal((await fetch(base + codex, { method: 'DELETE' })).status, 204)
  assert.equal((await fetch(base + codex)).status, 404)
  const failed = await begin('claude')
  await poll(failed, 'waiting')
  await post(failed, { code: 'invalid-code' })
  await poll(failed, 'failed')
  const id = await begin('claude')
  assert.deepEqual(await poll(id, 'waiting'), {
    state: 'waiting',
    url: 'https://claude.ai/oauth/authorize?test-flow',
  })
  assert.equal((await post(id, { code: 'invalid\ncode' })).status, 400)
  assert.equal((await post(id, { code: 'test-code#state' })).status, 204)
  assert.equal((await post(id, { code: 'test-code#state' })).status, 409)
  assert.deepEqual(await poll(id, 'connected'), { state: 'connected', message: 'Claude Max' })
  assert.ok(existsSync(fake + '.auth'))
})
