// A shift grants a short-lived subset of actions over a fixed list of runs.
// The runner owns state transitions and publication. The manager only proposes.
import { randomUUID, createHash } from 'node:crypto'
import { z } from 'zod'
import { cli, model, nonempty } from './schema.js'
import { assessShift, adviseShift, managerActions, suggestShift } from './manager.js'
import { pending, finishDiscussion } from './inbox.js'
import { hasReview } from './browser-room.js'

const planSchema = z
  .object({
    name: nonempty.max(50).default('Atlas'),
    goal: nonempty.max(2000),
    mode: z.enum(['observe', 'coordinate']).default('observe'),
    cli: z.union([cli, z.literal('rules')]).default('rules'),
    model: model.default(''),
    zone: nonempty.max(80).refine((zone) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: zone })
        return true
      } catch {
        return false
      }
    }, 'Choose a valid time zone.'),
    deadline: z.number().int(),
    slots: z.number().int().min(1).max(4).default(2),
    calls: z.number().int().min(0).max(20).default(6),
    readyLimit: z.number().int().min(1).max(20).default(5),
    allowAsk: z.boolean().default(false),
    allowEvidence: z.boolean().default(false),
    protectedPaths: z
      .array(
        nonempty
          .max(300)
          .refine(
            (p) => !p.startsWith('/') && !p.includes('..') && !/[?*\\]/.test(p),
            'Use relative path prefixes, one per line.',
          ),
      )
      .max(40)
      .default([]),
  })
  .strict()
const previewSchema = z
  .object({
    action: z.literal('plan'),
    plan: planSchema,
    runs: z.array(z.uuid()).max(20).default([]),
    tasks: z.array(nonempty.max(10000)).max(20).default([]),
  })
  .strict()
const current = (f) => f.shifts?.find((s) => s.status !== 'ended')
const selected = (f, s) =>
  s.runs.map((id) => f.runs.find((r) => r.id === id)).filter((r) => r && !s.released.includes(r.id))
const stamp = (r) => [
  r.id,
  r.shiftHold,
  r.updated,
  r.status,
  r.step,
  r.paused,
  r.asking,
  r.discussion?.length,
  r.previewTree,
  r.reviewOwner,
  r.blockers,
  r.recovery?.retryAt,
  r.shipDraft?.hash,
  r.shiftId,
  !!r.shipping,
  r.pull?.matches,
  r.pull?.state,
  r.evidence?.at(-1)?.id,
  r.evidence?.length,
  r.checks?.at(-1)?.at,
  !!r.pr,
]
const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const decisionKey = (r) => digest([r.id, r.updated, r.step, r.previewTree])
function note(s, kind, text, r, extra = {}) {
  s.journal.push({
    at: Date.now(),
    kind,
    text,
    run: r?.id,
    tree: r?.previewTree,
    step: r?.step,
    version: r?.updated,
    ...extra,
  })
}
function scope(f, runs) {
  return digest([
    f.sequence,
    f.version,
    f.config,
    f.reviewOwner,
    f.rules,
    f.knowledge?.version,
    f.learning?.version,
    f.factoryState,
    f.deliveryMode,
    f.projectAccess,
    runs.map(stamp),
  ])
}
function assertTime(plan) {
  const remaining = plan.deadline - Date.now()
  if (remaining <= 0 || remaining > 86400000)
    throw Error('Choose a future deadline within the next 24 hours.')
}
function protectReason(s, r, assessment) {
  const item = assessment.items.find((x) => x.id === r.id)
  if (!item) return 'Run missing from the assessed scope.'
  if (item.protected) return item.reason || 'Protected work needs a person.'
}
function hold(s, r, reason) {
  if (r.shiftHold === reason) return
  r.shiftHold = reason
  note(s, 'hold', reason, r)
}
function release(s, r, reason) {
  if (!s.released.includes(r.id)) s.released.push(r.id)
  delete r.shiftHold
  delete r.shiftId
  note(s, 'takeover', reason, r)
}
function cancelQuestion(s, r) {
  if (r.asking === 'queued' && r.discussion?.at(-1)?.managerShift === s.id)
    finishDiscussion(r, { error: 'Manager follow-up withdrawn before dispatch.' })
}
function eligibleCount(s) {
  return s.assessment.items.filter((i) => i.state === 'ready').length
}
function answerKey(q) {
  return q.trim().replace(/\s+/g, ' ').toLowerCase()
}
function checkMembership(f, s, id) {
  const r = selected(f, s).find((x) => x.id === id)
  if (!r || r.shiftId !== s.id) throw Error('This run is no longer managed by this shift.')
  return r
}

