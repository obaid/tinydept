import { verificationTarget } from './mola.js'
import { livePreviews } from './live-preview.js'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { launchPreview } from './preview.js'
import { capture, attach } from './visual.js'
import { roomInfo, roomAction, roomsFor } from './browser-room.js'
import { previewSnapshot, evidenceFolder, active, startBrowserReview } from './runner.js'

export function previewRoutes(app, save, db) {
  const live = livePreviews()
  const sessions = new Map()
  const pending = new Set()
  const route = '/api/:fid/runs/:rid/preview'
  function status(r) {
    const s = sessions.get(r.id)
    if (s?.closed) sessions.delete(r.id)
    return s && !s.closed
      ? { url: s.url, expires: s.expires, tree: s.tree, timings: s.timings, framework: s.framework }
      : {}
  }
  function canWatch(actor) {
    return (
      !!process.env.TINYDEPT_SERVER_DIR && !actor.control && ['admin', 'operator'].includes(actor.role)
    )
  }
  app.get(route, (req, res) => {
    if (req.query.sessions) {
      if (!canWatch(req.actor)) return res.sendStatus(403)
      const { r } = req
      return res.json({
        sessions: roomsFor(r),
        latest: r.browserReviews?.at(-1)?.id,
        error: r.browserError,
      })
    }
    res.json(req.actor.role === 'viewer' ? {} : status(req.r))
  })
  app.get(route + '/:file', (req, res) => {
    const { file } = req.params
    const match = /^([a-f0-9-]{36})(?:-(\d{3,4}))?\.(png|webm)$/.exec(file)
    if (
      !match ||
      ![...(req.r.evidence || []), ...(canWatch(req.actor) ? req.r.browserReviews || [] : [])].some(
        (e) =>
          e.id === match[1] &&
          (match[2]
            ? match[3] === 'png' && e.widths?.some((w) => w.frame && String(w.width) === match[2])
            : match[3] === 'png' || e.plan.video),
      )
    )
      return res.sendStatus(404)
    res.sendFile(join(evidenceFolder(req.r), file), { dotfiles: 'allow' })
  })
  app.post(route, async (req, res) => {
    const { r, f } = req
    const { action, expected, check } = req.body
    if (
      ['open', 'frame', 'close'].includes(action) &&
      (req.actor.control || !['admin', 'operator'].includes(req.actor.role))
    )
      return res.sendStatus(403)
    if (req.body.room) {
      if (!canWatch(req.actor)) return res.sendStatus(403)
      if (action === 'watch-status') {
        const session = await roomInfo(r, req.actor, req.body.room, req.body.peer)
        return res.json({
          session,
          ...(!session
            ? {
                review: r.browserReviews?.find((x) => x.session === req.body.room),
                error: r.browserError?.session === req.body.room ? r.browserError.message : undefined,
              }
            : {}),
        })
      }
      return res.json(roomAction(r, req.actor, req.body))
    }
    if (action === 'frame' || action === 'close') {
      const { id } = req.body
      if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id)) return res.sendStatus(400)
      const name = 'td_preview_' + id
      const key = req.actor.local
        ? req.headers.cookie
            ?.split(/;\s*/)
            .find((part) => part.startsWith(name + '='))
            ?.slice(name.length + 1)
        : undefined
      const data = await live.handle(
        req.actor,
        r,
        req.body,
        (areas) => res.set('X-Preview-Fields', JSON.stringify(areas)),
        key,
      )
      if (action === 'close' && req.actor.local) res.clearCookie(name, { path: req.path })
      if (action === 'close') return res.json({})
      return data ? res.type('image/jpeg').send(data) : res.status(204).end()
    }
    if (pending.has(r.id)) throw Error('A preview operation is already in progress.')
    if (action === 'stop') {
      await sessions.get(r.id)?.close()
      sessions.delete(r.id)
      return res.json({})
    }
    if (!['start', 'capture', 'open', 'walkthrough'].includes(action))
      throw Error('Unknown preview action.')
    const valid = () => expected === r.updated && r.base && !['Queued', 'Running'].includes(r.status)
    if (!valid()) throw Error('Refresh and wait for a stable run snapshot.')
    if (action === 'walkthrough') {
      if (!canWatch(req.actor)) return res.sendStatus(403)
      if (
        active(r.id) ||
        r.asking ||
        r.shipping ||
        r.benchmark ||
        !['Waiting', 'Completed', 'Failed'].includes(r.status)
      )
        throw Error('Wait for the run to settle before a live walkthrough.')
      if (f.runs.filter((x) => active(x.id)).length >= f.config.maxConcurrentRuns)
        throw Error('All run slots are busy.')
      if (typeof req.body.goal !== 'string' || !req.body.goal.trim() || req.body.goal.length > 1200)
        throw Error('Describe the check in 1–1200 characters.')
      const { room, done } = startBrowserReview(r, () => save(f, r), db, req.body, req.actor)
      pending.add(r.id)
      done.finally(() => pending.delete(r.id))
      return res.json(room.status())
    }
    pending.add(r.id)
    try {
      const snapshot = await previewSnapshot(r)
      if (action === 'open') {
        if (req.body.tree !== undefined && req.body.tree !== snapshot.tree)
          throw Error(
            'This preview link points to an older revision. Open the current run to review it.',
          )
        // Local dashboard requests have no login session. Mint a separate
        // HTTP-only cookie per preview so simultaneous tabs cannot collide.
        const key = req.actor.local ? randomUUID() : undefined
        const session = await live.open(req.actor, r, snapshot, key)
        if (!valid() || res.destroyed) {
          await live.handle(req.actor, r, { action: 'close', id: session.id }, undefined, key)
          throw Error('Run changed. Open the preview again.')
        }
        if (key)
          res.cookie('td_preview_' + session.id, key, {
            httpOnly: true,
            sameSite: 'strict',
            path: req.path,
            expires: new Date(session.expires),
          })
        return res.json(session)
      }
      if (action === 'start') {
        const old = sessions.get(r.id)
        if (!old || old.closed || old.tree !== snapshot.tree) {
          await old?.close()
          const session = await launchPreview(snapshot)
          if (!valid()) {
            await session.close()
            throw Error('Run changed. Start the preview again.')
          }
          sessions.set(r.id, session)
        }
      } else {
        const folder = evidenceFolder(r)
        const { item } = await capture({
          ...snapshot,
          environment: verificationTarget(r, r.config.agents[r.step]),
          folder,
          check,
          by: req.actor.name,
          stage: 'Manual review',
        })
        await attach(r, folder, item)
        // Evidence must not invalidate drafts or count as an approval.
        save(f, r)
      }
      res.json(status(r))
    } finally {
      pending.delete(r.id)
    }
  })
  return (id) =>
    id
      ? pending.has(id)
      : pending.size > 0 || live.busy() || [...sessions.values()].some((session) => !session.closed)
}
