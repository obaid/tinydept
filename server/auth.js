import { createHash, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { workspaceId } from './schema.js'

const hash = (token) => createHash('sha256').update(token).digest('hex')
const roles = ['viewer', 'operator', 'admin']
export function issueKey(name, role, ...workspaces) {
  if (!name || !roles.includes(role))
    throw Error('Expected a name and one of viewer, operator or admin.')
  const token = randomBytes(32).toString('hex')
  return {
    token,
    record: {
      name,
      role,
      digest: hash(token),
      ...(workspaces.length ? { workspaces: workspaces.map((v) => workspaceId.parse(v)) } : {}),
    },
  }
}
export function protect(app, port, db) {
  const accounts = process.env.FOUNDRY_ACCOUNTS
  const origin = process.env.FOUNDRY_ORIGIN
  if (
    origin &&
    (!accounts ||
      !origin.startsWith('https://') ||
      new URL(origin).origin !== origin ||
      process.argv.includes('--dev'))
  )
    throw Error(
      'Custom origin requires an HTTPS origin without trailing slash, an accounts file and production mode.',
    )
  const users = accounts
    ? z
        .array(
          z.object({
            name: z.string().min(1).max(64),
            role: z.enum(roles),
            workspaces: z.array(workspaceId).nonempty().optional(),
            digest: z.string().regex(/^[a-f0-9]{64}$/),
          }),
        )
        .nonempty()
        .parse(JSON.parse(readFileSync(accounts, 'utf8')))
    : null
  if (db && users && !db.resources.has('auth-required'))
    db.store({ id: 'auth-required', type: 'policy' })
  if (db?.resources.has('auth-required') && !users && !db.resources.has('owner'))
    throw Error('Restore FOUNDRY_ACCOUNTS for this data directory. Anonymous access is disabled.')
  const allowed = origin ? [origin] : ['http://127.0.0.1:' + port, 'http://localhost:' + port]
  const sessions = new Map()
  const cookie = origin ? '__Host-foundry' : 'foundry_' + port
  const lifetime = 8 * 3600 * 1000
  const options = { httpOnly: true, secure: !!origin, sameSite: 'strict', path: '/' }
  setInterval(() => {
    for (const [id, s] of sessions) if (s.until < Date.now()) sessions.delete(id)
  }, 60000).unref()
  app.use((req, res, next) => {
    const expected = (origin ? 'https://' : 'http://') + req.headers.host
    if (!allowed.includes(expected) || (req.headers.origin && req.headers.origin !== expected))
      return res.sendStatus(403)
    next()
  })
  app.use('/api', (req, res, next) => {
    if (req.method === 'POST' && /^\/hooks\/[a-f0-9-]+$/.test(req.path)) return next()
    res.set('Cache-Control', 'no-store')
    if (req.headers['x-foundry'] !== '1') return res.sendStatus(403)
    const owner = db?.resources.get('owner')
    if (!users && !owner) {
      req.actor = { role: 'admin', name: 'Local operator', local: true, owner: true }
      return next()
    }
    if (req.path === '/login' && req.method === 'POST') {
      const digest = hash(String(req.headers.authorization || '').replace(/^Bearer /, ''))
      const user =
        users?.find((u) => u.digest === digest) ||
        (!users && owner?.digest === digest ? owner : null) ||
        db?.all('member').find((u) => u.digest === digest)
      if (!user) return res.status(401).json({ error: 'Invalid access key' })
      const id = randomBytes(32).toString('hex')
      sessions.set(id, {
        actor: {
          name: user.name,
          role: user.role,
          owner: user.role === 'admin' && !user.workspaces,
          workspaces: user.workspaces || ['default'],
          member: user.type === 'member' ? user.id : undefined,
        },
        until: Date.now() + lifetime,
      })
      res.cookie(cookie, id, { ...options, maxAge: lifetime })
      return res.json({ ok: true })
    }
    const id = (req.headers.cookie || '')
      .split('; ')
      .find((s) => s.startsWith(cookie + '='))
      ?.slice(cookie.length + 1)
    const session = sessions.get(id)
    if (
      !session ||
      session.until < Date.now() ||
      (session.actor.member && !db.resources.has(session.actor.member))
    )
      return res.status(401).json({ error: 'Sign in to Tiny Dept.' })
    req.actor = session.actor
    if (req.path === '/logout' && req.method === 'POST') {
      sessions.delete(id)
      res.clearCookie(cookie, options)
      return res.json({ ok: true })
    }
    const role = req.actor.role
    if (
      req.method !== 'GET' &&
      role !== 'admin' &&
      !(
        role === 'operator' &&
        req.method === 'POST' &&
        /^\/[\w-]+\/runs(?:\/[\w-]+(?:\/preview)?)?$/.test(req.path)
      )
    )
      return res.status(403).json({ error: 'Your role cannot perform this action.' })
    next()
  })
}
