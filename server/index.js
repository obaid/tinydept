import { requireSuiteGrant, suiteGrant } from './suites.js'
import { suiteFailures } from '../src/suites.js'
import { machineAccess, environmentFor } from '../src/groups.js'
import { probeMachine } from './mola.js'
import { ownershipRoutes, routing, reviewFor } from './ownership.js'
import { localListener } from './local-listener.js'
import { installBrowserSockets } from './browser-rfb.js'
import { hasReview, roomsFor } from './browser-room.js'
import { loadNotes } from './repository-tools.js'
import { captureKnowledge, knowledgeRoutes, reconcileKnowledge } from './knowledge.js'
import { captureLearning, learningRoutes, reconcileLearning } from './learning.js'
import { shiftController } from './shifts.js'
import { applyRules, checkRules, ruleRoutes } from './rules.js'
import { officeFeed, deskArtifact } from './office.js'
import { dashboardUpdates } from './updates.js'
import { releases } from './releases.js'
import { partialCost } from './usage.js'
import { projectTools, reviewConfig, projectAccess } from './factory-mcp.js'
import { referenceRoutes } from './references.js'
import { previewRoutes } from './preview-routes.js'
import { configurePreviews, previewSettings, preparePreviewSettings } from './preview-settings.js'
import { closePreviews } from './preview.js'
import { watchMerges, checkingMerge } from './merge-watch.js'
import {
  addBlockers,
  waitForMerge,
  removeBlocker,
  resolveBlockers,
  park,
  stopBlockedClock,
} from './blockers.js'
import { pending, answer, ask, finishDiscussion, feedbackOrigin } from './inbox.js'
import { voiceNotes } from './voice-note.js'
import { blueprintDrafts, plannedConfig } from './blueprint-draft.js'
import { projectMode } from './project.js'
import { initFolder, legacy } from './project-folder.js'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { feedbackPlan, measure } from './feedback.js'
import {
  verificationHold,
  reviewProblem,
  needsVideo,
  beforeShip,
  canSchedule,
  issueDependencies,
} from '../src/delivery.js'
import { changePr, event } from './github.js'
import { enableTools } from './cli-install.js'
import { signInRoutes } from './signins.js'
import { group, groups, loopPreview, revise } from './stages.js'
import express from 'express'
import { randomUUID, randomBytes } from 'node:crypto'
import { storage } from './storage.js'
import { workspaceRoutes, visible, workspaceList } from './workspaces.js'
import { serverFor } from './connections.js'
import { runnerStatus, workerProfile } from './cli.js'
import { modelCatalog } from './models.js'
import { z } from 'zod'
import { correctTarget } from './verification.js'
import { protect } from './auth.js'
import { deployment, listenControl, localControl, nativeServer } from './deployment.js'
import { integrations, linked, record, attribute } from './integrations.js'
import { eventFor } from './hooks.js'
import { issuePoller, polling, pollSettings, repositoryLabels } from './issue-polling.js'
import {
  primary,
  config,
  cli,
  task,
  nonempty,
  visualCheck,
  automation,
  defaults,
  benchmark,
  builtins,
} from './schema.js'
import {
  run,
  discuss,
  home,
  move,
  stop,
  active,
  inspect,
  git,
  patch,
  publish,
  patchHash,
  evidenceFolder,
} from './runner.js'
import { checkArtifacts } from './visual.js'
const local =
  process.env.FOUNDRY_SUPERVISED === '1' &&
  process.env.PORT === 'auto' &&
  !process.env.TINYDEPT_SERVER_DIR
    ? await localListener()
    : null
const port = local?.port ?? Number(process.env.PORT || 4173)
if (local) process.env.PORT = String(port)
const app = express()
app.use((req, res, next) => {
  res.set('X-Frame-Options', 'DENY')
  next()
})
process.umask(0o077)
enableTools()
// "Update and restart" can replace just the dashboard under an older
// supervisor. Migrate before SQLite opens, while the previous worker is gone.
const projectRoot = process.env.FOUNDRY_PROJECT
if (projectRoot && process.env.FOUNDRY_HOME === join(projectRoot, legacy, '.local'))
  initFolder(projectRoot, process.env.FOUNDRY_SUPERVISED === '1' && process.env.FOUNDRY_INSTANCE)