export function shiftController({ db, enqueue, runAction, active, advise = adviseShift }) {
  const { save } = db
  const previews = new Map(),
    jobs = new Map()
  const cancel = (s) => jobs.get(s.id)?.abort()
  function plan(f, input) {
    if (current(f)) throw Error('Finish or stop the current shift first.')
    const { plan, runs: ids, tasks } = previewSchema.parse(input)
    assertTime(plan)
    if (
      (!ids.length && !tasks.length) ||
      ids.length + tasks.length > 20 ||
      new Set(ids).size !== ids.length
    )
      throw Error('Choose 1 to 20 distinct runs or tasks.')
    const coordinating = plan.mode === 'coordinate'
    if (!coordinating && tasks.length) throw Error('Observation cannot create new work.')
    if (plan.cli !== 'rules' && !plan.calls) throw Error('Allow at least one call for an AI manager.')
    const runs = ids.map((id) => {
      const r = f.runs.find((r) => r.id === id)
      if (
        !r ||
        r.benchmark ||
        r.status === 'Cancelled' ||
        (coordinating &&
          (r.status === 'Completed' || r.shiftId || r.shipDraft || r.shipping || hasReview(r)))
      )
        throw Error(
          'Select available runs from the current factory. Release any previous shift hold first.',
        )
      return r
    })
    // Preview on a disposable queue. No persisted tasks or CLI calls until confirmed.
    const draft = { ...f, runs: [...f.runs] }
    const fresh = tasks.map((prompt) => enqueue(draft, { prompt }, 'Shift'))
    const all = [...runs, ...fresh]
    const id = randomUUID()
    const s = {
      id,
      plan,
      runs: all.map((r) => r.id),
      released: [],
      callsUsed: 0,
      journal: [],
      attempts: {},
      status: 'active',
    }
    s.assessment = assessShift(f, all, plan)
    if (plan.slots > f.config.maxConcurrentRuns)
      s.assessment.risks.push(
        'Factory capacity limits this shift to ' + f.config.maxConcurrentRuns + ' concurrent runs.',
      )
    if (plan.mode === 'coordinate' && all.filter((r) => active(r.id)).length > plan.slots)
      throw Error('More runs are already working than the selected shift limit.')
    for (const [key, p] of previews) if (p.expires <= Date.now()) previews.delete(key)
    if (previews.size >= 32) previews.delete(previews.keys().next().value)
    previews.set(id, { fid: f.id, s, ids, fresh, hash: scope(f, runs), expires: Date.now() + 600000 })
    return { id, plan, assessment: s.assessment }
  }
  function start(f, id, actor) {
    const p = previews.get(id)
    if (current(f) || !p || p.fid !== f.id || p.expires <= Date.now())
      throw Error('Preview the shift again before starting.')
    previews.delete(id)
    const { s, fresh } = p
    assertTime(s.plan)
    const runs = selected(f, s)
    if (p.ids.length !== runs.length || scope(f, runs) !== p.hash || runs.some(hasReview))
      throw Error('The queue or project changed. Preview the shift again.')
    s.started = Date.now()
    s.by = actor.name
    f.sequence += fresh.length
    for (const r of fresh) {
      r.created = r.updated = s.started
      f.runs.unshift(r)
    }
    const all = [...runs, ...fresh]
    note(
      s,
      'start',
      actor.name + ' confirmed ' + s.plan.mode + ' for ' + all.length + ' selected run(s).',
    )
    if (s.plan.mode === 'coordinate')
      for (const r of all) {
        r.shiftId = id
        const reason = protectReason(s, r, s.assessment)
        if (reason) hold(s, r, reason)
      }
    f.shifts = [s, ...(f.shifts || [])]
    save(f, all)
  }
  function end(f, s, reason, pause = false) {
    cancel(s)
    s.status = pause ? 'paused' : 'ended'
    if (!pause) {
      s.ended = Date.now()
      if (s.plan.mode === 'coordinate')
        s.settling = selected(f, s)
          .filter((r) => active(r.id))
          .map((r) => r.id)
    }
    s.reason = reason
    note(s, pause ? 'pause' : 'end', reason)
    const runs = selected(f, s)
    if (s.plan.mode === 'coordinate')
      for (const r of runs) {
        cancelQuestion(s, r)
        if (['Queued', 'Running', 'Blocked'].includes(r.status)) {
          if (!r.shiftHold || r.shiftHold === 'Shift paused')
            hold(s, r, pause ? 'Shift paused' : 'Shift ended. Take over to continue.')
        } else if (!pause) {
          delete r.shiftId
          delete r.shiftHold
        }
      }
    save(f, runs)
  }
  function resume(f, s) {
    if (s.status !== 'paused') throw Error('Shift is not paused.')
    assertTime(s.plan)
    const runs = selected(f, s)
    s.status = 'active'
    delete s.reason
    delete s.lastEvent
    for (const r of runs) if (r.shiftId === s.id && r.shiftHold === 'Shift paused') delete r.shiftHold
    note(s, 'resume', 'Owner resumed the shift with the original deadline and remaining budget.')
    save(f, runs)
  }
  function takeOver(f, r, why = 'Owner returned this run to the ordinary queue.') {
    if (!r.shiftId) return
    const s = f.shifts?.find((x) => x.id === r.shiftId)
    if (!s) return
    cancelQuestion(s, r)
    cancel(s)
    release(s, r, why)
  }
  // Called inside run(), including after automatic corrections, not just in the scheduler.
  function canDispatch(f, r) {
    if (!r.shiftId) return true
    const s = f.shifts?.find((x) => x.id === r.shiftId)
    if (!s || s.status !== 'active' || f.factoryState || s.plan.deadline <= Date.now() || r.shiftHold)
      return false
    const assessment = assessShift(f, selected(f, s), s.plan)
    const reason = protectReason(s, r, assessment)
    if (reason) {
      hold(s, r, reason)
      return false
    }
    if (assessment.items.filter((x) => x.state === 'ready').length >= s.plan.readyLimit) return false
    return true
  }
  function order(f, queue, limit) {
    const s = current(f)
    const allowed = queue.filter(
      (r) => !r.shiftId || (r.shiftId === s?.id && !jobs.has(s.id) && canDispatch(f, r)),
    )
    if (!s || s.plan.mode === 'observe') return allowed.slice(0, limit)
    const scoped = allowed.filter((r) => r.shiftId === s.id)
    const priority = s.advice?.priority || s.runs
    const rank = (r) => (priority.includes(r.id) ? priority.indexOf(r.id) : priority.length)
    let remaining = s.plan.slots - selected(f, s).filter((r) => active(r.id)).length
    scoped.sort((a, b) => rank(a) - rank(b))
    // Preserve every non-shift slot in FIFO order.
    return allowed
      .flatMap((r) => (r.shiftId ? (remaining-- > 0 ? [scoped.shift()] : []) : [r]))
      .slice(0, limit)
  }

  const eventKey = (runs) => digest(runs.map(stamp))
  const stableKey = (runs) =>
    digest(
      runs.map((r) => [
        r.id,
        r.status === 'Running' ? 'Queued' : r.status,
        r.status === 'Running' || r.status === 'Queued' ? 0 : r.updated,
        r.discussion?.length,
        !!r.asking,
        r.step,
        r.previewTree,
        r.shiftHold,
      ]),
    )
  function review(f, s, runs) {
    const a = assessShift(f, runs, s.plan)
    for (const r of runs) {
      const item = a.items.find((i) => i.id === r.id)
      const reason = protectReason(s, r, a)
      if (s.plan.mode === 'coordinate' && reason && !r.shiftHold) hold(s, r, reason)
      if (item && r.shiftHold)
        Object.assign(item, { state: 'risk', reason: r.shiftHold, protected: true })
    }
    return a
  }
  async function perform(f, s, snapshot, advice) {
    // A proposal cannot supply an actor, a command, an approval or tool arguments.
    // Bind actions to the exact waiting version observed before the model call.
    if (s.plan.mode !== 'coordinate') return
    for (const proposal of advice.proposals) {
      const { run: id, action, text } = proposal
      if (!['ask', 'recheck'].includes(action)) continue
      const r = selected(f, s).find((r) => r.id === id)
      if (
        !r ||
        active(r.id) ||
        hasReview(r) ||
        r.shiftId !== s.id ||
        s.status !== 'active' ||
        !canDispatch(f, r)
      )
        continue
      if (snapshot.get(id) !== digest(stamp(r))) continue
      const item = s.assessment.items.find((i) => i.id === r.id)
      if (!managerActions(r, item, s.plan).includes(action)) continue
      const key = action + ':' + (action === 'recheck' ? r.id + ':' + r.previewTree : decisionKey(r))
      if (s.attempts[key] || s.attempts[action + ':' + r.id]) continue
      s.attempts[key] = true
      s.attempts[action + ':' + r.id] = true
      note(s, 'reserve', 'Reserved ' + action + ' once on this revision.', r, { action })
      save(f, r)
      try {
        const body =
          action === 'ask'
            ? {
                action,
                question: text,
                step: r.step,
                expected: r.updated,
                turn: r.discussion?.length || 0,
              }
            : { action, expected: r.updated, feedback: text }
        const denied = await runAction(
          f,
          r,
          { name: s.plan.name + ' · Manager', managerShift: s.id },
          body,
        )
        if (denied) throw Error(denied.error)
        note(s, action, text, r)
      } catch {
        note(s, 'declined', 'The runner declined ' + action + '. Inspect the current decision.', r)
      }
      save(f, r)
    }
  }
  async function consult(f, s, runs, key, signal) {
    const snapshot = new Map(runs.map((r) => [r.id, digest(stamp(r))]))
    const state = s.assessment
    const rules = s.plan.cli === 'rules'
    if (!rules) {
      s.callsUsed++
      note(
        s,
        'call',
        'Requested ' + s.plan.cli + ' assessment ' + s.callsUsed + ' of ' + s.plan.calls + '.',
      )
    }
    save(f, runs)
    try {
      const result = rules
        ? suggestShift(runs, s.plan, state)
        : await advise(f, runs, s.plan, state, db.resources.get(f.workspace), signal)
      if (
        signal.aborted ||
        s.status !== 'active' ||
        f.factoryState ||
        Date.now() >= s.plan.deadline ||
        eventKey(selected(f, s)) !== key
      ) {
        note(s, 'stale', 'Discarded an assessment after the shift or a run changed.')
        return
      }
      s.advice = result
      note(s, 'advice', result.summary, undefined, { usage: result.usage })
      await perform(f, s, snapshot, result)
    } catch {
      note(
        s,
        'error',
        'Assessment unavailable. Review the evidence and check provider access. No automatic action was taken.',
      )
    } finally {
      save(f)
    }
  }
  // Only already dispatched stages may finish after a stop or deadline. Track
  // their actual result, including across a restart, without re-opening a grant.
  function settle(f, s) {
    for (const id of [...s.settling]) {
      if (active(id)) continue
      s.settling = s.settling.filter((x) => x !== id)
      const r = f.runs.find((r) => r.id === id)
      if (!r || r.shiftId !== s.id) {
        save(f)
        continue
      }
      if (!['Queued', 'Running', 'Blocked'].includes(r.status)) {
        delete r.shiftId
        delete r.shiftHold
      }
      note(s, 'settled', 'Stage finished after the shift ended · ' + r.status, r)
      const runs = selected(f, s)
      s.assessment = assessShift(f, runs, s.plan)
      save(f, r)
    }
  }
  function tick(f) {
    for (const ended of f.shifts || []) if (ended.settling?.length) settle(f, ended)
    const s = current(f)
    if (!s) return
    const runs = selected(f, s)
    const key = eventKey(runs)
    if (s.lastSeen !== key) {
      if (s.lastSeen) delete s.advice
      const previous = s.assessment
      s.assessment = review(f, s, runs)
      for (const item of s.assessment.items) {
        const old = previous.items.find((i) => i.id === item.id)
        if (old?.state !== item.state || old?.tree !== item.tree || old?.reason !== item.reason)
          note(
            s,
            'progress',
            item.state + ' · ' + item.reason,
            runs.find((r) => r.id === item.id),
          )
      }
      s.lastSeen = key
      save(f, runs)
    }
    if (s.plan.deadline <= Date.now()) return end(f, s, 'Deadline reached')
    if (s.status === 'paused') return
    if (f.factoryState) return end(f, s, 'Factory paused', true)
    if (!runs.length) return end(f, s, 'All runs taken over')
    if (s.plan.mode === 'coordinate' && eligibleCount(s) >= s.plan.readyLimit)
      return end(f, s, 'Review limit reached')
    if (jobs.has(s.id)) return
    const busy = runs.some(
      (r) =>
        active(r.id) ||
        r.asking ||
        (r.managerRecheck && r.status === 'Queued' && !r.shiftHold && !r.paused),
    )
    const trigger = stableKey(runs)
    if (!busy && s.lastEvent !== trigger) {
      s.lastEvent = trigger
      if (s.plan.cli === 'rules' || s.callsUsed < s.plan.calls) {
        const controller = new AbortController()
        jobs.set(s.id, controller)
        const timer = setTimeout(
          () => controller.abort(),
          Math.min(90000, Math.max(0, s.plan.deadline - Date.now())),
        )
        consult(f, s, runs, key, controller.signal).finally(() => {
          clearTimeout(timer)
          jobs.delete(s.id)
        })
        return
      }
      // Pending work continues under deterministic limits, never substitute a different model.
      delete s.advice
      note(s, 'budget', 'Manager call budget reached. No further model recommendations.')
      save(f)
    }
    if (
      !busy &&
      !runs.some((r) => !r.shiftHold && !r.paused && ['Queued', 'Running', 'Blocked'].includes(r.status))
    ) {
      end(f, s, 'No further work without a decision')
    }
  }
  async function answerGroup(f, s, body, actor) {
    const ids = z
      .array(z.object({ id: z.uuid(), updated: z.number().int() }))
      .min(1)
      .max(20)
      .parse(body.runs)
    const question = answerKey(nonempty.max(500).parse(body.question))
    const response = nonempty.max(2000).parse(body.answer)
    const shared = s.assessment.shared.find((x) => answerKey(x.question) === question)
    if (
      !shared ||
      s.status === 'paused' ||
      s.plan.mode !== 'coordinate' ||
      new Set(ids.map((i) => i.id)).size !== ids.length
    )
      throw Error('Review the shared question again.')
    // An owner explicitly chooses each destination. Refuse stale threads before any writes.
    const chosen = ids.map(({ id, updated }) => {
      const r = f.runs.find((r) => r.id === id)
      const questions = r && pending(r)
      if (
        !r ||
        !shared.runs.includes(id) ||
        s.released.includes(id) ||
        r.updated !== updated ||
        r.asking ||
        hasReview(r) ||
        r.paused ||
        r.reviewOwner ||
        r.shiftHold ||
        active(id) ||
        questions.length !== 1 ||
        answerKey(questions[0].question) !== question ||
        (r.shiftId && r.shiftId !== s.id) ||
        !s.assessment.items.some((i) => i.id === id && i.version === updated && !i.protected)
      )
        throw Error('A decision changed or is assigned. Review each current question in the Inbox.')
      return r
    })
    cancel(s)
    for (const r of chosen) {
      const denied = await runAction(
        f,
        r,
        { ...actor, groupShift: s.id },
        { action: 'answer', answers: [response], expected: r.updated },
      )
      if (denied) throw Error(denied.error)
      note(s, 'answer', actor.name + ' applied an answer to the selected question.', r)
    }
    save(f, chosen)
  }
  async function handle(f, actor, body) {
    if (!actor.owner || actor.control || actor.source)
      throw Error('Only the runner owner can manage shifts.')
    if (f.factoryState && !['stop', 'takeover'].includes(body.action))
      throw Error('Resume the factory before managing a shift.')
    if (body.action === 'plan') return plan(f, body)
    if (body.action === 'start') start(f, body.id, actor)
    else {
      const s = f.shifts?.find((s) => s.id === body.id)
      if (!s) throw Error('Shift unavailable.')
      if (body.action === 'takeover') {
        const r = checkMembership(f, s, body.run)
        takeOver(f, r)
        save(f, r)
      } else if (body.action === 'answer') await answerGroup(f, s, body, actor)
      else if (s.status === 'ended') throw Error('This shift has ended.')
      else if (body.action === 'stop') end(f, s, 'Stopped by owner')
      else if (body.action === 'pause' && s.status === 'active') end(f, s, 'Shift paused', true)
      else if (body.action === 'resume') resume(f, s)
      else throw Error('This action is unavailable.')
    }
    return { ok: true }
  }
  function routes(app) {
    app.post('/api/:fid/shifts', async (req, res) => {
      if (!req.actor.owner || req.actor.control) return res.sendStatus(403)
      res.json(await handle(req.f, req.actor, req.body))
    })
  }
  return {
    routes,
    tick,
    order,
    handle,
    takeOver,
    canDispatch,
    busy: () => jobs.size > 0,
    stop: () => {
      for (const job of jobs.values()) job.abort()
    },
  }
}
