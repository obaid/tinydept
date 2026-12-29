import { z } from 'zod'
import { groups } from '../src/groups.js'
import { nativeServer } from './deployment.js'
import { today } from '../src/attention.js'
import { event } from './github.js'
import { hasReview } from './browser-room.js'

const eligible = (member, workspace) =>
  member?.type === 'member' &&
  member.workspace === workspace &&
  ['operator', 'admin'].includes(member.role)
function resolve(db, f, id) {
  if (id === 'team') return undefined
  if (id === 'owner') return { id, name: 'Runner owner' }
  const m = db.resources.get(id)
  if (!eligible(m, f.workspace)) throw Error('Select an active reviewer in this workspace.')
  return { id: m.id, name: m.name }
}

// Persist only a member reference and its historical label. Never grant
// permissions based on a display name, a ticket author or a cached role.
export function routing(db, workspace, assignment, actor) {
  if (!assignment) return
  const member = db.resources.get(assignment.id)
  const valid = eligible(member, workspace)
  const mine = actor.owner
    ? !valid
    : valid && actor.member === assignment.id && ['operator', 'admin'].includes(actor.role)
  const allowed = !actor.source && !actor.control && !!(actor.owner || mine)
  return {
    name: valid ? member.name : 'Runner owner',
    fallback: !valid && assignment.id !== 'owner',
    allowed,
    mine: !!mine,
  }
}

export function reviewFor(db, r, actor) {
  const ownerRequired = r.status === 'Completed' && (r.pr || r.shipError)
  return routing(db, r.workspace, ownerRequired ? { id: 'owner' } : r.reviewOwner, actor)
}
export function portfolio(db, list, actor) {
  return list.map((f) => {
    const overview = today(f.runs.map((r) => ({ ...r, reviewRouting: reviewFor(db, r, actor) })))
    return {
      id: f.id,
      name: f.name,
      workspace: f.workspace,
      version: f.version || 0,
      state: f.factoryState || 'active',
      definitionError: f.definitionError,
      stages: f.config
        ? groups({ config: f.config }).map((indices) =>
            indices.map((i) => f.config.agents[i].stage).join(' + '),
          )
        : [],
      reviewer: routing(db, f.workspace, f.reviewOwner, actor)?.name,
      working: overview.working.length,
      decisions: overview.decisions.length,
      waiting: overview.automatic.length,
      team: overview.delegated.length,
      queued: f.runs.filter((r) => r.status === 'Queued').length,
    }
  })
}

export function ownershipRoutes(app, db, scoped) {
  app.get('/api/portfolio', (req, res) => {
    res.set('Cache-Control', 'no-store').json(portfolio(db, scoped(req).list, req.actor))
  })
  app.get('/api/:fid/reviewers', (req, res) => {
    if (!req.actor.owner || nativeServer() || req.actor.local) return res.sendStatus(403)
    res.json(
      db
        .all('member')
        .filter((m) => eligible(m, req.f.workspace))
        .map(({ id, name, role }) => ({ id, name, role })),
    )
  })
  app.post('/api/:fid/reviewer', (req, res) => {
    if (!req.actor.owner || nativeServer() || req.actor.local) return res.sendStatus(403)
    const { f, actor } = req
    const { reviewer, run, expected } = z
      .object({ reviewer: z.string(), run: z.string().uuid().optional(), expected: z.number().int() })
      .strict()
      .parse(req.body)
    const next = resolve(db, f, reviewer)
    if (run) {
      const r = f.runs.find((r) => r.id === run)
      if (!r || r.status !== 'Waiting' || r.asking || hasReview(r) || r.updated !== expected)
        throw Error('Review changed. Reopen this run.')
      const previous = r.reviewOwner
      r.reviewOwner = next
      r.updated = Math.max(Date.now(), r.updated + 1)
      event(
        r,
        'Review reassigned · ' +
          (previous?.name || 'Team') +
          ' → ' +
          (next?.name || 'Team') +
          ' · ' +
          actor.name,
        actor.name,
        { kind: 'action', from: previous?.id, to: next?.id },
      )
      db.save(f, r)
    } else {
      if ((f.reviewVersion || 0) !== expected) throw Error('Review owner changed. Reload this factory.')
      f.reviewOwner = next
      f.reviewVersion = expected + 1
      db.save(f)
    }
    res.json({ ok: true })
  })
}