const office = officeFeed()
const db = storage(home, office.changed)
const { factories, save } = db
app.disable('x-powered-by')
const authorizeBrowser = protect(app, port, db)
const requireItem = (item) => {
  if (!item) throw Error('Item unavailable')
  return item
}
function requireEnabled(f) {
  if (f.factoryState)
    throw Error('This factory is ' + f.factoryState + '. Resume it from All factories first.')
}
function enqueue(f, input, source = 'Manual', trial) {
  requireEnabled(f)
  if (f.runs.filter((r) => ['Queued', 'Blocked'].includes(r.status)).length >= 50)
    throw Error('Queue full')
  const { prompt, skipSpec } = task.parse(input)
  requireSuiteGrant(f)
  const c = structuredClone(f.config)
  const reviewOnly = source === 'Manual' && input.reviewOnly === true
  if (reviewOnly) {
    if (!project || ['off', 'observe'].includes(f.projectAccess))
      throw Error('Enable project suggestions in Settings first.')
    reviewConfig(c)
  }
  // A one-run override applies to every enabled stage and judge. Model IDs
  // are provider-specific, so never carry them over to a different CLI.
  if (source === 'Manual' && input.cli !== undefined) {
    const selected = cli.parse(input.cli)
    for (const a of [...c.agents, ...c.scorers]) {
      if ((a.cli ?? 'codex') !== selected) a.model = ''
      a.cli = selected
    }
  }
  for (const binding of c.mcp) serverFor(db, f.workspace, binding.serverId)
  const snapshot = {
    source: source === 'Shift' ? 'Manual' : source,
    config: c,
    benchmark: trial,
    reviewOnly,
  }
  applyRules(f, snapshot)
  const target = primary(c, skipSpec)
  if (trial) {
    target.model = trial.model
    if (trial.cli) target.cli = trial.cli
  }
  const r = {
    id: randomUUID(),
    number: f.sequence + 1,
    workspace: f.workspace,
    isolated: !!workerProfile(db.resources.get(f.workspace)),
    title: prompt.split('\n')[0].slice(0, 110),
    prompt,
    skipSpec,
    status: 'Queued',
    reviewOnly: reviewOnly || undefined,
    autonomous:
      (project && f.projectAccess === 'autonomous' && source === 'Manual' && !reviewOnly) || undefined,
    inboxVersion: 1,
    scopeVersion: 1,
    resilient: !!project && !trial,
    config: c,
    verificationAccess: f.verificationAccess?.slice(),
    rules: snapshot.rules,
    reviewOwner: f.reviewOwner && { ...f.reviewOwner },
    step: -1,
    source,
    created: Date.now(),
    updated: Date.now(),
    hasPatch: false,
    tokens: 0,
    elapsed: 0,
    cost: null,
    scores: [],
    history: [],
    benchmark: trial,
    cli: target.cli || 'codex',
    model: target.model,
    version: f.version || 0,
  }
  captureKnowledge(f, r)
  captureLearning(f, r)
  move(r)
  if (
    source === 'Manual' &&
    input.blockers !== undefined &&
    (!Array.isArray(input.blockers) || input.blockers.length)
  )
    addBlockers(f, r, input.blockers, input.author)
  f.sequence = r.number
  f.runs.unshift(r)
  return r
}
const services = integrations({ save, enqueue, runAction, patchHash })
const githubPolls = issuePoller({ enqueue, save, credentials: services.credentials, record, attribute })
const shifts = shiftController({ db, enqueue, runAction, active })
function tick() {
  for (const f of factories) {
    shifts.tick(f)
    if (f.factoryState) continue
    if (project) services.tick(f)
    for (const a of f.automations) {
      if (project && polling(a)) githubPolls.tick(f, a)
      if (a.kind === 'Schedule' && a.enabled && a.next <= Date.now()) {
        if (f.config.mcp.some((b) => !db.resources.get(b.serverId)?.approved)) continue
        if (f.runs.filter((r) => ['Queued', 'Blocked'].includes(r.status)).length >= 50) continue
        const r = enqueue(f, a, 'Schedule')
        attribute(f, a, r)
        a.next = Date.now() + a.hours * 3600000
        save(f, r)
      }
    }
    for (const r of f.runs)
      if (r.status === 'Blocked') {
        if (resolveBlockers(f, r)) save(f, r)
        watchMerges(f, r, save)
      }
    const running = f.runs.filter((r) => active(r.id)).length
    let slots = f.config.maxConcurrentRuns - running
    const requests = f.runs
      .filter((r) => r.asking === 'queued')
      .sort((a, b) => a.discussion.at(-1).at - b.discussion.at(-1).at)
    for (const r of shifts.order(f, requests, Math.max(slots, 0))) {
      discuss(r, () => save(f, r), db)
      slots--
    }
    if (f.config.holdForReview) {
      slots -= f.runs.filter((r) => r.status === 'Waiting' && !r.intake && !active(r.id)).length
    }
    // Sequence numbers stay ordered even for tasks queued within the same millisecond.
    const ready = f.runs
      .filter(
        (r) =>
          r.status === 'Queued' && !r.paused && !active(r.id) && !(r.recovery?.retryAt > Date.now()),
      )
      .sort((a, b) => a.number - b.number)
    for (const r of shifts.order(f, ready, Math.max(slots, 0)))
      run(f, r, () => save(f, r), db, shifts.canDispatch)
  }
}
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff')
  res.set('Referrer-Policy', 'no-referrer')
  if (!process.argv.includes('--dev'))
    res.set(
      'Content-Security-Policy',
      `default-src 'self'; connect-src 'self' ${process.env.FOUNDRY_ORIGIN?.replace('https:', 'wss:') || 'ws://127.0.0.1:' + port + ' ws://localhost:' + port}; img-src 'self' blob: data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'`,
    )
  next()
})
app.use(
  '/api',
  express.json({
    limit: '512kb',
    verify(req, res, buf) {
      req.rawBody = buf
    },
  }),
)
const updateState = dashboardUpdates(
  app,
  () => {
    if (!project || !factories.length) return 'Finish project setup first.'
    if (shifts.busy()) return 'Wait for the shift assessment to finish.'
    for (const f of factories) {
      for (const r of f.runs) {
        if (active(r.id) || r.status === 'Running' || r.asking || r.shipping || publishing.has(r.id))
          return 'Wait for run #' + r.number + ' to finish its current work.'
        if (checkingMerge(r)) return 'Wait for the merge check to finish.'
      }
      if (services.busy(f) || githubPolls.busy()) return 'Wait for the automation sync to finish.'
    }
    if (previewBusy()) return 'Stop open previews and wait for captures to finish.'
    if (cancelSignIns.busy()) return 'Finish the current CLI installation or sign-in first.'
    return null
  },
  () => shutdown('update'),
)
app.post('/api/hooks/:id', (req, res) => {
  for (const f of factories) {
    const a = f.automations.find(
      (a) => a.id === req.params.id && a.enabled && !linked(a) && a.kind !== 'Schedule',
    )
    if (!a || f.factoryState) continue
    const e = eventFor(a, req)
    if (!e) break
    if (e.challenge) return res.json({ challenge: e.challenge })
    if (e.prompt === undefined) return res.sendStatus(204)
    const sourceEvent =
      ['Slack', 'Linear'].includes(a.kind) && e.id ? [a.kind, a.scope, e.id].join('/') : undefined
    const existing =
      e.id &&
      f.runs.find(
        (r) =>
          r.delivery === a.id + '/' + e.id ||
          (sourceEvent && r.sourceEvent === sourceEvent) ||
          (e.githubIssue && r.githubIssue === e.githubIssue),
      )
    if (existing) return res.json({ id: existing.id })
    if (f.runs.filter((r) => r.intake && r.status === 'Waiting').length >= 50) return res.sendStatus(429)
    const r = enqueue(
      f,
      { prompt: [a.prompt, nonempty.parse(e.prompt)].filter(Boolean).join('\n') },
      a.kind,
    )
    if (sourceEvent) r.sourceEvent = sourceEvent
    if (e.githubIssue) r.githubIssue = e.githubIssue
    if (e.id) r.delivery = a.id + '/' + e.id
    if (a.kind !== 'Webhook') {
      r.intake = true
      r.status = 'Waiting'
    }
    attribute(f, a, r)
    save(f, r)
    return res.json({ id: r.id })
  }
  res.sendStatus(403)
})
export const project = await projectMode(app, db, process.env.FOUNDRY_PROJECT, updateState)
configurePreviews(
  projectRoot,
  () =>
    !!project &&
    !db.resources.get('default')?.isolated &&
    !db.resources.has('owner') &&
    !db.all('member').length &&
    (nativeServer() || (!process.env.TINYDEPT_SERVER_DIR && !process.env.FOUNDRY_ACCOUNTS)),
)
const timer = setInterval(tick, 1000)
if (project) {
  db.projectTools = (f, r, step) => projectTools(f, enqueue, save, r, step)
  app.post('/api/project/mcp', (req, res) => {
    if (
      (!req.actor.local && !localControl(req)) ||
      !process.env.FOUNDRY_INSTANCE ||
      req.body.instance !== process.env.FOUNDRY_INSTANCE
    )
      return res.sendStatus(403)
    const target =
      req.body.factory === undefined
        ? project.primary()
        : factories.find((f) => f.id === req.body.factory)
    const tools = db.projectTools(requireItem(target))
    if (req.body.list === true) return res.json({ tools: tools.list() })
    if (Buffer.byteLength(req.rawBody) > 8192) throw Error('Tool input too large.')
    res.json(tools.call(req.body.name, req.body.args))
  })
  app.post('/api/workspaces', (req, res) =>
    res.status(400).json({ error: 'Start Tiny Dept. in another folder for a separate project.' }),
  )
}
voiceNotes(app)
blueprintDrafts(app, db)
workspaceRoutes(app, db, home)
const cancelSignIns = signInRoutes(app, project)
app.param('fid', (req, res, next, id) => {
  req.f = factories.find((f) => f.id === id && visible(req.actor, f.workspace))
  if (!req.f) return res.status(404).json({ error: 'Factory unavailable.' })
  next()
})
app.param('rid', (req, res, next, id) => {
  req.r = requireItem(req.f.runs.find((r) => r.id === id))
  next()
})
ownershipRoutes(app, db, scoped)
ruleRoutes(app, save)
knowledgeRoutes(app, save, git, loadNotes)
learningRoutes(app, save)
shifts.routes(app)
const previewBusy = previewRoutes(app, save, db)
function scoped(req) {
  const workspaces = workspaceList(db, req.actor)
  const list = factories.filter((f) => visible(req.actor, f.workspace))
  const selected = list.find((f) => f.id === req.query.factory) || list[0]
  const workspace =
    workspaces.find((w) => w.id === (req.query.workspace || selected?.workspace)) || workspaces[0]
  return { list, workspaces, workspace }
}
app.get('/api/runners', async (req, res) => {
  const { workspace } = scoped(req)
  if (project && req.actor.owner) await project.refreshTools()
  res.json(workspace ? await runnerStatus(true, workerProfile(workspace)) : {})
})
const starters = builtins.map((t) => {
  const config = defaults(undefined, t.id)
  const preview = loopPreview({ ...t, config })
  if (t.id === 'minimal') {
    const { stage, name, instructions, gate } = config.agents[0]
    preview.firstStage = { stage, name, instructions, gate }
    preview.multiAgent = true
  }
  return preview
})
function savedLoops(workspace) {
  return db.all('loop').filter((t) => t.workspace === workspace)
}
function templateFor(workspace, id) {
  if (starters.some((t) => t.id === id)) return null
  const t = savedLoops(workspace).find((t) => t.id === id)
  if (!t) throw Error('Factory loop unavailable in this workspace.')
  for (const binding of t.config.mcp) serverFor(db, workspace, binding.serverId)
  return t
}
app.post('/api/:fid/loops', (req, res) => {
  const f = req.f
  const name = nonempty.max(48).parse(req.body.name)
  if (req.body.version !== (f.version || 0)) throw Error('Blueprint changed. Reopen the loop manager.')
  const saved = savedLoops(f.workspace)
  if (saved.length >= 40)
    throw Error('Remove an unused loop first. Each workspace can save up to 40 loops.')
  if ([...starters, ...saved].some((t) => t.name.toLowerCase() === name.toLowerCase()))
    throw Error('Choose a unique loop name.')
  const id = randomUUID()
  for (const binding of f.config.mcp) serverFor(db, f.workspace, binding.serverId)
  db.store({ id, type: 'loop', workspace: f.workspace, name, config: config.parse(f.config) })
  res.json({ id })
})
app.put('/api/workspaces/:wid/default-loop', (req, res) => {
  const defaultLoop = nonempty.parse(req.body.template)
  templateFor(req.workspace.id, defaultLoop)
  db.store({ ...req.workspace, defaultLoop })
  res.json({ ok: true })
})
app.delete('/api/workspaces/:wid/loops/:loopId', (req, res) => {
  const id = req.params.loopId
  if (!savedLoops(req.workspace.id).some((t) => t.id === id)) throw Error('Loop unavailable.')
  if (req.workspace.defaultLoop === id)
    throw Error('Choose a different default before removing this loop.')
  db.remove(id)
  res.json({ ok: true })
})
app.post('/api/releases/check', async (req, res) => {
  if (!req.actor.owner) return res.sendStatus(403)
  await releases.check(true)
  res.json(releases.state())
})
app.get('/api/factories', async (req, res) => {
  // Dashboard polls must never wait on npm.
  releases.check()
  const { list, workspaces, workspace } = scoped(req)
  res.json({
    release: { ...releases.state(), update: updateState(req.actor) },
    selfHosted: !!process.env.TINYDEPT_SERVER_DIR,
    nativeServer: nativeServer(),
    nativePreview:
      req.actor.owner && !req.actor.control && !localControl(req) ? previewSettings() : undefined,
    referenceUploads: true,
    runners: workspace ? await runnerStatus(false, workerProfile(workspace)) : {},
    actor: req.actor,
    starters,
    project: project?.summary(),
    workspaces: workspaces.map((w) => ({
      ...w,
      defaultLoop: w.defaultLoop || 'loop',
      loops: savedLoops(w.id).map(loopPreview),
    })),
    list: list.map(({ name, id, workspace, repo, factoryState }) => ({
      name,
      id,
      workspace,
      repo,
      factoryState,
    })),
  })
})
app.post('/api/factories', async (req, res) => {
  const name = nonempty.max(42).parse(req.body.name)
  const workspace = req.body.workspace || 'default'
  if (!workspaceList(db, req.actor).some((w) => w.id === workspace))
    return res.status(403).json({ error: 'Workspace unavailable.' })
  if (
    project &&
    (!req.actor.owner ||
      !project.primary() ||
      req.body.project !== true ||
      workspace !== 'default' ||
      (req.body.repo !== undefined && req.body.repo !== project.root))
  )
    throw Error('Add factories from this project as the owner. Other checkouts need a separate project.')
  const path = project ? project.root : nonempty.parse(req.body.repo)
  if (!req.actor.owner && !factories.some((f) => f.workspace === workspace && f.repo === path))
    return res.status(403).json({ error: 'The runner owner must connect this repository first.' })
  const info = await inspect(path)
  if (!req.actor.owner && path !== info.repo) throw Error('Repository path changed.')
  const template =
    nonempty.optional().parse(req.body.template) ?? db.resources.get(workspace).defaultLoop ?? 'loop'
  const saved = templateFor(workspace, template)
  if (req.body.agents !== undefined && (!req.actor.owner || template !== 'minimal'))
    throw Error('Choose a custom pipeline as the owner.')
  const f = {
    id: randomUUID(),
    name,
    ...info,
    workspace,
    sequence: 0,
    config:
      req.body.agents !== undefined
        ? plannedConfig(req.body)
        : saved
          ? config.parse(saved.config)
          : defaults(cli.optional().parse(req.body.cli), template),
    runs: [],
    automations: [],
  }
  project?.add(f)
  save(f)
  factories.push(f)
  res.json({ id: f.id })
})
app.post('/api/:fid/manage', (req, res) => {
  const f = req.f
  if (!req.actor.owner || req.actor.control) return res.sendStatus(403)
  const { name, state, version } = z
    .object({
      name: nonempty.max(42),
      state: z.enum(['active', 'paused', 'archived']),
      version: z.number().int(),
    })
    .strict()
    .parse(req.body)
  if (f.definitionError) throw Error(f.definitionError)
  if (version !== (f.version || 0))
    throw Error('Factory changed. Reopen Manage to review the latest settings.')
  if (state === 'archived') {
    if (project?.primary() === f) throw Error('The original project factory can be paused.')
    if (
      f.runs.some(
        (r) =>
          active(r.id) ||
          r.asking ||
          r.shipping ||
          hasReview(r) ||
          ['Queued', 'Blocked', 'Running', 'Waiting'].includes(r.status),
      )
    )
      throw Error('Finish or cancel outstanding runs before archiving.')
  }
  if (f.name !== name) project?.update(f, name, f.config)
  f.name = name
  f.factoryState = state === 'active' ? undefined : state
  if (f.factoryState) services.pause(f)
  f.version = version + 1
  save(f)
  res.json({ ok: true })
})
app.get('/api/:fid/office', office.read)
app.get('/api/:fid/runs/:rid/desk/:step', (req, res) => {
  const allowed =
    process.env.TINYDEPT_SERVER_DIR &&
    !req.actor.control &&
    ['admin', 'operator'].includes(req.actor.role)
  const screen = deskArtifact(req.r, Number(req.params.step), allowed ? roomsFor(req.r) : [])
  if (!screen) return res.sendStatus(404)
  res.set('Cache-Control', 'no-store').json(screen)
})
app.get('/api/:fid/models/:provider', async (req, res) => {
  const provider = cli.parse(req.params.provider)
  const profile = workerProfile(requireItem(db.resources.get(req.f.workspace)))
  res.set('Cache-Control', 'no-store').json(await modelCatalog(provider, profile))
})
app.get('/api/:fid', (req, res) => {
  const f = req.f
  if (f.revision && req.query.revision === f.revision) return res.json({ unchanged: true })
  res.json({
    ...f,
    suiteConfirmationNeeded: suiteGrant(f.config) !== f.suiteGrant,
    learning: undefined,
    shifts: req.actor.owner && !req.actor.control ? f.shifts : undefined,
    reviewRouting: routing(db, f.workspace, f.reviewOwner, req.actor),
    rules: f.rules?.map(({ history, ...row }) => row),
    automations: f.automations.map(({ secret, baseline, ...a }) => a),
    runs: f.runs.map(
      ({
        history,
        knowledge,
        learned,
        changedPaths,
        repositories,
        rules,
        config,
        prompt,
        delivery,
        shipDraft,
        progress,
        activity,
        actions,
        publishFolder,
        checks,
        suiteRuns,
        reviews,
        plan,
        review,
        rework,
        discussion,
        issueThread,
        usage,
        ...r
      }) => {
        const agents = group({ config, ...r }).map((i) => config.agents[i])
        const agentNames = agents.map((a) => a.name)
        return {
          ...r,
          verificationHold: verificationHold({ ...r, config, review, checks, suiteRuns }),
          verificationEnvironment: environmentFor(config, config.agents[r.step]),
          scopedRepositories: knowledge?.managed,
          reviewRouting: reviewFor(db, r, req.actor),
          approvalRules:
            !r.intake && r.status === 'Waiting'
              ? rules?.filter(
                  (rule) => rule.kind === 'approval' && agents.some((a) => a.stage === rule.stage),
                )
              : undefined,
          shipDraft: shipDraft ? { by: shipDraft.by, hash: shipDraft.hash } : undefined,
          costPartial: partialCost({ ...r, usage }),
          turns: discussion?.length || 0,
          questions: pending({ ...r, history, config }).map((q) => ({
            ...q,
            agent: config.agents[q.step].name,
            stage: config.agents[q.step].stage,
          })),
          answered: history.filter((h) => h.decisions).length,
          agentNames,
          reports: history
            .filter((h) => !h.user && !h.paused && h.duration != null)
            .map((h) => ({
              name: config.agents[h.step].name,
              stage: config.agents[h.step].stage,
              at: h.at,
              duration: h.duration,
            })),
          reviewers: r.status === 'Waiting' ? agentNames : undefined,
          stage: config.agents[r.step].stage,
          latest: r.status === 'Running' ? activity?.at(-1)?.text || progress : undefined,
          stages: agents.map((a) => a.stage),
        }
      },
    ),
  })
})
app.get('/api/:fid/environments/:provider', async (req, res) => {
  if (!req.actor.owner || req.actor.control || localControl(req)) return res.sendStatus(403)
  const provider = z.enum(['mola-core', 'mola-cloud']).parse(req.params.provider)
  res.set('Cache-Control', 'no-store').json(await probeMachine(provider))
})
app.put('/api/:fid/config', (req, res) => {
  const f = req.f
  const next = config.parse(req.body.config)
  if (
    (f.knowledge || f.learning?.checks?.some((c) => !c.archived)) &&
    !req.actor.owner &&
    JSON.stringify(next.agents) !== JSON.stringify(f.config.agents)
  )
    throw Error('The owner manages agents with knowledge or repository grants.')
  const nextGrant = suiteGrant(next)
  if (nextGrant !== f.suiteGrant || nextGrant !== suiteGrant(f.config)) {
    if (!req.actor.owner || req.actor.control || localControl(req))
      throw Error('Only the runner owner can change test suites and their policies.')
    if (nextGrant && suiteGrant(f.config) !== f.suiteGrant && req.body.authorizeSuites !== true)
      throw Error('Review and confirm the imported test suites in Settings first.')
  }
  const requested = machineAccess(next)
  const granted = f.verificationAccess || []
  if (requested.length || granted.length || machineAccess(f.config).length) {
    if (!req.actor.owner || req.actor.control || localControl(req))
      throw Error('Only the runner owner can edit a factory using Mola.')
    if (
      requested.some(
        (id) =>
          !granted.includes(id) &&
          !(Array.isArray(req.body.authorizeMachines) && req.body.authorizeMachines.includes(id)),
      )
    )
      throw Error('Confirm the verification environment as the owner in Settings.')
  }
  checkRules(f.rules, next)
  for (const binding of next.mcp) serverFor(db, f.workspace, binding.serverId)
  const name = nonempty.max(42).parse(req.body.name)
  if ((f.version || 0) !== (req.body.version || 0))
    throw Error('Configuration changed. Reopen the editor to get the latest changes.')
  const access = projectAccess.optional().parse(req.body.projectAccess)
  if (access !== undefined && (!req.actor.owner || !project))
    throw Error('Only project owners can set agent access.')
  let applyPreviews
  if (req.body.nativePreview !== undefined) {
    if (!project || !req.actor.owner || localControl(req)) return res.sendStatus(403)
    if (previewBusy() || factories.some((factory) => factory.runs.some((r) => active(r.id))))
      throw Error('Finish running checks and stop previews before changing native execution.')
    applyPreviews = preparePreviewSettings(req.body.nativePreview, req.actor)
  }
  project?.update(f, name, next, req.body.deliveryMode)
  applyPreviews?.()
  if (access !== undefined) f.projectAccess = access
  f.version = (f.version || 0) + 1
  reconcileKnowledge(f, next)
  reconcileLearning(f, next)
  if (requested.length || granted.length) f.verificationAccess = requested
  f.suiteGrant = nextGrant
  f.config = next
  f.name = name
  save(f)
  res.json({ ok: true })
})
app.post('/api/:fid/integrations/:kind', async (req, res) => {
  if (!project || !req.actor.owner) return res.sendStatus(403)
  const { kind } = req.params
  const { action, scope } = req.body
  if (kind === 'Jira' && action === 'login' && !req.actor.local) return res.sendStatus(403)
  if (action === 'options') {
    res.json(
      await services.options(
        req.f,
        kind,
        nonempty.max(200).optional().parse(scope),
        z.enum(['labels', 'members']).optional().parse(req.body.field),
      ),
    )
  } else res.json(await services.connect(req.f, kind, req.body))
})
app.post('/api/:fid/automations/preview', async (req, res) => {
  if (!project || !req.actor.owner) return res.sendStatus(403)
  const a = automation.parse({ ...req.body, name: 'Preview' })
  if (!linked(a)) {
    if (a.kind === 'Schedule') {
      nonempty.parse(a.prompt)
      return res.json({
        message:
          'Valid schedule. First run ' +
          new Date(Date.now() + a.hours * 3600000).toISOString() +
          ' if saved now.',
      })
    }
    if (a.kind === 'Webhook')
      return res.json({
        message:
          'Valid prompt webhook. Save to get a URL and token. Send {} to test authentication without starting work.',
      })
    if (a.kind === 'Jira' || !a.scope || !a.secretRef || !process.env[a.secretRef])
      throw Error('Check the scope and signing secret environment variable.')
    return res.json({
      message:
        'Scope set and signing variable found. Send a signed test event after saving to verify delivery.',
    })
  }
  if (a.connected && !['Linear', 'Slack', 'Jira'].includes(a.kind))
    throw Error('Choose a connected source.')
  try {
    const rows = await services.inspect(req.f, a)
    res.json({ count: rows.length, sample: rows.slice(0, 4).map((item) => item.title.slice(0, 150)) })
  } catch {
    throw Error('Test failed. Check the connection, filter and access in Settings.')
  }
})
app.get('/api/:fid/github-labels', async (req, res) => {
  if (!project || !req.actor.owner) return res.sendStatus(403)
  res.json(await repositoryLabels(req.f.github, (await services.credentials(req.f, 'GitHub')).token))
})
app.post('/api/:fid/automations', async (req, res) => {
  const f = req.f
  const a = automation.parse(req.body)
  const current = req.body.id ? requireItem(f.automations.find((b) => b.id === req.body.id)) : null
  if (a.kind === 'Jira' && !a.connected) throw Error('Connect Jira first.')
  if ((a.connected || current?.connected || a.updates) && (!project || !req.actor.owner))
    return res.sendStatus(403)
  const linear = a.connected && a.kind === 'Linear'
  if (a.conversation && (!(polling(a) || linear) || !a.updates))
    throw Error('Enable GitHub or Linear polling and issue updates before enabling conversations.')
  if ((a.linearLabels || a.linearReviewers) && !linear) throw Error('Connect Linear first.')
  if (a.linearReviewers && !a.conversation) throw Error('Enable Linear conversations first.')
  if (a.teamCommands && (!a.conversation || !polling(a)))
    throw Error('Enable GitHub conversations first.')
  if (a.notifyChannel && (!a.updates || a.kind === 'Slack'))
    throw Error('Enable source updates before sending merge notifications.')
  if (a.updates && !linked(a)) throw Error('Select a connected trigger for updates.')
  if (
    (a.startState || a.reviewState || a.mergeState) &&
    (!a.connected || !a.updates || !['Linear', 'Jira'].includes(a.kind))
  )
    throw Error('Enable issue updates first.')
  if (a.pollMinutes && !linked(a)) throw Error('Only GitHub supports polling.')
  if (a.githubLabels) {
    if (a.kind !== 'GitHub') throw Error('Only GitHub automations support issue labels.')
    const names = a.githubLabels.map((name) => name.toLowerCase())
    if (new Set(names).size !== names.length) throw Error('Choose each label only once.')
  }
  if ((polling(a) || polling(current)) && !req.actor.owner)
    throw Error('Only the runner owner can manage GitHub polling.')
  if (polling(a)) delete a.secretRef
  if (
    !req.actor.owner &&
    a.secretRef &&
    !a.secretRef.startsWith('FOUNDRY_HOOK_' + f.workspace.toUpperCase().replaceAll('-', '_') + '_')
  )
    throw Error('Use a workspace-specific signing secret.')
  if (a.kind === 'Schedule') nonempty.parse(a.prompt)
  if (!linked(a) && !['Webhook', 'Schedule'].includes(a.kind)) {
    if (!a.scope || !a.secretRef || !process.env[a.secretRef])
      throw Error('Set the scope and the signing secret environment variable, then restart the server.')
  }
  const original = f.automations
  const state = linked(a) ? await services.prepare(f, a, current) : {}
  if (f.automations !== original || (current && !f.automations.includes(current)))
    throw Error('Settings changed. Try again.')
  const entry = {
    ...a,
    id: current?.id || randomUUID(),
    secret: current?.secret || randomBytes(32).toString('hex'),
    ...(polling(a) ? pollSettings(f, a, current, project) : { next: Date.now() + a.hours * 3600000 }),
    ...state,
    // Commands posted while this automation was off cannot authorize future work.
    listenFrom:
      a.conversation && a.enabled
        ? current?.enabled &&
          current.conversation &&
          current.teamCommands === a.teamCommands &&
          current.kind === a.kind &&
          current.scope === a.scope &&
          current.condition === a.condition &&
          JSON.stringify([current.linearLabels, current.linearReviewers]) ===
            JSON.stringify([a.linearLabels, a.linearReviewers])
          ? current.listenFrom
          : Date.now()
        : undefined,
  }
  // Replacing the entry also invalidates in-flight polls from the previous settings.
  if (current) f.automations = f.automations.map((item) => (item === current ? entry : item))
  else f.automations = [...f.automations, entry]
  save(f)
  res.json({ ...entry, secret: undefined, baseline: undefined })
})
app.post('/api/:fid/automations/:aid/check', async (req, res) => {
  if (!project || !req.actor.owner) return res.sendStatus(403)
  const a = requireItem(req.f.automations.find((a) => a.id === req.params.aid && linked(a)))
  requireEnabled(req.f)
  res.json(await (polling(a) ? githubPolls : services).poll(req.f, a))
})
app.post('/api/:fid/automations/:aid/token', (req, res) => {
  const a = requireItem(req.f.automations.find((a) => a.kind === 'Webhook' && a.id === req.params.aid))
  res.json({ secret: a.secret })
})
app.delete('/api/:fid/automations/:aid', (req, res) => {
  if (!req.actor.owner && req.f.automations.some((a) => a.id === req.params.aid && linked(a)))
    return res.sendStatus(403)
  req.f.automations = req.f.automations.filter((a) => a.id !== req.params.aid)
  save(req.f)
  res.json({ ok: true })
})
referenceRoutes(app, db)
app.post('/api/:fid/runs', (req, res) => {
  const f = req.f
  const requestId = z.string().uuid().optional().parse(req.body.requestId)
  if (req.body.tasks !== undefined) {
    const tasks = z.array(nonempty.max(10000)).min(1).max(12).parse(req.body.tasks)
    if (!requestId || req.body.benchmark) throw Error('Invalid task batch')
    const existing = f.runs.filter((r) => r.batch === requestId && r.author === req.actor.name)
    if (existing.length) return res.json({ ids: existing.reverse().map((r) => r.id) })
    if (f.runs.filter((r) => ['Queued', 'Blocked'].includes(r.status)).length + tasks.length > 50)
      throw Error('Queue full')
    const runs = tasks.map((prompt) => {
      const r = enqueue(f, { prompt, blockers: req.body.blockers, author: req.actor.name })
      if (req.uploads) r.references = req.uploads.map((u) => u.meta)
      r.batch = requestId
      r.author = req.actor.name
      return r
    })
    save(f, runs, req.uploads)
    return res.json({ ids: runs.map((r) => r.id) })
  }
  const previous =
    requestId && f.runs.find((r) => r.requestId === requestId && r.author === req.actor.name)
  if (previous) return res.json({ id: previous.id })
  const trial = req.body.benchmark ? benchmark.parse(req.body.benchmark) : null
  const original = trial && requireItem(f.runs.find((r) => r.id === trial.runId))
  if (
    original &&
    (original.status !== 'Completed' || original.benchmark || original.reviewOnly || !original.base)
  )
    throw Error('Select a completed original pipeline run.')
  if (original && (f.knowledge?.managed || original.knowledge?.managed))
    throw Error('Benchmark replay needs a single unrestricted repository.')
  if (original) trial.base = original.base
  const r = enqueue(
    f,
    original || { ...req.body, author: req.actor.name },
    trial ? 'Benchmark' : 'Manual',
    trial,
  )
  r.author = req.actor.name
  r.requestId = requestId
  if (req.uploads) r.references = req.uploads.map((u) => u.meta)
  else if (original?.references) r.references = original.references
  save(f, r, req.uploads)
  res.json({ id: r.id })
})
app.get('/api/:fid/activity', (req, res) => {
  const events = []
  for (const r of req.f.runs) {
    if (req.query.run && r.id !== req.query.run) continue
    const add = (e) =>
      events.push({
        id: r.id,
        number: r.number,
        title: r.title,
        team: r.config.team || '',
        version: r.version,
        base: r.base,
        ...e,
        stage: r.config.agents[e.step]?.stage,
      })
    add({ at: r.created, kind: 'task', text: 'Task submitted · ' + (r.author || r.source) })
    for (const a of r.activity || []) add(a)
    for (const a of r.actions || [])
      add({
        at: a.at,
        step: a.step,
        kind: 'action',
        text: [a.action, a.group, a.by].filter(Boolean).join(' · '),
      })
  }
  events.sort((a, b) => b.at - a.at)
  res.json(req.query.run ? events : events.slice(0, 500))
})
app.get('/api/:fid/runs/:rid', async (req, res) => {
  const r = req.r
  const available = r.pr && (await feedbackPlan(home, req.f, r).catch(() => null))
  res.json({
    ...r,
    reviewRouting: reviewFor(db, r, req.actor),
    browserSessions: req.actor.role === 'viewer' ? [] : roomsFor(r),
    browserReviews: req.actor.role === 'viewer' ? undefined : r.browserReviews,
    costPartial: partialCost(r),
    questions: pending(r),
    ...(available ? { hasProductionChecks: true } : {}),
  })
})
app.get('/api/:fid/runs/:rid/patch', async (req, res) => {
  const alias = req.query.repo
  if (alias !== undefined && typeof alias !== 'string') throw Error('Choose one repository.')
  res.type('text/plain').send(await patch(req.r, alias))
})
function validateEvidence(r, body) {
  if (previewBusy(r.id)) throw Error('Wait for the preview operation to finish before approval.')
  if (needsVideo(r)) throw Error('Record a passing video check on this revision first.')
  if (body.evidenceId !== undefined && body.evidenceId !== (r.evidence?.at(-1)?.id || null))
    throw Error('Evidence changed. Refresh the PR description before publishing.')
}
const publishing = new Set()
app.post('/api/:fid/runs/:rid', async (req, res) => {
  const denied = await runAction(req.f, req.r, req.actor, req.body)
  if (denied) return res.status(403).json(denied)
  res.json({ id: req.r.id })
})
// Ticket decisions and Inbox decisions take the same path through every gate.
async function runAction(f, r, actor, body, guard = () => {}) {
  if (hasReview(r)) throw Error('End the live walkthrough before changing this run.')
  if (
    r.shiftHold &&
    ['Queued', 'Running', 'Blocked'].includes(r.status) &&
    !['cancel', 'stop-asking'].includes(body.action)
  )
    throw Error('The shift has parked this run. Ask the owner to take over in Manager first.')
  const { action, feedback } = body
  if (!['cancel', 'stop-asking'].includes(action)) requireEnabled(f)
  if (r.reviewOwner && !['ask', 'stop-asking', 'sync-pr'].includes(action)) {
    const route = routing(db, f.workspace, r.reviewOwner, actor)
    if (!route.allowed)
      return { error: 'Only the assigned reviewer or runner owner can decide in the dashboard.' }
    if (
      ['approve', 'answer', 'retry', 'recheck', 'cancel'].includes(action) &&
      body.expected !== r.updated
    )
      throw Error('Review changed. Reopen this run.')
  }
  const origin = actor.source
    ? { source: actor.source, userId: actor.userId, commentId: actor.commentId, url: actor.url }
    : {}
  if (body.expected != null && body.expected !== r.updated)
    throw Error('Run changed. Reopen it before continuing.')
  if (r.proposal && r.intake && body.expected !== r.updated)
    throw Error('Review the current follow-up before deciding.')
  if (action === 'stop-asking') {
    if (!r.asking || body.expected !== r.updated || body.turn !== r.discussion.length)
      throw Error('This follow-up is no longer active.')
    if (active(r.id)) stop(r)
    else {
      finishDiscussion(r, { error: 'Follow-up cancelled.' })
      save(f, r)
    }
    return
  }
  if (r.paused && !['resume', 'cancel'].includes(action)) throw Error('Resume this run first.')
  if (r.asking) throw Error('Wait for the agent to reply or stop the follow-up first.')
  if (action === 'ask') {
    ask(r, body, actor.name)
    if (actor.managerShift) r.discussion.at(-1).managerShift = actor.managerShift
    else shifts.takeOver(f, r, 'A person took over the conversation.')
    Object.assign(r.discussion.at(-1), origin)
    save(f, r)
    return
  }
  if (publishing.has(r.id) || (active(r.id) && r.status === 'Completed'))
    throw Error('Ship is busy. Refresh in a moment.')
  if (
    ['publish', 'sync-pr', 'approve-pr', 'merge-pr', 'confirm-release', 'check-production'].includes(
      action,
    )
  ) {
    if (!actor.owner) return { error: 'GitHub actions require the runner owner.' }
    if (r.status !== 'Completed' || r.benchmark) throw Error('Complete the run first.')
    if (action === 'publish' && f.deliveryMode === 'patch')
      throw Error('Enable draft PRs in Settings first.')
    if (action !== 'publish' && body.expected !== r.updated)
      throw Error('Refresh this PR before continuing.')
    publishing.add(r.id)
    try {
      if (action === 'publish') {
        validateEvidence(r, body)
        if (action === 'publish' && body.patch) {
          const hash = await patchHash(r)
          guard()
          if (hash !== body.patch || r.updated !== body.expected) throw Error('Patch changed.')
        }
        const description = nonempty.max(50000).optional().parse(body.description)
        await publish(f, r, actor.name, () => save(f, r), description)
      } else if (action === 'check-production') {
        await changePr(f, r, 'sync-pr', body, actor.name)
        await measure(r, await feedbackPlan(home, f, r), actor.name)
      } else await changePr(f, r, action, body, actor.name)
      delete r.shipError
      if (action !== 'sync-pr')
        r.actions = [
          ...(r.actions || []),
          { action, by: actor.name, step: r.step, at: Date.now(), ...origin },
        ]
    } catch (e) {
      r.shipError = e.message
      event(r, action + ' · ' + e.message, actor.name)
      throw e
    } finally {
      r.updated = Math.max(Date.now(), r.updated + 1)
      publishing.delete(r.id)
      save(f, r)
    }
  } else {
    let actionStep = r.step
    let actionGroup = r.intake
      ? 'Intake'
      : group(r)
          .map((i) => r.config.agents[i].stage)
          .join(' + ')
    if (pending(r).length && ['approve', 'retry'].includes(action))
      throw Error('Answer the agent questions before continuing.')
    if (action === 'pause') {
      if (
        r.paused ||
        !['Running', 'Queued'].includes(r.status) ||
        (groups(r).at(-1).includes(r.step) && r.status === 'Running')
      )
        throw Error('Pause is available before the final stage starts.')
      r.paused = true
    } else if (action === 'resume' && r.paused) {
      delete r.paused
    } else if (action === 'recheck' && r.suiteGate) {
      if (
        r.status !== 'Waiting' ||
        r.intake ||
        r.questions?.length ||
        actor.managerShift ||
        body.target ||
        r.updated !== body.expected ||
        previewBusy(r.id)
      )
        throw Error('Only a current, paused suite can be rechecked.')
      // The editor has already committed its delta to the staged snapshot.
      r.checkpoint = 'joined'
      r.status = 'Queued'
      delete r.suiteGate
    } else if (action === 'recheck') {
      if (
        !['Waiting', 'Failed'].includes(r.status) ||
        !r.reviewGate ||
        !r.config.verification ||
        r.intake ||
        r.questions?.length ||
        r.updated !== body.expected ||
        previewBusy(r.id)
      )
        throw Error('Only a current, paused verification can be rechecked.')
      const note = nonempty
        .max(4000)
        .optional()
        .parse(feedback || undefined)
      if (body.target) correctTarget(r, body.target, actor)
      r.rework = [note, ...(r.review?.blockers || [])].filter(Boolean).join('\n').slice(0, 7000)
      const failedExtra = r.evidence?.some(
        (e) => e.id === r.supplement && e.tree === r.previewTree && e.error,
      )
      r.expand = !!r.config.verification.browser && (!body.target || !!note || !!failedExtra)
      if (actor.managerShift) r.managerRecheck = actor.managerShift
      r.status = 'Queued'
      r.error = null
      delete r.checkpoint
      delete r.review
      park(r)
    } else if (action === 'resume' && r.status === 'Queued' && r.recovery?.retryAt > Date.now()) {
      r.recovery.retryAt = Date.now()
    } else if (action === 'visual-check') {
      if (actor.role !== 'admin') return { error: 'Only admins can change a stage check.' }
      if (body.expected !== r.updated || !canSchedule(r))
        throw Error('Only incoming or blocked runs that have never started can change visual checks.')
      const step = z.number().int().nonnegative().parse(body.step)
      if (!groups(r).flat().includes(step)) throw Error('Choose an enabled stage.')
      const agent = r.config.agents[step]
      const check = visualCheck.strict().parse(body.check)
      agent.visual = check
      actionStep = step
      actionGroup = agent.stage
      ;(r.activity ??= []).push({
        kind: 'visual',
        agent: agent.name,
        by: actor.name,
        step,
        at: Date.now(),
        text:
          'Scheduled browser check for this run · ' +
          agent.stage +
          (check.video ? ' · Screenshot and video' : ' · Screenshot'),
      })
    } else if (['block', 'unblock', 'wait-merge'].includes(action)) {
      if (body.expected !== r.updated) throw Error('Refresh the run before editing blockers.')
      if (action === 'wait-merge') waitForMerge(f, r, body.run, actor.name, body.reason)
      else if (action === 'block') addBlockers(f, r, body.blockers, actor.name)
      else {
        if (!['Blocked', 'Running'].includes(r.status)) throw Error('Run is not blocked.')
        removeBlocker(r, body.run, actor.name)
      }
    } else if (action === 'answer') {
      answer(r, body, actor.name)
    } else if (action === 'outcome' && r.status === 'Completed' && !r.benchmark) {
      const result = z
        .enum(['Local verification', 'Improved after release', 'No improvement', 'Regression'])
        .parse(body.result)
      if (
        result !== 'Local verification' &&
        r.pr &&
        (!r.release || !r.pull?.matches || r.pull.merge !== r.release.commit)
      )
        throw Error('Confirm the production release before recording its impact.')
      const note = nonempty.max(2000).parse(feedback)
      r.updated = Math.max(r.updated + 1, Date.now())
      ;(r.activity ??= []).push({
        kind: 'outcome',
        release: result !== 'Local verification' ? r.release?.commit : undefined,
        step: r.step,
        at: r.updated,
        by: actor.name,
        result,
        note,
        text: result + ' · ' + note,
      })
      save(f, r)
      return
    } else if (action === 'cancel' && ['Queued', 'Running', 'Waiting', 'Blocked'].includes(r.status)) {
      delete r.paused
      if (active(r.id)) stop(r)
      else {
        r.status = 'Cancelled'
        delete r.questions
        stopBlockedClock(r)
        delete r.blockedFrom
        delete r.blockers
      }
    } else if (action === 'approve' && r.status === 'Waiting') {
      if (!r.intake) {
        const [failure] = suiteFailures(r)
        if (failure || r.suiteGate)
          throw Error(failure || 'Recheck the required suites before approval.')
      }
      if (!r.intake && (r.reviewGate || beforeShip(r)) && reviewProblem(r)) throw Error(reviewProblem(r))
      if (!r.intake && r.review?.proofIds?.length) {
        const expected = r.updated
        if (!(await checkArtifacts(evidenceFolder(r), r)))
          throw Error('Missing review media. Recheck this revision before approval.')
        guard()
        if (r.status !== 'Waiting' || r.updated !== expected || hasReview(r) || previewBusy(r.id))
          throw Error('Review changed. Reopen this run.')
      }
      if (beforeShip(r)) validateEvidence(r, body)
      if (r.intake && body.shipDraft) throw Error('Approve intake separately from publishing.')
      if (r.intake && f.runs.filter((item) => ['Queued', 'Blocked'].includes(item.status)).length >= 50)
        throw Error('Queue full')
      if (r.intake) {
        const suggested = issueDependencies(f, r)
        const links = z.array(z.unknown()).max(12).default([]).parse(body.blockers)
        const skipped = z.array(z.string()).default([]).parse(body.skipIssues)
        if ((links.length || suggested.length) && body.expected !== r.updated)
          throw Error('Refresh the incoming request before setting dependencies.')
        for (const { issue, run } of suggested) {
          if (
            !skipped.includes(issue) &&
            (!run || !links.some((b) => b?.run === run && b.until === 'merged'))
          )
            throw Error('Review the dependency on ' + issue + ' before approval.')
        }
        if (
          r.proposal?.dependsOn &&
          f.runs.find((item) => item.number === r.proposal.dependsOn)?.status !== 'Completed'
        )
          links.push({ run: r.proposal.dependsOn, reason: 'Dependency approved with the follow-up.' })
        if (links.length) {
          // Validate the complete set (including cycles) before exposing a schedulable run.
          const queued = { ...r, status: 'Queued', intake: false, activity: [...(r.activity || [])] }
          addBlockers(f, queued, links, actor.name)
          r.blockers = queued.blockers
          r.activity = queued.activity
        }
        for (const { issue } of suggested)
          if (skipped.includes(issue)) event(r, 'Dismissed issue dependency ' + issue, actor.name)
      }
      if (body.shipDraft === true) {
        if (
          !actor.owner ||
          !f.github ||
          f.deliveryMode === 'patch' ||
          !beforeShip(r) ||
          body.expected !== r.updated
        )
          throw Error('Only the owner can authorize Ship for this reviewed patch.')
        const stamp = r.updated
        const hash = await patchHash(r)
        guard()
        if (
          r.updated !== stamp ||
          r.status !== 'Waiting' ||
          r.asking ||
          (body.patch && body.patch !== hash)
        )
          throw Error('Run changed. Review the patch again.')
        validateEvidence(r, body)
        const description = nonempty.max(50000).optional().parse(body.description)
        r.shipDraft = { by: actor.name, hash, description }
        event(r, 'Authorized draft PR after Ship', actor.name, { hash })
      }
      r.history.push({
        user: true,
        author: actor.name,
        step: r.step,
        at: Date.now(),
        approvedGroup: actionGroup,
        reviewer: actor.member,
        text: 'Approved',
      })
      delete r.reviewGate
      if (r.intake) {
        r.intake = false
        r.status = 'Queued'
        park(r)
      } else {
        move(r)
        if (r.status === 'Completed')
          r.activity = [
            ...(r.activity || []),
            { at: Date.now(), step: r.step, kind: 'status', text: 'Completed' },
          ]
      }
    } else if (action === 'retry' && ['Failed', 'Cancelled', 'Waiting'].includes(r.status)) {
      if (r.intake) throw Error('Approve or cancel the incoming request.')
      const originTurn = feedbackOrigin(r, body)
      if (feedback) nonempty.max(8000).parse(feedback)
      delete r.suiteGate
      if (r.status === 'Waiting' || (r.reviewGate && feedback?.trim())) {
        revise(r)
        delete r.reviewGate
        delete r.review
        delete r.rework
        delete r.shipDraft
        r.corrections = 0
      }
      delete r.checkpoint
      delete r.recovery
      if (feedback?.trim())
        r.history.push({
          user: true,
          author: actor.name,
          step: r.step,
          at: Date.now(),
          ...originTurn,
          ...(actor.managerShift ? { managerShift: actor.managerShift } : {}),
          text: nonempty.max(8000).parse(feedback),
        })
      delete r.questions
      r.status = 'Queued'
      park(r)
      r.error = null
      r.scores = []
    } else throw Error('This action is no longer available.')
    r.updated = Math.max(r.updated + 1, Date.now())
    const automationSource = f.automations.find((a) => a.id === r.automationId)
    if (automationSource && actionGroup === 'Intake' && ['cancel', 'approve'].includes(action))
      record(f, automationSource, action === 'cancel' ? 'Intake cancelled' : 'Intake approved', r)
    if (!actor.managerShift && !actor.groupShift)
      shifts.takeOver(f, r, 'A person submitted ' + action + '.')
    r.actions = [
      ...(r.actions || []),
      { action, step: actionStep, group: actionGroup, by: actor.name, at: r.updated, ...origin },
    ]
    save(f, r)
  }
}
app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown API endpoint' }))
app.use('/api', (err, req, res, next) =>
  res.status(400).json({
    error:
      err instanceof z.ZodError
        ? err.issues.map((i) => i.path.join(' ') + ' ' + i.message).join('. ')
        : err.message.slice(-1200),
  }),
)
if (process.argv.includes('--dev')) {
  const { createServer } = await import('vite')
  const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'spa' })
  app.use(vite.middlewares)
} else {
  const dist = fileURLToPath(new URL('../dist/', import.meta.url))
  app.use(express.static(dist))
  // Keep the hidden ~/.npm/_npx prefix outside Express's dotfile check.
  app.get('/{*path}', (req, res) => res.sendFile('index.html', { root: dist }))
}
const control = process.env.TINYDEPT_SERVER_DIR
  ? await listenControl(app, deployment(projectRoot))
  : null
const announce = () =>
  console.log('Tiny Dept. running at ' + (process.env.FOUNDRY_ORIGIN || 'http://127.0.0.1:' + port))
export const server = local ? local.serve(app) : app.listen(port, '127.0.0.1', announce)
if (local) announce()
installBrowserSockets(server, authorizeBrowser)
let closing = false
function shutdown(reason) {
  if (closing) return
  closing = true
  control?.close()
  office.close()
  closePreviews()
  cancelSignIns()
  clearInterval(timer)
  shifts.stop()
  services.stop()
  githubPolls.stop()
  for (const factory of factories) for (const r of factory.runs) if (active(r.id)) stop(r, true)
  server.close(() => {
    if (reason === 'update') process.exit(75)
  })
  setTimeout(() => process.exit(1), 10000).unref()
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
