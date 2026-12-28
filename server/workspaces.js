import { createHash, randomUUID } from 'node:crypto'
import { accessEvent, issueKey } from './auth.js'
import { nativeServer } from './deployment.js'
import { connection, nonempty } from './schema.js'
import { connectMcp, serverFor } from './connections.js'
import { z } from 'zod'

export const visible = (actor, id) => actor.owner || actor.workspaces?.includes(id)
export const workspaceList = (db, actor) => db.all('workspace').filter((w) => visible(actor, w.id))
export function workspaceRoutes(app, db, home) {
  function enforceIsolation() {
    for (const w of db.all('workspace')) {
      if (
        !w.isolated &&
        (w.id !== 'default' ||
          (process.env.FOUNDRY_ACCOUNTS && !nativeServer()) ||
          db.resources.has('owner'))
      )
        db.store({ ...w, isolated: true, separate: true })
    }
  }
  enforceIsolation()
  const deny = (res) => res.status(403).json({ error: 'This action requires the runner owner.' })
  app.post('/api/secure', (req, res) => {
    if (!req.actor.local || db.resources.has('owner')) return deny(res)
    const token = z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .parse(req.body.token)
    if (db.factories.some((f) => f.runs.some((r) => r.status === 'Running')))
      throw Error('Finish running jobs before switching to isolated workers.')
    db.store({
      type: 'owner',
      id: 'owner',
      role: 'admin',
      name: 'Runner owner',
      digest: createHash('sha256').update(token).digest('hex'),
    })
    enforceIsolation()
    res.json({ ok: true })
  })
  app.post('/api/workspaces', (req, res) => {
    if (!req.actor.owner) return deny(res)
    const name = nonempty.max(48).parse(req.body.name)
    if (db.all('workspace').some((w) => w.name.toLowerCase() === name.toLowerCase()))
      throw Error('Choose a unique workspace name.')
    const id = 'w-' + randomUUID()
    res.json(db.store({ type: 'workspace', id, name, separate: true, isolated: true }))
  })
  app.param('wid', (req, res, next, id) => {
    const w = workspaceList(db, req.actor).find((w) => w.id === id)
    if (!w) return res.status(404).json({ error: 'Workspace unavailable.' })
    req.workspace = w
    next()
  })
  const base = '/api/workspaces/:wid'
  function get(req, id, type) {
    const row = db.resources.get(id)
    if (row?.type !== type || row.workspace !== req.workspace.id) throw Error('Item unavailable')
    return row
  }
  app.get(base, (req, res) => {
    const own = (x) => x.workspace === req.workspace.id
    const admin = req.actor.role === 'admin'
    res.json({
      members: admin
        ? db
            .all('member')
            .filter(own)
            .map(({ id, name, role }) => ({ id, name, role }))
        : [],
      servers: db
        .all('server')
        .filter(own)
        .map(({ id, name, approved, endpoint, secretRef }) => ({
          id,
          name,
          approved,
          transport: endpoint.type,
          ...(admin ? { endpoint, secretRef } : {}),
        })),
    })
  })
  app.post(base + '/members', (req, res) => {
    if (nativeServer())
      return res
        .status(403)
        .json({ error: 'Native deployments are owner only. Use Docker for team access.' })
    if (req.actor.local) throw Error('Enable accounts before issuing team keys.')
    const workspace = req.workspace.id
    const name = nonempty.max(64).parse(req.body.name)
    const role = z.enum(['admin', 'operator', 'viewer']).parse(req.body.role)
    const { token, record } = issueKey(name, role, workspace)
    const member = db.store({ ...record, id: randomUUID(), workspace, type: 'member' })
    accessEvent('member_key_issued', req.actor, member)
    res.json({ token })
  })
  app.delete(base + '/members/:key', (req, res) => {
    const member = get(req, req.params.key, 'member')
    if (member.id === req.actor.member) throw Error('Another administrator must revoke your key.')
    db.remove(member.id)
    for (const f of db.factories)
      if (
        f.workspace === member.workspace &&
        (f.reviewOwner?.id === member.id || f.runs.some((r) => r.reviewOwner?.id === member.id))
      )
        db.save(f)
    accessEvent('member_key_revoked', req.actor, member)
    res.json({ ok: true })
  })
  app.post(base + '/servers', (req, res) => {
    const data = connection.parse(req.body)
    const workspace = req.workspace.id
    if (
      db
        .all('server')
        .some((s) => s.workspace === workspace && s.name.toLowerCase() === data.name.toLowerCase())
    )
      throw Error('Use a unique server name.')
    const id = randomUUID()
    db.store({ ...data, type: 'server', workspace, id, approved: !!req.actor.owner })
    res.json({ id })
  })
  app.post(base + '/servers/:key/approve', (req, res) => {
    if (!req.actor.owner) return deny(res)
    const row = get(req, req.params.key, 'server')
    db.store({ ...row, approved: true })
    res.json({ ok: true })
  })
  app.delete(base + '/servers/:key', (req, res) => {
    db.remove(get(req, req.params.key, 'server').id)
    res.json({ ok: true })
  })
  app.post(base + '/servers/:key/tools', async (req, res) => {
    const row = serverFor(db, req.workspace.id, req.params.key)
    res.json(await connectMcp(home, row))
  })
}
