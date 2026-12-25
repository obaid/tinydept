import { execFile } from 'node:child_process'
import { homedir } from 'node:os'
import { promisify } from 'node:util'
import { binary, environment, restricted, runnerStatus } from './cli.js'
import { dockerProbeArgs } from './isolation.js'
import { model } from './schema.js'

const exec = promisify(execFile)
const catalogs = new WeakMap()

// Only return public picker fields. The raw responses can contain instructions,
// account details and other CLI state that never belongs in a dashboard.
export function parseModels(cli, stdout) {
  const models = new Map()
  function add(id, name) {
    if (!id || id === 'default' || model.safeParse(id).data !== id || models.has(id)) return
    const label = typeof name === 'string' && /^[\w .()+-]{1,72}$/.test(name) ? name.trim() : ''
    models.set(id, { id, name: label || id })
  }
  if (cli === 'codex') {
    for (const entry of JSON.parse(stdout).models) {
      if (entry?.visibility === 'list') add(entry.slug, entry.display_name)
    }
  } else {
    for (const line of stdout.trim().split('\n')) {
      const { type, response } = JSON.parse(line)
      if (
        type !== 'control_response' ||
        response?.request_id !== 'models' ||
        response.subtype !== 'success'
      )
        continue
      for (const entry of response.response.models) add(entry?.value, entry?.displayName)
    }
  }
  return [...models.values()].slice(0, 100)
}

async function discover(cli, profile, ready) {
  const bundled = cli === 'codex' && (!ready || !!profile)
  const args =
    cli === 'codex'
      ? ['debug', 'models', ...(bundled ? ['--bundled'] : [])]
      : [
          ...restricted,
          '--print',
          '--no-session-persistence',
          '--verbose',
          '--input-format',
          'stream-json',
          '--output-format',
          'stream-json',
          '--tools',
          '',
        ]
  const request = exec(
    profile ? 'docker' : binary(cli),
    profile ? dockerProbeArgs(profile, cli, args, cli === 'claude') : args,
    {
      ...(profile ? {} : { cwd: homedir(), env: environment(cli) }),
      timeout: 8000,
      maxBuffer: 4 * 1024 * 1024,
      killSignal: 'SIGKILL',
    },
  )
  if (cli === 'claude') {
    // A control handshake only. No user turn, project, tools or saved session.
    const input = request.child.stdin
    input.on('error', () => {}) // Older clients can exit before reading stdin.
    input.end(
      JSON.stringify({
        type: 'control_request',
        request_id: 'models',
        request: { subtype: 'initialize' },
      }) + '\n',
    )
  }
  const models = parseModels(cli, (await request).stdout)
  return { source: models.length ? (bundled ? 'bundled' : 'cli') : 'unavailable', models }
}

export async function modelCatalog(cli, profile) {
  // A sign-in refresh or cache expiry replaces the status object. Never share
  // a CLI's suggestions across different workspace credentials.
  const status = (await runnerStatus(false, profile))[cli]
  if (!catalogs.has(status)) {
    catalogs.set(
      status,
      discover(cli, profile, status.ready).catch(() => ({
        source: 'unavailable',
        models: [],
      })),
    )
  }
  return catalogs.get(status)
}
