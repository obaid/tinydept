import { createHash, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { z } from 'zod'
import express from 'express'
import { matchesPassphrase, newPassphrase, ownerPairing, passphraseRecord } from './owner.js'
import { workspaceId } from './schema.js'
import { localControl, savePrivate, privateFile, nativeServer } from './deployment.js'

const hash = (token) => createHash('sha256').update(token).digest('hex')
const roles = ['viewer', 'operator', 'admin']
// Limit the service journal to event names and account metadata. Never
// include request bodies, cookies, setup codes, digests or access keys.
export function accessEvent(event, actor, member) {
  if (!process.env.TINYDEPT_SERVER_DIR) return
  console.log(JSON.stringify({ event, account: actor?.name, role: actor?.role, member: member?.id }))
}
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
  const managed = !!process.env.TINYDEPT_SERVER_DIR
  if (managed && (!accounts || !privateFile(accounts))) throw Error('Restore server account settings.')
  if (db?.resources.has('deployment') && !managed)
    throw Error('This project is self-hosted. Use tinydept deploy to restore its service.')
  if (managed && db && !db.resources.has('deployment')) db.store({ id: 'deployment', type: 'policy' })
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
          z
            .object({
              name: z.string().min(1).max(64),
              role: z.enum(roles),
              workspaces: z.array(workspaceId).nonempty().optional(),
              digest: z
                .string()
                .regex(/^[a-f0-9]{64}$/)
                .optional(),
              passphrase: passphraseRecord.optional(),
              unclaimed: z.literal(true).optional(),
              claimUntil: z.number().int().optional(),
            })
            .refine(
              (u) =>
                [u.digest, u.passphrase, u.unclaimed].filter(Boolean).length === 1 &&
                (u.claimUntil === undefined || !!u.digest),
            ),
        )
        .nonempty()
        .parse(JSON.parse(readFileSync(accounts, 'utf8')))
    : null
  const singleOwner = managed && users?.length === 1 && users[0].role === 'admin' && !users[0].workspaces
  if (
    nativeServer() &&
    (!singleOwner ||
      db?.all('member').length ||
      db?.resources.has('owner') ||
      db?.all('workspace').some((w) => w.id !== 'default' || w.isolated))
  )
    throw Error('Native agents require a single owner and a private, unshared project.')
  if (!singleOwner && users?.some((u) => !u.digest)) throw Error('Invalid server account configuration.')
  const pairing = singleOwner ? ownerPairing(users[0].unclaimed) : null
  if (db && users && !db.resources.has('auth-required'))
    db.store({ id: 'auth-required', type: 'policy' })
  if (db?.resources.has('auth-required') && !users && !db.resources.has('owner'))
    throw Error('Restore FOUNDRY_ACCOUNTS for this data directory. Anonymous access is disabled.')
  const allowed = origin ? [origin] : ['http://127.0.0.1:' + port, 'http://localhost:' + port]
  const sessions = new Map()
  let attempts = 0,
    windowEnd = 0
  const cookie = origin ? '__Host-foundry' : 'foundry_' + port
  const lifetime = 8 * 3600 * 1000
  const options = { httpOnly: true, secure: !!origin, sameSite: 'strict', path: '/' }
  setInterval(() => {
    for (const [id, s] of sessions) if (s.until < Date.now()) sessions.delete(id)
  }, 60000).unref()
  const pairCookie = cookie + '_pair'
  function cookieValue(req, name) {
    return (req.headers.cookie || '')
      .split('; ')
      .find((s) => s.startsWith(name + '='))
      ?.slice(name.length + 1)
  }
  function sessionFor(req) {
    const id = cookieValue(req, cookie)
    const session = sessions.get(id)
    if (
      !session ||
      session.until < Date.now() ||
      (session.actor.member && !db.resources.has(session.actor.member))
    )
      return null
    return { id, actor: session.actor }
  }
  app.use((req, res, next) => {
    if (localControl(req)) return next()
    const expected = (origin ? 'https://' : 'http://') + req.headers.host
    if (!allowed.includes(expected) || (req.headers.origin && req.headers.origin !== expected))
      return res.sendStatus(403)
    next()
  })
  function signIn(res, user) {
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
    accessEvent('signed_in', user)
    return res.json({ ok: true })
  }
  function limit() {
    if (Date.now() >= windowEnd) {
      attempts = 0
      windowEnd = Date.now() + 60000
    }
    return ++attempts > 30
  }
  const busy = (res) => res.status(429).json({ error: 'Please wait and try again.' })
  function saveOwner(record) {
    savePrivate(accounts, [record])
    users[0] = record
    pairing.close()
    for (const [id, session] of sessions) if (session.actor.owner) sessions.delete(id)
  }
  // Parse only credential endpoints here. The webhook parser below needs the original bytes.
  const credentials = express.json({ limit: '4kb', inflate: false })
  app.use(['/api/login', '/api/owner'], (req, res, next) =>
    credentials(req, res, (error) =>
      error ? res.status(400).json({ error: 'Invalid sign-in request.' }) : next(),
    ),
  )
  app.use('/api', async (req, res, next) => {
    if (req.method === 'POST' && /^\/hooks\/[a-f0-9-]+$/.test(req.path)) return next()
    res.set('Cache-Control', 'no-store')
    if (req.headers['x-foundry'] !== '1') return res.sendStatus(403)
    if (localControl(req)) {
      if (req.path === '/owner/authorize' && pairing && req.method === 'POST') {
        const action = req.body?.action
        if (action === 'pair') pairing.open()
        else if (action === 'cancel-pair') pairing.close()
        else if (action !== 'approve' || !pairing.approve(req.body.code))
          return res.status(400).json({ error: 'Code not found, expired or already approved.' })
        accessEvent('owner_' + action)
        return res.json({ ok: true })
      }
      req.actor = { role: 'operator', name: 'Server CLI', workspaces: ['default'], control: true }
      return next()
    }
    if (req.path === '/owner/authorize') return res.sendStatus(403)
    if (pairing && req.path.startsWith('/owner/')) {
      const id = cookieValue(req, pairCookie)
      if (req.path === '/owner/pairing' && req.method === 'GET') return res.json(pairing.status(id))
      if (req.method !== 'POST' || !req.headers.origin) return res.sendStatus(403)
      if (req.path === '/owner/request') {
        if (pairing.status(id).expires) return res.json(pairing.status(id))
        const secret = pairing.request()
        if (!secret)
          return res
            .status(409)
            .json({ error: 'Pairing unavailable. Ask the server operator to start pairing.' })
        res.cookie(pairCookie, secret, { ...options, maxAge: 20 * 60000 })
        return res.json(pairing.status(secret))
      }
      const current = users[0]
      const change = req.path === '/owner/change'
      const authorized = () =>
        change
          ? sessionFor(req)?.actor.owner
          : req.path === '/owner/claim' && pairing.status(id).approved
      if (!authorized()) return res.status(403).json({ error: 'This browser is not authorized.' })
      if (limit()) return busy(res)
      let passphrase
      try {
        if (change) {
          const previous = req.body?.current
          if (
            typeof previous !== 'string' ||
            !(current.passphrase
              ? await matchesPassphrase(previous, current.passphrase)
              : current.digest === hash(previous.trim()))
          )
            return res.status(403).json({ error: 'Check your current passphrase or owner key.' })
        }
        passphrase = await newPassphrase(req.body?.passphrase)
      } catch {
        return busy(res)
      }
      if (!passphrase)
        return res.status(400).json({
          error: 'Use 15–128 characters. Leading and trailing spaces do not count toward the minimum.',
        })
      // Recheck after asynchronous hashing. An approval can expire or be consumed mid-request.
      if (current !== users[0] || !authorized())
        return res.status(409).json({ error: 'Authorization expired. Start again.' })
      const record = { name: current.name, role: 'admin', passphrase }
      saveOwner(record)
      accessEvent(change ? 'owner_passphrase_changed' : 'owner_paired', record)
      res.clearCookie(pairCookie, options)
      return signIn(res, record)
    }
    const owner = db?.resources.get('owner')
    if (!users && !owner) {
      req.actor = { role: 'admin', name: 'Local operator', local: true, owner: true }
      return next()
    }
    if (req.path === '/login' && req.method === 'POST') {
      if (managed && limit()) return busy(res)
      const input =
        typeof req.body?.credential === 'string'
          ? req.body.credential
          : String(req.headers.authorization || '').replace(/^Bearer /, '')
      const digest = hash(input.trim())
      let user =
        users?.find((u) => u.digest === digest) ||
        (!users && owner?.digest === digest ? owner : null) ||
        db?.all('member').find((u) => u.digest === digest)
      if (!user && singleOwner && users[0].passphrase && typeof req.body?.credential === 'string') {
        const current = users[0]
        try {
          if ((await matchesPassphrase(input, current.passphrase)) && users[0] === current)
            user = current
        } catch {
          return busy(res)
        }
      }
      if (!user) {
        accessEvent('login_rejected')
        return res.status(401).json({ error: 'Invalid passphrase or access key.' })
      }
      if (user.claimUntil !== undefined) {
        if (!singleOwner || user.claimUntil <= Date.now() || user !== users[0])
          return res.status(401).json({ error: 'Setup code expired.' })
        const { token, record } = issueKey('Owner', 'admin')
        saveOwner(record)
        accessEvent('owner_claimed', record)
        return res.json({ accessKey: token })
      }
      return signIn(res, user)
    }
    const session = sessionFor(req)
    if (!session) return res.status(401).json({ error: 'Sign in to Tiny Dept.' })
    req.actor = session.actor
    if (req.path === '/logout' && req.method === 'POST') {
      sessions.delete(session.id)
      accessEvent('signed_out', req.actor)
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
  // Upgrade requests do not go through Express. Require the same origin and
  // the exact live login that issued the single-use socket ticket.
  return (req, actor) => {
    const expected = (origin ? 'https://' : 'http://') + req.headers.host
    return (
      managed &&
      allowed.includes(expected) &&
      req.headers.origin === expected &&
      actor.role !== 'viewer' &&
      sessionFor(req)?.actor === actor
    )
  }
}
