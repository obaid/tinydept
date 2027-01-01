import { createHash } from 'node:crypto'
import { issueKey } from '../server/auth.js'
import { launchBrowser } from '../server/preview-browser.js'
import { livePreviews } from '../server/live-preview.js'
import { configurePreviews, preparePreviewSettings } from '../server/preview-settings.js'
// Use real staged files, browsers and offline checks. Only coding CLIs are simulated.
const native = process.argv.includes('--native')
const consent = { enabled: true, install: true, variables: 'TD_TEST=works' }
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
async function start(extra = {}) {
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
      ...extra,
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
async function until(path, condition, polls = 500) {
  for (let i = 0; i < polls; i++) {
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
      '<p>Background</p><button id="open" onclick="dlg.showModal()">Open</button><input id="entry" style="position:absolute;top:90px;left:10px;height:40px;width:220px"><dialog id="dlg"><textarea readonly></textarea><button onclick="dlg.close()">Close</button></dialog><script>document.querySelector("textarea").value="Inside only"</script>'
    )).listen(+process.env.PORT,'127.0.0.1')
  `,
  )
  for (const name of ['.tinydept', 'nested/.factory', 'nested/.tinydept']) {
    mkdirSync(join(repo, name), { recursive: true })
    writeFileSync(join(repo, name, 'sentinel'), 'private')
  }
  git('add', '-f', '.')
  git('-c', 'user.name=tests', '-c', 'user.email=tests@example.invalid', 'commit', '-qm', 'baseline')
  if (native) {
    const previous = process.env.HOME
    process.env.HOME = root
    configurePreviews(repo, () => true)
    preparePreviewSettings(consent, { owner: true })()
    process.env.HOME = previous
  }
  await checkLivePreview()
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
if(p.includes('Plan a live browser walkthrough'))reply({path:'/',mobile:false,steps:'exact Background\\nvisible #open\\nvisible #dlg[open]\\nclick Close\\nvalue #entry = Café\\nexact Background\\nfit'})
if(p.includes('Report the result of your live browser walkthrough'))reply('Confirmed the dialog opened and closed.')
if(p.startsWith('You are the read-only Tiny Dept. shift manager.')){
 const {runs:[r]}=JSON.parse(p.split('\\n').find(line=>line.startsWith('{"goal":')))
 const recheck=r.actions.includes('recheck')
 reply({summary:recheck?'Missing close check':'Respect the review gate',priority:r.state==='eligible'?[r.id]:[],proposals:recheck?[{run:r.id,action:'recheck',text:'Cover closing the dialog'}]:[]})
}
const task=p.match(/^Task: (.+)$/m)?.[1]
if(task==='ManagerEvidence'&&p.includes('generate ONE supplemental browser check'))
 reply({path:'/',mobile:false,steps:'click Open\\nclick Close\\nexact Background'})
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
 if(task==='Layout')reply({factoryPlan:{report:'Mobile review',criteria:[{criterion:'Legible stage',check:'Select the long option'}],browser:{steps:'select #stage = Negotiation\\nvalue #stage = Negotiation'}}})
 if(task==='ManagerEvidence')reply({factoryPlan:{report:'Dialog',criteria:[{criterion:'Open and close',check:'Click both buttons'}],browser:{steps:'click Open\\nexact Inside only'}}})
 if(task==='Browser'||task==='Background'){
  const steps=task==='Browser'?'click-css .wrong\\nexpect Inside only\\nclick Close\\nreload\\nclick-css .wrong\\nexact Inside only':'click Open\\nexpect Background'
  reply({factoryPlan:{report:'Browser',criteria:[{criterion:'Open',check:'Open the dialog'}],browser:{steps}}})
 }
 if(task==='Question')reply('{"factoryQuestions":[{"question":"What focus target?"}')
 reply('{"factoryPlan":{}}')
}
if(p.includes('Current stage: Implement.')){
 const correcting=p.includes('Correct the following verification failures')
 if(task==='Layout'){
   const flag=process.env.HOME+'/stalled-editor'
   if(!fs.existsSync(flag)){
     fs.writeFileSync(flag, process.cwd())
     fs.writeFileSync('abandoned.txt','must not enter the patch')
     Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,110000)
     reply('Stalled attempt survived',true)
   }
   if(process.cwd()===fs.readFileSync(flag,'utf8')||fs.existsSync('abandoned.txt'))reply('Dirty retry',true)
   if(correcting&&!p.includes('Layout failed at 1024px'))reply('Editor missing measurements',true)
   let html=fs.readFileSync('preview.cjs','utf8')
   if(!correcting)html=html.replace('<p>Background</p>','<select id="stage"><option>Lead</option><option>Negotiation</option></select><p>Background</p>')
   fs.writeFileSync('preview.cjs',correcting?html.replace('width:42px','width:180px'):html.replace('<select id="stage">','<style>@media(min-width:1024px) and (max-width:1100px){#stage{width:42px}}</style><select id="stage">'))
   fs.writeFileSync('result','clean')
   reply('Stage control updated')
 }
 fs.writeFileSync('result',(correcting&&task!=='Blocked')||task==='Browser'||task==='Background'||task==='ManagerEvidence'?'clean':'dirty')
 reply('Changed result')
}
if(p.includes('Current stage: Verify.')||p.includes('Current stage: Accessibility.')){
 if(task==='ManagerEvidence'&&p.includes('Current stage: Verify.')&&!p.includes('Verify · Supplemental'))
  reply({factoryReview:{report:'Missing a check',results:[{id:1,status:'unverified',evidence:'Check closing the dialog'}],blockers:[],risks:[]}})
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
  if (native) assert.equal((await api('factories')).nativePreview.enabled, true)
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
  // Exercise suite-only gates at an editing stage. Checkpoints can repeat
  // tests without replaying the editing agent or picking up later settings.
  const snapshot = await api(id)
  const suites = structuredClone(snapshot.config)
  delete suites.verification
  const suiteId = '49ad1a42-920a-4543-82b5-6f456366563c'
  suites.testSuites = [
    { id: suiteId, name: 'Clean file', commands: ['grep clean result', 'test -f result'] },
  ]
  suites.agents[2].suitePolicy = [{ id: suiteId, mode: 'required' }]
  await api(id + '/config', { ...snapshot, config: suites }, 200, 'PUT')
  const suitePath = await add('Suites')
  const first = await until(suitePath, (r) => r.status === 'Waiting')
  assert.equal(first.suiteGate, true)
  assert.deepEqual(
    first.suiteRuns[0].results.map((x) => x.exit),
    [1, 0],
  )
  await api(suitePath, { action: 'approve', expected: first.updated }, 400)
  const current = await api(id)
  current.config.agents[2].suitePolicy[0].mode = 'advisory'
  await api(id + '/config', current, 200, 'PUT')
  await stop()
  await start()
  await api(suitePath, { action: 'recheck', expected: first.updated })
  const repeated = await until(suitePath, (r) => r.status === 'Waiting')
  assert.equal(repeated.suiteGate, true)
  assert.equal(repeated.suiteRuns.length, 2)
  assert.equal(repeated.previewTree, first.previewTree)
  assert.equal(repeated.history.filter((h) => h.step === 2).length, 1)
  await api(suitePath, { action: 'cancel' })
  const warnPath = await add('Suites')
  const warn = await until(warnPath, (r) => r.status === 'Waiting')
  assert.equal(warn.step, 3)
  assert.equal(warn.suiteRuns[0].results[0].exit, 1)
  assert.equal(warn.suiteRuns[0].results[0].mode, 'advisory')
  await api(warnPath, { action: 'approve', expected: warn.updated })
  await until(warnPath, (r) => r.status === 'Completed')
  console.log('PASS suite-only gate, restart, pinned recheck without edits and advisory completion')
  const factory = await api(id)
  factory.config = snapshot.config
  factory.config.preview = { command: 'node preview.cjs', port: 3550 }
  factory.config.verification = { command: 'npm test', cycles: 0, browser: true }
  await api(id + '/config', factory, 200, 'PUT')
  const layoutConfig = await api(id)
  layoutConfig.config.stallMinutes = 1
  layoutConfig.config.verification = { command: 'npm test', cycles: 1, browser: true, responsive: true }
  await api(id + '/config', layoutConfig, 200, 'PUT')
  const layout = await add('Layout')
  const corrected = await until(layout, (r) => r.status === 'Waiting', 900)
  assert.equal(
    corrected.activity.filter(
      (a) => a.kind === 'recovery' && a.reason === 'stall' && a.text.includes('queued for recovery'),
    ).length,
    1,
  )
  console.log('PASS one-minute silent editor recovery in a clean worktree')
  assert.equal(corrected.corrections, 1)
  assert.equal(corrected.checks.length, 2)
  assert.equal(corrected.history.filter((x) => x.step === 2).length, 2)
  assert.equal(corrected.reviews[0].handoff.from, 'Lens')
  assert.equal(corrected.reviews[0].handoff.to, 'Patch')
  assert.match(corrected.evidence[0].error, /Layout failed at 1024px/)
  assert.notEqual(corrected.evidence[0].tree, corrected.previewTree)
  assert.equal(corrected.evidence.at(-1).tree, corrected.previewTree)
  assert.ok(corrected.evidence.at(-1).widths.some((w) => w.width === 1024 && w.frame && !w.problem))
  assert.ok(corrected.evidence[0].widths.some((w) => w.width === 1023 && w.frame && !w.problem))
  assert.equal(corrected.evidence.at(-1).error, undefined)
  assert.deepEqual(corrected.review.blockers, [])
  console.log('PASS automatic layout handoff, clean browser recheck and human gate')
  const restore = await api(id)
  restore.config.verification.cycles = 0
  delete restore.config.stallMinutes
  delete restore.config.verification.responsive
  await api(id + '/config', restore, 200, 'PUT')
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
  await checkManagerEvidence(id)
  await checkDashboardPreview(fixed, id)
  await checkTablet(fixed.id, id)
} finally {
  await stop()
  rmSync(root, { recursive: true, force: true })
}

async function checkManagerEvidence(id) {
  const factory = await api(id)
  factory.config.verification.cycles = 1
  await api(id + '/config', factory, 200, 'PUT')
  const shifts = id + '/shifts'
  const preview = await api(shifts, {
    action: 'plan',
    tasks: ['ManagerEvidence'],
    plan: {
      mode: 'coordinate',
      cli: 'claude',
      goal: 'Collect missing evidence on the existing patch',
      zone: 'UTC',
      deadline: Date.now() + 100000,
      allowEvidence: true,
      readyLimit: 1,
      calls: 2,
    },
  })
  assert.equal(preview.assessment.items[0].state, 'eligible')
  const path = id + '/runs/' + preview.assessment.items[0].id
  await api(shifts, { action: 'start', id: preview.id })
  const checked = await until(path, (r) => r.status === 'Waiting' && r.reviews?.length === 2)
  assert.equal(checked.reviews[0].evidenceOnly, true)
  assert.equal(checked.review.evidenceOnly, false)
  assert.deepEqual(checked.review.blockers, [])
  assert.ok(checked.reviewGate)
  assert.equal(checked.history.filter((h) => h.step === 2).length, 1)
  assert.equal(checked.checks.length, 2)
  assert.ok(checked.checks.every((c) => c.tree === checked.previewTree && c.exit === 0))
  assert.ok(checked.reviews.every((review) => review.tree === checked.previewTree))
  assert.equal(checked.expandedTree, checked.previewTree)
  assert.equal(checked.evidence.length, 3)
  const extra = checked.evidence.filter((e) => e.stage === 'Verify · Supplemental')
  assert.equal(extra.length, 1)
  assert.match(extra[0].plan.steps, /click Close/)
  assert.ok(checked.evidence.every((e) => !e.error && e.tree === checked.previewTree && e.plan.video))
  const recording = await fetch(url + path + '/preview/' + extra[0].id + '.webm', {
    headers: { 'X-Foundry': '1' },
  })
  assert.equal(recording.status, 200)
  const frames = Buffer.from(await recording.arrayBuffer())
  assert.ok(frames.length > 1000 && frames.subarray(0, 4).toString('hex') === '1a45dfa3')
  assert.deepEqual(
    checked.actions.map((a) => a.action),
    ['recheck'],
  )
  const shift = (await until(id, (f) => f.shifts[0].status === 'ended')).shifts[0]
  assert.equal(shift.callsUsed, 2)
  assert.equal(shift.journal.filter((j) => j.kind === 'advice' && j.usage?.cli === 'claude').length, 2)
  assert.equal(shift.assessment.items[0].state, 'ready')
  assert.equal(
    shift.journal.filter(
      (j) => j.kind === 'reserve' && j.action === 'recheck' && j.tree === checked.previewTree,
    ).length,
    1,
  )
  assert.equal(shift.journal.filter((j) => j.kind === 'recheck').length, 1)
  assert.equal((await api(path)).status, 'Waiting')
  console.log(
    'PASS manager requested one supplemental video on the same Git tree and stopped at human review',
  )
}

async function checkLivePreview() {
  const previous = process.env.TINYDEPT_SERVER_DIR
  const tree = git('rev-parse', 'HEAD^{tree}').trim()
  const snapshot = { repo, tree, config: { command: 'node preview.cjs', port: 3550 } }
  const run = { id: 'run', base: tree, status: 'Waiting', previewTree: tree }
  const actor = { role: 'operator' }
  const live = livePreviews()
  let id
  try {
    delete process.env.TINYDEPT_SERVER_DIR
    await assert.rejects(live.open({ role: 'admin', local: true }, run, snapshot), /same browser/)
    process.env.TINYDEPT_SERVER_DIR = root
    await assert.rejects(live.open({ role: 'viewer' }, run, snapshot), /operator or admin/)
    await assert.rejects(live.open({ ...actor, control: true }, run, snapshot), /operator or admin/)
    const info = await live.open(actor, run, snapshot)
    id = info.id
    assert.equal(info.tree, tree)
    assert.equal(info.url, undefined)
    assert.ok(live.busy())
    const request = { id, action: 'frame', events: [] }
    const frame = (...events) => live.handle(actor, run, { ...request, events })
    await assert.rejects(live.handle({ ...actor }, run, request), /expired/)
    await assert.rejects(live.handle(actor, { ...run, id: 'other' }, request), /expired/)
    await assert.rejects(frame({ type: 'key', key: 'Control+L' }), /Invalid/)
    await assert.rejects(frame({ type: 'click', x: -1, y: 1 }), /Invalid/)
    await assert.rejects(frame({ type: 'text', text: 'a'.repeat(513) }), /Invalid/)
    const initial = await frame()
    assert.equal(initial.readUInt16BE(0), 0xffd8)
    assert.equal(await frame(), null)
    const clicked = await frame({ type: 'click', x: 26 / 1280, y: 60 / 800 })
    assert(!initial.equals(clicked))
    const mobile = await frame(
      { type: 'resize', mobile: true },
      { type: 'key', key: 'Tab' },
      { type: 'scroll', x: 0.5, y: 0.5, dx: 0, dy: 100 },
    )
    assert(!mobile.equals(clicked))
    await assert.rejects(live.handle(actor, { ...run, previewTree: 'changed' }, request), /Run changed/)
    assert(!live.busy())
    await assert.rejects(frame(), /expired/)
    id = (await live.open(actor, run, snapshot)).id
    const reload = live.handle(actor, run, { id, action: 'frame', events: [{ type: 'reload' }] })
    const stop = live.handle(actor, run, { id, action: 'close' })
    assert.equal(await reload, null)
    await stop
    assert(!live.busy())
    console.log(
      'PASS managed live preview, operator and session isolation, input validation, interaction, resize and stale tree cleanup',
    )
  } finally {
    if (id && live.busy()) await live.handle(actor, run, { action: 'close', id })
    if (previous === undefined) delete process.env.TINYDEPT_SERVER_DIR
    else process.env.TINYDEPT_SERVER_DIR = previous
  }
}

// Exercise the compiled UI through the real auth and preview routes. Keep the
// Unix control path short on macOS, including when TMPDIR is a long path.
async function checkTablet(runId, id) {
  await stop()
  const home = mkdtempSync('/tmp/td-ui-')
  const dir = join(
    home,
    '.local/share/tinydept/servers',
    createHash('sha256').update(repo).digest('hex').slice(0, 16),
  )
  const accounts = join(dir, 'accounts.json')
  const { token, record } = issueKey('Tester', native ? 'admin' : 'operator')
  mkdirSync(dir, { mode: 0o700, recursive: true })
  writeFileSync(accounts, JSON.stringify([record]), { mode: 0o600 })
  const image = 'tinydept-watch-test:' + port
  const fixture = join(home, 'fixture')
  mkdirSync(fixture)
  writeFileSync(join(fixture, 'claude'), readFileSync(bin))
  writeFileSync(
    join(fixture, 'Dockerfile'),
    'FROM foundry-worker:1\nCOPY --chmod=755 claude /opt/test/claude\nENV PATH="/opt/test:${PATH}"\n',
  )
  let browser
  try {
    if (!native) execFileSync('docker', ['build', '-q', '-t', image, fixture])
    await start({
      HOME: home,
      FOUNDRY_ACCOUNTS: accounts,
      TINYDEPT_SERVER_DIR: dir,
      ...(native ? { TINYDEPT_NATIVE: '1' } : { FOUNDRY_WORKER_IMAGE: image }),
    })
    browser = await launchBrowser()
    const page = await browser.newPage({ viewport: { width: 1024, height: 768 }, hasTouch: true })
    page.setDefaultTimeout(18000)
    const login = await page.request.post(url + 'login', {
      headers: { Authorization: 'Bearer ' + token, 'X-Foundry': '1' },
    })
    assert(login.ok())
    if (native) {
      await page.goto(new URL('/runs/' + runId, url).href)
      await page
        .getByText(/Enable native previews and tests/)
        .first()
        .waitFor()
      assert.equal(await page.getByRole('button', { name: 'Live preview' }).count(), 0)
      await page.goto(new URL('/settings', url).href)
      const enabled = page.getByLabel('Enable native previews and tests')
      await enabled.check()
      await page.getByLabel('Preview variables').fill('TD_TEST=works')
      await page.getByRole('button', { name: 'Save changes', exact: true }).click()
      await page.getByText('Factory settings saved').first().waitFor()
      const state = await (
        await page.request.get(url + 'factories', { headers: { 'X-Foundry': '1' } })
      ).json()
      assert.equal(state.nativePreview.enabled, true)
      assert(!readFileSync(join(repo, '.tinydept/factory.yaml'), 'utf8').includes('TD_TEST'))
    }
    await page.goto(new URL('/runs/' + runId, url).href)
    await page.getByRole('button', { name: 'Live preview', exact: true }).first().tap()
    const dialog = page.getByRole('dialog', { name: 'Live preview' })
    const screen = dialog.locator('img')
    await screen.waitFor()
    assert.equal(await screen.evaluate((img) => img.naturalWidth), 1280)
    assert((await screen.boundingBox()).width > 750, 'Use the available landscape width')
    assert.equal(await dialog.getByText('Send text').count(), 0)
    await dialog.getByRole('button', { name: 'Phone' }).tap()
    await page.waitForFunction(() => document.querySelector('.liveDisplay img')?.naturalWidth === 390)
    await page.setViewportSize({ width: 768, height: 1024 })
    await wait(400)
    const picture = await screen.boundingBox()
    await page.touchscreen.tap(
      picture.x + (picture.width * 90) / 390,
      picture.y + (picture.height * 110) / 844,
    )
    await page.waitForFunction(() => document.activeElement.classList.contains('remoteTyping'))
    await page.keyboard.insertText('Only a test')
    assert(
      await dialog.evaluate(
        (el) => el.scrollWidth <= el.clientWidth && el.querySelector('img').height > 670,
      ),
    )
    const closed = page.waitForResponse(
      (res) =>
        res.request().method() === 'POST' &&
        res.url().endsWith('/preview') &&
        res.request().postDataJSON().action === 'close',
    )
    await dialog.getByRole('button', { name: 'Stop preview' }).tap()
    assert((await closed).ok())
    await dialog.waitFor({ state: 'hidden' })
    await checkSession(page, browser, runId, id, token)
    console.log('PASS signed-in operator tablet flow, touch, phone viewport, text and explicit shutdown')
  } finally {
    await browser?.close()
    await stop()
    try {
      if (!native) execFileSync('docker', ['image', 'rm', image])
    } catch {}
    rmSync(home, { recursive: true, force: true })
  }
}

async function checkSession(page, browser, runId, id, token) {
  const read = async () =>
    (await page.request.get(url + id + '/runs/' + runId, { headers: { 'X-Foundry': '1' } })).json()
  const before = await read()
  const roomUrl = url + id + '/runs/' + runId + '/preview'
  const button = (el, name) => el.getByRole('button', { name, exact: true })
  page.on('pageerror', (e) => console.error(e.message))
  page.on('console', (e) => {
    if (e.type() === 'error') console.error(e.text().slice(0, 150))
  })
  await button(page, 'Walkthrough with Lens').tap()
  await page.getByLabel('What should Lens check?').fill('Walk through a dialog interaction.')
  await button(page, 'Start session').tap()
  const live = page.getByRole('dialog', { name: 'Live walkthrough' })
  await live.waitFor()
  const room = (await read()).browserSessions[0].id
  const observer = await browser.newPage({ viewport: { width: 1060, height: 740 } })
  const login = await observer.request.post(url + 'login', {
    headers: { Authorization: 'Bearer ' + token, 'X-Foundry': '1' },
  })
  assert(login.ok())
  await observer.goto(new URL('/overview?view=board', url).href)
  const card = observer.locator('.workBoard article').filter({ hasText: /· Browser/ })
  await card.getByRole('button', { name: /Lens · Verify/ }).click()
  await button(observer, 'Watch live').click()
  assert.equal(new URL(observer.url()).searchParams.get('watch'), room)
  const canvas = live.locator('canvas')
  try {
    await observer.locator('.watchFeed canvas').waitFor({ timeout: 32000 })
    await canvas.waitFor()
    await button(live, 'Start Lens').tap()
    await live.getByText('Lens · Paused for you').waitFor()
    await button(live, 'Take control').tap()
    await live.getByText('Lens · You have control').waitFor()
    await observer.getByText('Lens · Tester has control').waitFor()
    assert.equal(await button(observer, 'Take control').count(), 0)
    assert(await live.evaluate((el) => el.scrollWidth <= el.clientWidth))
    await page.setViewportSize({ width: 768, height: 1024 })
    await wait(450)
    const box = await canvas.boundingBox()
    console.log('Portrait canvas', box)
    assert(box.width > 690)
    const spoof = await observer.request.post(roomUrl, {
      headers: { 'X-Foundry': '1' },
      data: { room, action: 'return', peer: 'missing' },
    })
    assert(!spoof.ok())
    // Rapid taps within 50px must still hit distinct controls.
    await page.touchscreen.tap(box.x + (box.width * 90) / 1360, box.y + (box.height * 110) / 900)
    await page.waitForFunction(() => document.activeElement.classList.contains('remoteTyping'))
    await page.keyboard.type('Cafo')
    await page.keyboard.press('Backspace')
    await page.keyboard.insertText('é')
    await wait(600)
    await page.touchscreen.tap(box.x + (box.width * 30) / 1360, box.y + (box.height * 60) / 900)
    await wait(850)
    await button(live, 'Add note').tap()
    await live.getByLabel('Note for review').fill('Tested by operator')
    await button(live, 'Hand back to Lens').tap()
    await live.getByText('Walkthrough complete').waitFor({ timeout: 35000 })
    const after = await read()
    assert.equal(after.status, before.status)
    assert.deepEqual(after.evidence, before.evidence)
    const review = after.browserReviews.at(-1)
    assert.equal(review.error, undefined)
    assert.equal(review.assisted, true)
    assert.deepEqual(review.notes, ['Tested by operator'])
    assert.match(review.report, /Confirmed/)
    assert.equal(after.browserSessions.length, 0)
    console.log('PASS live noVNC tap, second signed-in observer, note, handback and separate recording')
  } catch (e) {
    console.log('Live walkthrough:', (await live.innerText().catch(() => '')).slice(0, 500))
    throw e
  }
  await observer.close()
}

// The laptop can reach exactly one dashboard origin. App requests must stay on
// the runner, including when a reviewer opens a separate, pinned preview.
async function checkDashboardPreview(run, factory) {
  const browser = await launchBrowser()
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } })
    const context = page.context()
    const forbidden = []
    const dashboard = new URL(url).origin
    const endpoint = url + factory + '/runs/' + run.id + '/preview'
    const headers = { 'X-Foundry': '1' }
    const button = (el, name) => el.getByRole('button', { name, exact: true })
    await context.route('**/*', (route) => {
      const target = new URL(route.request().url())
      if (target.origin === dashboard) return route.continue()
      forbidden.push(target.origin)
      return route.abort()
    })
    const opens = []
    context.on('response', (res) => {
      if (
        res.url() === endpoint &&
        res.request().method() === 'POST' &&
        res.request().postDataJSON().action === 'open'
      )
        opens.push(res)
    })
    await page.goto(dashboard + '/runs/' + run.id)
    const dialog = page.getByRole('dialog', { name: 'Live preview' })
    const preview = page.getByRole('region', { name: 'Run preview' }).first()
    await button(preview, 'Play video').click()
    const clip = preview.getByLabel('Browser verification recording')
    await clip.waitFor()
    await page.waitForFunction(() => document.querySelector('.runEvidence video')?.currentTime > 0)
    // Inject transient and persistent decoder failures without changing the saved evidence.
    const reloads = await clip.evaluate((video) => {
      let attempts = 0
      video.load = () => attempts++
      Object.defineProperty(video, 'error', { value: { code: 3 } })
      Object.defineProperty(video, 'currentTime', { value: 0 })
      for (let i = 0; i < 3; i++) video.dispatchEvent(new Event('error'))
      return attempts
    })
    assert.equal(reloads, 2)
    await preview.getByRole('alert').filter({ hasText: 'Download the video' }).waitFor()
    assert.match(
      await preview.getByRole('link', { name: 'Download video' }).getAttribute('href'),
      /^blob:/,
    )
    await button(preview, 'Screenshot').click()
    console.log('PASS recording playback, bounded decoder recovery and video download fallback')
    await button(preview, 'Live preview').click()
    await dialog.locator('img').waitFor()
    const info = await opens[0].json()
    assert.equal(info.tree, run.previewTree)
    assert.equal(info.url, undefined)
    const cookie = (await context.cookies(endpoint)).find((c) => c.name.endsWith(info.id))
    assert(cookie?.httpOnly && cookie.sameSite === 'Strict')
    const anonymous = await browser.newContext()
    for (const action of ['frame', 'close']) {
      const res = await anonymous.request.post(endpoint, {
        headers,
        data: { action, id: info.id, events: [] },
      })
      assert(!res.ok())
    }
    await anonymous.close()
    await button(dialog, 'Full screen').click()
    assert.equal((await dialog.boundingBox()).width, 1440)
    await button(dialog, 'Changes').click()
    const diff = dialog.getByLabel('File changes')
    await diff.waitFor()
    assert.match(await diff.textContent(), /clean/)
    assert((await dialog.locator('img').boundingBox()).x < (await diff.boundingBox()).x)
    await button(dialog, 'Exit full screen').click()
    const link = dialog.getByRole('link', { name: 'Open preview in new tab' })
    const target = new URL(await link.getAttribute('href'))
    assert.equal(target.origin, dashboard)
    assert.equal(target.searchParams.get('live'), info.tree)
    assert.equal(target.searchParams.get('factory'), factory)
    assert(!target.href.includes(info.id))
    const popup = context.waitForEvent('page')
    await link.click()
    const second = await popup
    await button(second, 'Start live preview').waitFor()
    assert.equal(opens.length, 1, 'shared links must not run code on navigation')
    await button(second, 'Start live preview').click()
    await second.locator('.liveDisplay img').waitFor()
    assert.equal(opens.length, 2)
    assert.notEqual((await opens[1].json()).id, info.id)
    await button(second, 'Stop preview').click()
    await second.locator('dialog.livePreview').waitFor({ state: 'hidden' })
    const wrong = '0'.repeat(40)
    target.searchParams.set('live', wrong)
    await second.goto(target.href)
    await second.getByText(/older revision/).waitFor()
    assert.equal(opens.length, 2)
    await second.close()
    const stale = await page.request.post(endpoint, {
      headers,
      data: { action: 'open', expected: run.updated, tree: wrong },
    })
    assert.match((await stale.json()).error, /older revision/)
    await page.setViewportSize({ width: 375, height: 812 })
    assert(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth))
    await button(dialog, 'Changes').click()
    await button(dialog, 'Phone').click()
    await page.waitForFunction(() => document.querySelector('.liveDisplay img')?.naturalWidth === 390)
    const closed = page.waitForResponse(
      (r) => r.url() === endpoint && r.request().postDataJSON()?.action === 'close',
    )
    await button(dialog, 'Stop preview').click()
    assert((await closed).ok())
    assert(!(await context.cookies(endpoint)).some((c) => c.name.endsWith(info.id)))
    assert.deepEqual(forbidden, [])
    assert.equal((await api(factory + '/runs/' + run.id)).status, 'Waiting')
    assert.equal(await button(preview, 'Start direct preview').isVisible(), false)
    await preview.getByText(/Advanced · Direct access/).click()
    await button(preview, 'Start direct preview').waitFor()
    console.log(
      'PASS dashboard-only origin, private cookies, split diff, full screen, pinned links, independent sessions and stale revision rejection',
    )
  } finally {
    await browser.close()
  }
}
