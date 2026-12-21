import { livePreviews } from './live-preview.js'
import { join } from 'node:path'
import { launchPreview } from './preview.js'
import { capture, attach } from './visual.js'
import { previewSnapshot, evidenceFolder } from './runner.js'

export function previewRoutes(app, save) {
  const live = livePreviews()
  const sessions = new Map()
  const pending = new Set()
  const route = '/api/:fid/runs/:rid/preview'
  function status(r) {
    const s = sessions.get(r.id)
    if (s?.closed) sessions.delete(r.id)
    return s && !s.closed ? { url: s.url, expires: s.expires, tree: s.tree, timings: s.timings } : {}
  }
  app.get(route, (req, res) => res.json(req.actor.role === 'viewer' ? {} : status(req.r)))
  app.get(route + '/:file', (req, res) => {
    const { file } = req.params
    const match = /^([a-f0-9-]{36})\.(png|webm)$/.exec(file)
    if (
      !match ||
      !req.r.evidence?.some((e) => e.id === match[1] && (match[2] === 'png' || e.plan.video))
    )
      return res.sendStatus(404)
    res.sendFile(join(evidenceFolder(req.r), file), { dotfiles: 'allow' })
  })
  app.post(route, async (req, res) => {
    const { r, f } = req
    const { action, expected, check } = req.body
    if (action === 'frame' || action === 'close') {
      const data = await live.handle(req.actor, r, req.body)
      if (action === 'close') return res.json({})
      return data ? res.type('image/jpeg').send(data) : res.status(204).end()
    }
    if (pending.has(r.id)) throw Error('A preview operation is already in progress.')
    if (action === 'stop') {
      await sessions.get(r.id)?.close()
      sessions.delete(r.id)
      return res.json({})
    }
    if (!['start', 'capture', 'open'].includes(action)) throw Error('Unknown preview action.')
    const valid = () => expected === r.updated && r.base && !['Queued', 'Running'].includes(r.status)
    if (!valid()) throw Error('Refresh and wait for a stable run snapshot.')
    pending.add(r.id)
    try {
      const snapshot = await previewSnapshot(r)
      if (action === 'open') {
        const session = await live.open(req.actor, r, snapshot)
        if (!valid() || res.destroyed) {
          await live.handle(req.actor, r, { action: 'close', id: session.id })
          throw Error('Run changed. Open the preview again.')
        }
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
