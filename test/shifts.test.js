import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setImmediate } from 'node:timers/promises'
import { shiftController } from '../server/shifts.js'

const owner = { name: 'Operator', owner: true }
function scenario(advise) {
  const actions = [],
    working = new Set()
  const f = {
    id: randomUUID(),
    config: {
      agents: [{ stage: 'Triage', name: 'Scout', enabled: true, gate: true }],
      maxConcurrentRuns: 2,
    },
    runs: [],
    sequence: 0,
  }
  const enqueue = (target, { prompt = 'Improve navigation' } = {}) => {
    const r = {
      id: randomUUID(),
      number: ++target.sequence,
      title: prompt,
      prompt,
      history: [],
      config: f.config,
      updated: 1,
      status: 'Queued',
      step: 0,
      base: 'test',
    }
    target.runs.unshift(r)
    return r
  }
  const queue = () => enqueue(f)
  const waiting = () =>
    Object.assign(queue(), { status: 'Waiting', questions: [{ question: 'What color?', step: 0 }] })
  let durable
  const setup = () =>
    shiftController({
      enqueue,
      advise,
      active: (id) => working.has(id),
      db: {
        resources: new Map(),
        save(f) {
          durable = structuredClone(f)
        },
      },
      runAction: async (f, r, actor, body) => {
        actions.push({ r, actor, body })
      },
    })
  const engine = setup()
  const send = (body) => engine.handle(f, owner, body)
  const plan = (runs, opts = {}, tasks = []) =>
    send({
      action: 'plan',
      runs: runs.map((r) => r.id),
      plan: {
        goal: 'Prepare local changes',
        mode: 'coordinate',
        zone: 'UTC',
        deadline: Date.now() + 3600000,
        ...opts,
      },
      tasks,
    })
  const start = async (...args) => {
    const { id } = await plan(...args)
    await send({ action: 'start', id })
    return f.shifts[0]
  }
  const tick = async () => {
    engine.tick(f)
    await setImmediate()
  }
  return {
    f,
    working,
    queue,
    waiting,
    engine,
    send,
    plan,
    start,
    tick,
    actions,
    reload: () => ({ engine: setup(), f: durable }),
  }
}
test('reviewing creates no tasks. Only the owner of this factory can confirm a fresh, single-use plan', async () => {
  const { queue, f, engine, plan, start, send } = scenario()
  const r = queue()
  await assert.rejects(engine.handle(f, { owner: false }, { action: 'plan' }), /owner/)
  await assert.rejects(plan([{ id: randomUUID() }]), /current factory/)
  await assert.rejects(plan([], { mode: 'observe' }, ['A task']), /Observation/)
  await assert.rejects(plan([r], { deadline: 1 }), /future/)
  const p = await plan([r], {}, ['Update the title'])
  assert.equal(f.runs.length, 1)
  assert.equal(f.sequence, 1)
  await assert.rejects(
    engine.handle({ ...f, id: 'different' }, owner, { id: p.id, action: 'start' }),
    /Preview/,
  )
  r.updated++
  await assert.rejects(send({ id: p.id, action: 'start' }), /changed/)
  const s = await start([r], {}, ['Update the title'])
  assert.equal(f.sequence, 2)
  assert.equal(f.runs[0].id, s.runs[1])
  await assert.rejects(send({ id: s.id, action: 'start' }), /Preview/)
})
test('a shift keeps its roster, respects capacity and FIFO outside it, and holds newly sensitive patches', async () => {
  const { queue, start, f, engine, working, send } = scenario()
  const a = queue(),
    b = queue(),
    c = queue()
  const s = await start([c, a], { slots: 1, protectedPaths: ['private/'] }, ['Update billing'])
  const d = queue()
  assert.ok(f.runs[1].shiftHold)
  assert.deepEqual(engine.order(f, [a, b, c, f.runs[1], d], 4), [c, b, d])
  working.add(c.id)
  assert.deepEqual(engine.order(f, [a, b, d], 4), [b, d])
  Object.assign(c, { changedPaths: ['private/test'], hasPatch: true })
  assert.equal(engine.canDispatch(f, c), false)
  await send({ action: 'takeover', id: s.id, run: c.id })
  assert.ok(engine.canDispatch(f, c))
  assert.equal(d.shiftId, undefined)
})
test('pause, process restart, resume and hard deadline prevent dispatch and record overrun', async () => {
  const { queue, start, reload, send, working } = scenario()
  const a = queue(),
    b = queue()
  const { id } = await start([a, b])
  await send({ id, action: 'pause' })
  const { engine, f } = reload()
  const [r, t] = f.runs
  assert.deepEqual(engine.order(f, [r, t], 2), [])
  await engine.handle(f, owner, { action: 'resume', id })
  assert.ok(engine.canDispatch(f, r))
  working.add(r.id)
  r.status = 'Running'
  f.shifts[0].plan.deadline = Date.now() - 1
  assert.equal(engine.canDispatch(f, r), false)
  engine.tick(f)
  assert.equal(f.shifts[0].status, 'ended')
  r.status = 'Waiting'
  working.delete(r.id)
  engine.tick(f)
  assert.ok(f.shifts[0].journal.some((x) => x.kind === 'settled'))
  assert.equal(r.shiftId, undefined)
  assert.deepEqual(engine.order(f, [t], 1), [])
  await engine.handle(f, owner, { id, action: 'takeover', run: t.id })
  assert.deepEqual(engine.order(f, [t], 1), [t])
})
test('observe keeps the queue and questions untouched, including risky work', async () => {
  const { queue, waiting, f, start, engine, tick, actions } = scenario()
  const a = queue(),
    b = waiting()
  a.title = 'Migrate payments'
  const s = await start([a, b], { mode: 'observe', allowAsk: true })
  await tick()
  assert.ok(s.assessment.items[0].protected)
  assert.deepEqual(engine.order(f, [a], 1), [a])
  assert.equal(b.shiftId, undefined)
  assert.equal(actions.length, 0)
})
test('allowAsk reserves once per run, never approves and cannot repeat across restart', async () => {
  const { waiting, queue, start, tick, actions, reload } = scenario()
  const a = waiting()
  const s = await start([a, queue()], { allowAsk: true })
  await tick()
  assert.equal(actions.length, 1)
  assert.equal(actions[0].body.action, 'ask')
  assert.equal(actions[0].actor.managerShift, s.id)
  assert.equal(actions[0].actor.owner, undefined)
  const { engine, f } = reload()
  f.runs[1].updated++
  engine.tick(f)
  await setImmediate()
  assert.equal(actions.length, 1)
  assert.equal(a.status, 'Waiting')
})
test('a stale model cannot act after a takeover. Reservations consume the budget even on discarded responses', async () => {
  const deferred = Promise.withResolvers()
  const { waiting, queue, start, send, tick, actions } = scenario(() => deferred.promise)
  const a = waiting(),
    b = queue()
  const s = await start([a, b], { cli: 'codex', calls: 1, allowAsk: true })
  await tick()
  await send({ id: s.id, action: 'takeover', run: a.id })
  deferred.resolve({ summary: 'late', proposals: [{ run: a.id, action: 'ask', text: 'Evidence?' }] })
  await setImmediate()
  await tick()
  assert.equal(s.advice, undefined)
  assert.equal(actions.length, 0)
  assert.equal(s.callsUsed, 1)
  assert.ok(s.journal.some((x) => x.kind === 'stale'))
  assert.ok(s.journal.some((x) => x.kind === 'budget'))
})
test('shared decisions require current, explicitly selected, unassigned matching questions', async () => {
  const { waiting, start, send, actions } = scenario()
  const a = waiting(),
    b = waiting(),
    c = waiting()
  const s = await start([a, b, c])
  const request = {
    id: s.id,
    action: 'answer',
    question: 'What color?',
    answer: 'Blue',
    runs: [a, b].map(({ id, updated }) => ({ id, updated })),
  }
  b.updated++
  await assert.rejects(send(request), /changed/)
  assert.equal(actions.length, 0)
  request.runs[1].updated++
  await assert.rejects(send(request), /changed/)
  request.runs.pop()
  await send(request)
  assert.deepEqual(
    actions.map((x) => x.r.id),
    [a.id],
  )
  assert.ok(actions.every((x) => x.body.action === 'answer' && x.actor.groupShift === s.id))
})

test('pending model holds only selected slots, then respects the validated priority', async () => {
  const deferred = Promise.withResolvers()
  const { queue, engine, f, start, tick } = scenario(() => deferred.promise)
  const a = queue(),
    b = queue(),
    c = queue()
  await start([a, c], { cli: 'codex', slots: 1 })
  await tick()
  assert.deepEqual(engine.order(f, [a, b, c], 3), [b])
  deferred.resolve({ summary: 'Start with the dependency', priority: [c.id, a.id], proposals: [] })
  await setImmediate()
  assert.deepEqual(engine.order(f, [a, b, c], 3), [c, b])
})
test('ready target ends coordinated work without dispatching the rest or accepting a review', async () => {
  const { queue, f, start, engine, tick, actions } = scenario()
  const a = queue(),
    b = queue()
  const s = await start([a, b], { readyLimit: 1 })
  Object.assign(a, { status: 'Completed', history: [{ text: 'Reviewed', step: 0 }] })
  assert.equal(engine.canDispatch(f, b), false)
  await tick()
  assert.equal(s.reason, 'Review limit reached')
  assert.ok(b.shiftHold)
  assert.equal(actions.length, 0)
})
