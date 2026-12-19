// Disposable CLI responses exercise hard-to-reproduce failures. Tests run in real offline Docker.
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { join } from 'node:path'
import { homedir, tmpdir } from 'node:os'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync, realpathSync } from 'node:fs'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { initFolder } from '../server/project.js'
const root = realpathSync(mkdtempSync(join(tmpdir(), 'foundry-check-')))
const repo = join(root, 'web')
const bin = join(root, 'provider')
const port = 32000 + Math.floor(Math.random() * 17000)
const url = 'http://127.0.0.1:' + port + '/api/'
const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' })
let server
async function start() {
  server = spawn(process.execPath, ['server/index.js'], {
    env: {
      ...process.env,
      // The disposable HOME isolates logins. Keep the installed test browser and video encoder.
      PLAYWRIGHT_BROWSERS_PATH:
        process.env.PLAYWRIGHT_BROWSERS_PATH ||
        join(
          process.env.XDG_CACHE_HOME ||
            join(homedir(), process.platform === 'darwin' ? 'Library/Caches' : '.cache'),
          'ms-playwright',
        ),
      HOME: root,
      PORT: String(port),
      FOUNDRY_PROJECT: repo,
      FOUNDRY_HOME: join(repo, '.tinydept/.local'),
      FOUNDRY_CLAUDE: bin,
      FOUNDRY_CODEX: bin,
      GH_CONFIG_DIR: root,
      PATH: root + ':' + process.env.PATH,
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await once(server.stdout, 'data', { signal: AbortSignal.timeout(12000) })
}
async function stop(signal = 'SIGTERM') {
  if (server && server.exitCode === null && !server.signalCode) {
    server.kill(signal)
    await once(server, 'exit')
  }
}
async function api(path, body, status = 200, method = body ? 'POST' : 'GET') {
  const res = await fetch(url + path, {
    method,
    headers: { 'X-Foundry': '1', 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  })
  const data = await res.json()
  assert.equal(res.status, status, JSON.stringify(data).slice(0, 200))
  return data
}
async function until(path, condition) {
  for (let i = 0; i < 500; i++) {
    const r = await api(path)
    if (condition(r)) return r
    if (r.status === 'Failed') assert.fail(r.error)
    await wait(200)
  }
  assert.fail('Timeout ' + JSON.stringify((await api(path)).activity.slice(-2)))
}
try {
  mkdirSync(repo)
  git('init', '-qb', 'main')
  writeFileSync(join(repo, 'package.json'), JSON.stringify({ scripts: { test: 'node check.cjs' } }))
  writeFileSync(
    join(repo, 'check.cjs'),
    "const fs=require('node:fs');if(fs.existsSync('.env')||fs.existsSync('.factory')||fs.existsSync('.tinydept')||fs.existsSync('nested/.factory')||fs.existsSync('nested/.tinydept')||process.env.ANTHROPIC_API_KEY)process.exit(23);if(fs.readFileSync('result','utf8')!=='clean')process.exit(1);console.log('revision OK')",
  )
  writeFileSync(join(repo, '.env'), 'TEST=ignored')
  writeFileSync(
    join(repo, 'preview.cjs'),
    `
    require('http').createServer((q,s)=>s.writeHead(200,{'Content-Type':'text/html'}).end(
      '<p>Background</p><button id="open" onclick="dlg.showModal()">Open</button><dialog id="dlg"><textarea readonly></textarea><button onclick="dlg.close()">Close</button></dialog><script>document.querySelector("textarea").value="Inside only"</script>'
    )).listen(+process.env.PORT,'127.0.0.1')
  `,
  )
  for (const name of ['.tinydept', 'nested/.factory', 'nested/.tinydept']) {
    mkdirSync(join(repo, name), { recursive: true })
    writeFileSync(join(repo, name, 'sentinel'), 'private')
  }
  git('add', '-f', '.')
  git('-c', 'user.name=tests', '-c', 'user.email=tests@example.invalid', 'commit', '-qm', 'baseline')
  initFolder(repo)
  writeFileSync(join(root, 'gh'), '#!/bin/sh\nexit 1\n', { mode: 0o700 })
  writeFileSync(
    bin,
    `#!/usr/bin/env node
const fs=require('fs')
const send=x=>console.log(JSON.stringify(x))
if(process.argv.includes('auth')){send({loggedIn:true,authMethod:'claude.ai',apiProvider:'firstParty',subscriptionType:'max'});process.exit(0)}
const p=fs.readFileSync(0,'utf8')
send({type:'system',subtype:'init',apiKeySource:'none',model:'fixture'})
function reply(result,failed=false){
send({type:'result',subtype:'success',is_error:failed,result:typeof result==='string'?result:JSON.stringify(result),usage:{input_tokens:1,output_tokens:1}})
process.exit(0)
}
const task=p.match(/^Task: (.+)$/m)?.[1]
if(p.startsWith('Formatting repair')){
 if(p.includes('What focus target'))reply({factoryQuestions:[{question:'What focus target?'}]})
 reply({factoryPlan:{report:'Repaired',criteria:[{criterion:'Result is clean',check:'Check the result file'}]}})
}
if(p.includes('Current stage: Triage.')){
 const flag=process.env.HOME+'/'+task
 if(task==='Throttle'&&!fs.existsSync(flag)){fs.writeFileSync(flag,'yes');reply('Rate limit reached',true)}
 if(task==='Interrupt'&&!fs.existsSync(flag)){fs.writeFileSync(flag,'yes');Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,3000)}
 reply({factoryTriage:{outcome:task,report:'Ready'}})
}
if(p.includes('Current stage: Spec.')){
 if(task==='Browser'||task==='Background'){
  const steps=task==='Browser'?'click-css .wrong\\nexpect Inside only\\nclick Close\\nreload\\nclick-css .wrong\\nexact Inside only':'click Open\\nexpect Background'
  reply({factoryPlan:{report:'Browser',criteria:[{criterion:'Open',check:'Open the dialog'}],browser:{steps}}})
 }
 if(task==='Question')reply('{"factoryQuestions":[{"question":"What focus target?"}')
 reply('{"factoryPlan":{}}')
}
if(p.includes('Current stage: Implement.')){
 const correcting=p.includes('Correct the following verification failures')
 fs.writeFileSync('result',(correcting&&task!=='Blocked')||task==='Browser'||task==='Background'?'clean':'dirty')
 reply('Changed result')
}
if(p.includes('Current stage: Verify.')||p.includes('Current stage: Accessibility.')){
 if(task==='Browser'&&p.includes('click-css #open')&&!p.includes('video and screenshot · Passed'))reply('Parallel reviewer did not see the passing browser report',true)
 reply({factoryReview:{report:'Reviewed',results:p.includes('Current stage: Verify.')?[{id:1,status:'pass',evidence:'inspection'}]:[],blockers:[],risks:[]}})
}
reply('Done')
`,
    { mode: 0o700 },
  )
  await start()
  const { id } = await api('project/setup', {
    name: 'Test',
    cli: 'claude',
    template: 'loop',
    spec: false,
    review: true,
    delivery: 'patch',
    tools: false,
  })
  const add = async (prompt) => id + '/runs/' + (await api(id + '/runs', { prompt })).id
  const question = await add('Question')
  const q = await until(question, (r) => r.status === 'Waiting')
  assert.equal(q.questions[0].question, 'What focus target?')
  assert.equal(q.hasPatch, false)
  assert.equal(q.activity.filter((a) => a.kind === 'recovery').length, 1)
  console.log('PASS malformed question repaired once and held for a human')
  const path = await add('Interrupt')
  const initial = await until(path, (r) => r.activity?.some((a) => a.kind === 'login'))
  await stop('SIGKILL')
  await start()
  const done = await until(path, (r) => r.status === 'Waiting')
  assert.equal(done.worktree, initial.worktree)
  assert.equal(done.firstStarted, initial.firstStarted)
  assert.equal(done.history.filter((h) => h.step === 0).length, 1)
  assert.deepEqual(
    done.checks.map((t) => t.exit),
    [1, 0],
  )
  assert.notEqual(done.checks[0].tree, done.checks[1].tree)
  assert.equal(done.review.tree, done.previewTree)
  assert.equal(done.corrections, 1)
  assert.equal(readFileSync(join(done.worktree, 'result'), 'utf8'), 'clean')
  assert(done.activity.some((a) => a.text.includes('Repairing plan')))
  assert(done.activity.some((a) => a.text.includes('queued for recovery')))
  console.log(
    'PASS hard restart, same base and worktree, plan repair, failed tests, one revision and fresh passing proof',
  )
  const throttled = await add('Throttle')
  const pending = await until(throttled, (r) => r.status === 'Queued' && r.recovery)
  await stop()
  await start()
  assert.equal((await api(throttled)).recovery.retryAt, pending.recovery.retryAt)
  assert.equal((await api(path)).status, 'Waiting')
  console.log('PASS quota cooldown and pending approval survived restart')
  const blocked = await add('Blocked')
  const held = await until(blocked, (r) => r.status === 'Waiting')
  assert.equal(held.corrections, 2)
  assert.equal(held.checks.length, 3)
  assert(held.review.blockers.length)
  await api(blocked, { action: 'approve', expected: held.updated }, 400)
  assert.equal((await api(blocked)).status, 'Waiting')
  console.log('PASS repeat failure bounded, approval rejected even with optimistic reviewers')
  const retry = await until(throttled, (r) => r.status === 'Waiting')
  assert.equal(retry.checks.at(-1).exit, 0)
  assert.equal(retry.history.filter((h) => h.step === 0).length, 1)
  console.log('PASS subscription limit expired automatically and resumed, no approval bypass')
  const factory = await api(id)
  factory.config.preview = { command: 'node preview.cjs', port: 3550 }
  factory.config.verification = { command: 'npm test', cycles: 0, browser: true }
  await api(id + '/config', factory, 200, 'PUT')
  const modal = await add('Background')
  const wrong = await until(modal, (r) => r.status === 'Waiting')
  assert.match(wrong.evidence.at(-1).error, /Expected text not found/)
  assert(wrong.review.blockers.length)
  console.log('PASS dialog assertions exclude text behind the modal')
  const browser = await add('Browser')
  const missed = await until(browser, (r) => r.status === 'Waiting')
  assert.match(missed.evidence.at(-1).error, /click-css .wrong/)
  const target = { selector: '#open', evidence: missed.evidence.at(-1).id }
  await api(
    browser,
    { action: 'recheck', expected: missed.updated, target: { ...target, selector: 'button\nreload' } },
    400,
  )
  await api(browser, { action: 'recheck', expected: missed.updated, target })
  const fixed = await until(browser, (r) => r.status === 'Waiting')
  assert.equal(fixed.previewTree, missed.previewTree)
  assert.equal(fixed.history.filter((h) => h.step === 2).length, 1)
  assert.equal(fixed.evidence.length, 2)
  assert.equal(fixed.evidence.at(-1).error, undefined)
  assert.deepEqual(fixed.review.blockers, [])
  assert.equal(fixed.checks.length, 2)
  console.log(
    'PASS selector correction across reload, read-only values, test rerun and shared browser evidence in both reviewers',
  )
} finally {
  await stop()
  rmSync(root, { recursive: true, force: true })
}
