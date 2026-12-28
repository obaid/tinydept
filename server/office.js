import { group } from '../src/groups.js'
import { pending } from './inbox.js'

// A run owns a frozen blueprint. A renamed desk must never inherit an old
// operator's activity, even when the stage still has the same name.
const identity = (a) => JSON.stringify([a.stage, a.name])
const desk = (a, archived = false) => ({
  key: identity(a),
  name: a.name,
  stage: a.stage,
  enabled: a.enabled,
  archived,
  jobs: [],
  recent: null,
})

function recentEvents(run, step, agent, discussion) {
  const events = []
  for (let i = (run.activity?.length || 0) - 1; i >= 0 && events.length < 6; i--) {
    const e = run.activity[i]
    if (!e?.text || e.step !== step || (e.agent && e.agent !== agent.name)) continue
    if (discussion && e.at < discussion.at) break
    if (
      ![
        'stage',
        'tool',
        'mcp',
        'test',
        'visual',
        'skill',
        'docker',
        'plan',
        'recovery',
        'question',
        'discussion',
        'login',
        'auth',
      ].includes(e.kind)
    )
      continue
    // Keep repository contents, prompts and full tool output out of the feed.
    const text =
      e.kind === 'mcp' && e.text.startsWith('Git MCP · ')
        ? e.text.split(' · ').slice(0, 2).join(' · ')
        : e.text
    events.push({
      at: e.at,
      kind: e.kind,
      by: e.by,
      text: text.length > 220 ? text.slice(0, 219) + '…' : text,
    })
    if (e.kind === 'stage' && e.text === agent.stage + ' started') break
  }
  return events
}

export function officeSnapshot(f) {
  const desks = new Map(f.config.agents.map((a) => [identity(a), desk(a)]))
  for (const run of f.runs) {
    if (run.intake) continue
    const open = ['Running', 'Waiting', 'Queued', 'Blocked'].includes(run.status)
    const steps = open ? group(run) : []
    const questions = pending(run)
    const follow = run.asking ? run.discussion?.at(-1) : null
    const summary = { id: run.id, number: run.number, title: run.title }
    for (const step of steps) {
      const agent = run.config.agents[step]
      const key = identity(agent)
      const discussion = follow?.step === step ? follow : null
      let state = run.status
      if (discussion) state = run.asking === 'running' ? 'Replying' : 'Queued'
      else if (state === 'Running') {
        if (Array.isArray(run.activeSteps)) {
          if (!run.activeSteps.includes(step)) continue // a faster parallel peer has finished
          state = 'Working'
        } else {
          if (step !== run.step) continue
          state = 'Preparing'
        }
      } else if (state === 'Waiting') {
        if (questions.length && !questions.some((q) => q.step === step)) continue
        state = questions.length ? 'Question' : 'Approval'
      } else if (state === 'Queued' && run.recovery?.retryAt > Date.now()) state = 'Retry scheduled'
      const events =
        state === 'Preparing' || state === 'Queued' ? [] : recentEvents(run, step, agent, discussion)
      const detail =
        state === 'Blocked'
          ? (run.blockers || []).map((b) => '#' + b.run).join(', ')
          : state === 'Preparing'
            ? run.progress
            : undefined
      if (!desks.has(key)) desks.set(key, desk(agent, true))
      desks.get(key).jobs.push({
        ...summary,
        step,
        state,
        cli: agent.cli || 'codex',
        model: agent.model || undefined,
        events,
        detail,
      })
    }
    // A single recent handoff per configured desk keeps idle agents useful
    // without sending entire transcripts to the overview.
    for (const report of run.history || []) {
      if (report.user || report.duration == null || report.paused) continue
      const a = run.config.agents[report.step]
      if (!a) continue
      const row = desks.get(identity(a))
      if (row && (!row.recent || row.recent.at < report.at))
        row.recent = { ...summary, step: report.step, at: report.at, duration: report.duration }
    }
  }
  return { revision: f.revision, desks: [...desks.values()] }
}

// Hold only an invalidation request. Once the database commits, the browser
// makes a new authorized GET for the data. No session survives revocation.
export function officeFeed() {
  const waiting = new Map()
  function changed(f) {
    for (const notify of waiting.get(f.id) || []) notify()
  }
  function read(req, res) {
    const f = req.f
    if (!f.revision || req.query.after !== f.revision) return res.json(officeSnapshot(f))
    if (!waiting.has(f.id)) waiting.set(f.id, new Set())
    const clients = waiting.get(f.id)
    const notify = () => {
      cleanup()
      res.status(204).end()
    }
    const timeout = setTimeout(notify, 15000)
    function cleanup() {
      clearTimeout(timeout)
      res.off('close', cleanup)
      clients.delete(notify)
      if (!clients.size && waiting.get(f.id) === clients) waiting.delete(f.id)
    }
    res.once('close', cleanup)
    clients.add(notify)
  }
  function close() {
    for (const clients of waiting.values()) for (const notify of clients) notify()
  }
  return { changed, read, close }
}

// Read the selected assignment separately. The shared office feed never
// carries report text, screenshots, raw tool results or session identifiers.
export function deskArtifact(r, step, sessions = []) {
  const agent = r.config.agents[step]
  if (!agent) return null
  const room = sessions.find((s) => s.step === step && (!s.expires || s.expires > Date.now()))
  const options = []
  function add(label, text, at, tree) {
    if (text && at) options.push({ label, text: text.slice(0, 480), at, tree })
  }
  add('Assignment', r.githubIssue || r.originTicket?.url || r.title, r.created)
  const h = r.history?.findLast((h) => !h.user && h.step === step)
  if (h) add('Stage report', h.text, h.at)
  const question = pending(r).find((q) => q.step === step)
  if (question) add('Question', question.question, r.updated)
  const record = recentEvents(r, step, agent).find((e) =>
    ['tool', 'mcp', 'plan', 'test', 'visual', 'skill'].includes(e.kind),
  )
  if (record)
    add(record.kind === 'tool' ? 'Tool activity' : record.kind.toUpperCase(), record.text, record.at)
  const evidence = r.evidence?.findLast(
    (e) => e.stage === agent.stage && e.by === agent.name && e.tree && e.tree === r.previewTree,
  )
  if (evidence)
    add(
      'Browser check',
      evidence.error || (evidence.plan.steps ? 'Passed' : 'Captured') + ' · ' + evidence.plan.path,
      evidence.at,
      evidence.tree,
    )
  if (agent.stage === 'Ship' && r.pr)
    add('Pull request', r.pr + ' · ' + (r.pull?.state || 'Published'), r.updated, r.pull?.head)
  if (room) add('Live browser', room.label || room.phase, Date.now())
  const latest = options.sort((a, b) => b.at - a.at)[0]
  return { ...latest, room: room?.id }
}
