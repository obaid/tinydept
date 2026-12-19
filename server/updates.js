import { releases } from './releases.js'

export function dashboardUpdates(app, blocker, restart) {
  const supervised = process.env.FOUNDRY_SUPERVISED === '1' && !!process.connected
  const local = (actor) => supervised && actor?.local && actor.owner
  let phase = null
  let error =
    process.env.FOUNDRY_RESTORED === '1'
      ? 'The update could not start. Tiny Dept. restored the previous version.'
      : null
  if (supervised && error) releases.check()
  let writes = 0
  const blocked = () => blocker() || (writes ? 'Wait for the current operation to finish.' : null)
  const state = (actor) => (local(actor) ? { phase, error, blocked: blocked() } : null)

  // A click can only select the exact stable version already advertised by this server.
  app.post('/api/releases/update', (req, res) => {
    if (!local(req.actor)) return res.sendStatus(403)
    const release = releases.state()
    if (phase) return res.status(409).json({ error: 'An update is already in progress.' })
    if (
      release.disabled ||
      release.failed ||
      release.checking ||
      !release.available ||
      req.body?.version !== release.latest
    )
      return res.status(409).json({ error: 'Check for updates again before restarting.' })
    const reason = blocked()
    if (reason) return res.status(409).json({ error: reason })
    phase = 'installing'
    error = null
    process.send({ type: 'install', version: release.latest })
    res.status(202).json({ phase, id: process.env.FOUNDRY_INSTANCE })
  })
  app.use('/api', (req, res, next) => {
    if (phase === 'restarting') return res.status(503).json({ error: 'Tiny Dept. is restarting.' })
    if (!['GET', 'HEAD'].includes(req.method)) {
      writes++
      res.once('close', () => writes--)
    }
    next()
  })
  if (supervised)
    process.on('message', ({ type }) => {
      if (phase !== 'installing') return
      if (type === 'failed') {
        error =
          'Couldn’t install the update. The current version is still running. Check your terminal and try again.'
        phase = null
      } else if (type === 'prepared') {
        // Work may have started while npm was downloading. Do not interrupt it or
        // silently restart later without a new click.
        error = blocked()
        if (error) {
          process.send({ type: 'discard' })
          phase = null
          return
        }
        phase = 'restarting'
        restart()
      }
    })
  return state
}
