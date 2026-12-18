import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { stripVTControlCharacters } from 'node:util'
import { binary, environment, probe, runnerStatus, workerProfile } from './cli.js'
import { dockerLogin, dispose } from './isolation.js'
import { cli } from './schema.js'

// Only publish the official CLI's browser challenge, never its terminal stream.
export function challenge(provider, stdout) {
  const text = stripVTControlCharacters(stdout)
  if (provider === 'codex') {
    const url = 'https://auth.openai.com/codex/device'
    const code = text.match(/^\s*([A-Z0-9]{4,5}-[A-Z0-9]{4,5})[ \t]*\r?\n/m)?.[1]
    if (code && text.split(/\s+/).includes(url)) return { url, code }
  } else {
    const url = text.match(/(?:^|\s)(https:\/\/claude\.ai\/oauth\/authorize\?[^\s]+)\s/)?.[1]
    if (url && URL.canParse(url) && new URL(url).origin === 'https://claude.ai') return { url }
  }
}

export function signInRoutes(app) {
  const flows = new Map()
  const path = '/api/workspaces/:wid/sign-ins'
  function end(flow, state, message) {
    if (flow.done) return
    flow.done = true
    flow.view = { state, message }
    clearTimeout(flow.startup)
    clearTimeout(flow.expiry)
    if (flow.child && flow.child.exitCode === null) {
      flow.child.kill('SIGKILL')
      if (flow.container) void dispose(flow.container)
    }
    setTimeout(() => flows.delete(flow.id), 30000).unref()
  }
  function cancel(flow) {
    end(flow, 'cancelled', 'Sign-in cancelled.')
    flows.delete(flow.id)
  }
  async function launch(flow) {
    const { provider, profile } = flow
    const verify = async () => {
      clearTimeout(flow.startup)
      flow.view = { state: 'verifying' }
      const result = (await runnerStatus(true, profile))[provider]
      if (result.ready) end(flow, 'connected', result.account)
      else end(flow, 'failed', 'The CLI could not confirm a subscription login. Start again.')
    }
    const status = await probe(provider, profile)
    if (flow.done) return
    if (status.ready) return verify()
    if (status.message !== 'Account login required') return end(flow, 'failed', status.message)
    const fail = () => end(flow, 'failed', 'Sign-in stopped. Check your connection and try again.')
    let child
    if (profile) {
      flow.container = 'foundry-login-' + flow.id
      child = spawn('docker', dockerLogin(profile, provider, flow.container))
    } else {
      child = spawn(
        binary(provider),
        provider === 'codex' ? ['login', '--device-auth'] : ['auth', 'login', '--claudeai'],
        {
          cwd: homedir(),
          env: environment(provider),
        },
      )
    }
    flow.child = child
    child.once('error', fail)
    child.stdin.on('error', fail)
    child.stderr.resume()
    let stdout = ''
    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      if (flow.view.state !== 'starting') return
      stdout += chunk
      if (stdout.length > 16384) return fail()
      const prompt = challenge(provider, stdout)
      if (prompt) {
        stdout = ''
        clearTimeout(flow.startup)
        flow.view = { state: 'waiting', ...prompt }
      }
    })
    child.once('close', (code) => {
      if (flow.done) return
      if (code !== 0) return fail()
      verify().catch(fail)
    })
  }
  // Authenticated actors are unique per session. Local-only mode has one owner.
  app.use(path, (req, res, next) => {
    if (!req.actor.owner)
      return res.status(403).json({ error: 'Only the runner owner can manage sign-ins.' })
    req.signInOwner = req.actor.local ? 'local' : req.actor
    next()
  })
  app.post(path, (req, res) => {
    const provider = cli.parse(req.body?.provider)
    const workspace = req.workspace.id
    const running = [...flows.values()].filter((f) => !f.done)
    if (running.some((f) => f.workspace === workspace && f.provider === provider))
      return res.status(409).json({ error: 'A sign-in is already open for this CLI in this workspace.' })
    if (running.length >= 8) return res.status(429).json({ error: 'Close an existing sign-in first.' })
    const flow = {
      id: randomUUID(),
      workspace,
      profile: workerProfile(req.workspace),
      provider,
      owner: req.signInOwner,
      view: { state: 'starting' },
    }
    flows.set(flow.id, flow)
    flow.startup = setTimeout(
      () =>
        end(
          flow,
          'failed',
          'No sign-in prompt received. Check the CLI version and network, then retry.',
        ),
      45000,
    ).unref()
    flow.expiry = setTimeout(
      () => end(flow, 'failed', 'Sign-in expired. Start again.'),
      15 * 60 * 1000,
    ).unref()
    launch(flow).catch(() =>
      end(flow, 'failed', 'Could not start the CLI. Check the runner and try again.'),
    )
    res.json({ id: flow.id })
  })
  const item = path + '/:flowId'
  app.use(item, (req, res, next) => {
    const flow = flows.get(req.params.flowId)
    if (
      !flow ||
      flow.owner !== req.signInOwner ||
      flow.workspace !== req.workspace.id ||
      flow.profile !== workerProfile(req.workspace)
    )
      return res.status(404).json({ error: 'Sign-in unavailable or expired.' })
    req.flow = flow
    next()
  })
  app.get(item, (req, res) => res.json(req.flow.view))
  app.delete(item, (req, res) => {
    cancel(req.flow)
    res.sendStatus(204)
  })
  app.post(item, (req, res) => {
    const flow = req.flow
    if (flow.provider !== 'claude' || flow.view.state !== 'waiting')
      return res.status(409).json({ error: 'The CLI is not waiting for a code.' })
    const code = req.body?.code
    if (typeof code !== 'string' || !/^[A-Za-z0-9._~#=+\/-]{8,2048}$/.test(code))
      return res.status(400).json({ error: 'Paste the single-use code from Claude.' })
    flow.view = { state: 'verifying' }
    flow.child.stdin.write(code + '\n')
    res.sendStatus(204)
  })
  const stop = () => {
    for (const f of flows.values()) cancel(f)
  }
  stop.busy = () => [...flows.values()].some((flow) => !flow.done)
  return stop
}
