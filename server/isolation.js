import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { randomUUID, createHash } from 'node:crypto'
import { createConnection } from 'node:net'
import { createInterface } from 'node:readline'
import { once } from 'node:events'
import { pipeline } from 'node:stream/promises'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { current, legacy } from './project-folder.js'

const exec = promisify(execFile)
const image = process.env.FOUNDRY_WORKER_IMAGE || 'foundry-worker:1'
if (!/^[a-zA-Z0-9][a-zA-Z0-9_.:/@-]*$/.test(image)) throw Error('Invalid worker image')
const hardening = [
  '--rm',
  '--pull=never',
  '--user=1000:1000',
  '--cap-drop=ALL',
  '--security-opt=no-new-privileges',
  '--read-only',
  '--pids-limit=256',
  '--memory=3g',
  '--cpus=2',
  '--tmpfs=/tmp:rw,nosuid,nodev,size=512m,mode=1777',
]
export function volume(id, cli) {
  // This path is a namespace for existing Docker login volumes. Keep it stable
  // across the project directory rename without redirecting standalone homes.
  const home = resolve(process.env.FOUNDRY_HOME || homedir() + '/.foundry')
  const root = process.env.FOUNDRY_PROJECT
  const profileHome =
    root && home === resolve(root, current, '.local') ? resolve(root, legacy, '.local') : home
  const prefix = createHash('sha256')
    .update(profileHome + '\0' + id)
    .digest('hex')
    .slice(0, 24)
  return 'foundry-' + prefix + '-' + cli
}
function profile(id, cli) {
  return ['--volume', volume(id, cli) + ':/home/node']
}
export function dockerLogin(id, cli, name) {
  return [
    'run',
    ...(name ? ['-i', '--log-driver=none', '--name', name] : ['-it']),
    ...hardening,
    ...profile(id, cli),
    image,
    ...(cli === 'codex'
      ? ['codex', 'login', '--device-auth']
      : ['claude', 'auth', 'login', '--claudeai']),
  ]
}
export function loginCommand(id, cli) {
  return ['docker', ...dockerLogin(id, cli)].join(' ')
}
export function dockerProbeArgs(id, cli, args, interactive = false) {
  return [
    'run',
    ...(interactive ? ['-i'] : []),
    '--log-driver=none',
    ...hardening,
    '--network=none',
    ...profile(id, cli),
    image,
    cli,
    ...args,
  ]
}
export async function dockerProbe(id, cli, args) {
  try {
    return await exec('docker', dockerProbeArgs(id, cli, args), { timeout: 15000, maxBuffer: 65536 })
  } catch (e) {
    if (e.code === 1 && /Not logged in|"loggedIn":\s*false/i.test(e.stdout + ' ' + e.stderr)) return e
    throw Error('Docker worker unavailable. Start Docker and run npx tinydept build-worker.')
  }
}
export function stdioWorker(endpoint, secret) {
  const name = 'foundry-mcp-' + randomUUID()
  return {
    name,
    command: 'docker',
    args: [
      'run',
      '-i',
      '--name',
      name,
      ...hardening,
      '--network=none',
      '--workdir=/tmp',
      ...(secret ? ['--env', 'MCP_TOKEN'] : []),
      image,
      endpoint.command,
      ...endpoint.args,
    ],
    env: secret ? { MCP_TOKEN: secret } : {},
  }
}
export async function dispose(name) {
  await exec('docker', ['rm', '-f', name], { timeout: 5000 }).catch(() => {})
}

const providers = {
  claude: new Set([
    'api.anthropic.com:443',
    'claude.ai:443',
    'platform.claude.com:443',
    'console.anthropic.com:443',
  ]),
  codex: new Set(['chatgpt.com:443', 'auth.openai.com:443', 'api.openai.com:443']),
}
// A worker can reach only its provider over TLS and its own ephemeral MCP
// listener. There is no host networking, DNS forwarding or Docker socket.
function relay(child, cli, port, signal) {
  const sockets = new Map()
  const send = (frame) => {
    if (!child.stdin.destroyed && !child.stdin.write(JSON.stringify(frame) + '\n'))
      for (const s of sockets.values()) s.pause()
  }
  child.stdin.on('error', () => {})
  child.stdin.on('drain', () => {
    for (const s of sockets.values()) s.resume()
  })
  const lines = createInterface({ input: child.stdout })
  const ready = Promise.withResolvers()
  const fail = () =>
    ready.reject(Error('Docker worker failed to start. Check the worker image and Docker service.'))
  child.once('error', fail)
  child.once('close', () => {
    for (const s of sockets.values()) s.destroy()
    fail()
  })
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(20000)])
  deadline.addEventListener('abort', fail, { once: true })
  lines.on('line', (line) => {
    let frame
    try {
      frame = JSON.parse(line)
    } catch {
      return
    }
    if (!frame || typeof frame !== 'object') return
    if (frame.ready) return ready.resolve()
    const { id, destination, data, end } = frame
    if (!Number.isSafeInteger(id)) return
    if (destination) {
      if (
        sockets.has(id) ||
        sockets.size >= 32 ||
        !((destination === 'mcp' && port) || providers[cli].has(destination))
      )
        return send({ id, end: true })
      const socket = createConnection(
        destination === 'mcp'
          ? { port, host: '127.0.0.1' }
          : { host: destination.split(':')[0], port: 443 },
      )
      sockets.set(id, socket)
      if (destination !== 'mcp') socket.once('connect', () => send({ id, open: true }))
      socket.setTimeout(120000, () => socket.destroy())
      socket.on('data', (d) => send({ id, data: d.toString('base64') }))
      socket.on('error', () => socket.destroy())
      socket.on('close', () => {
        sockets.delete(id)
        send({ id, end: true })
      })
    } else if (end) sockets.get(id)?.destroy()
    else if (typeof data === 'string') {
      const s = sockets.get(id)
      if (s && s.writableLength < 2 ** 20) s.write(Buffer.from(data, 'base64'))
      else s?.destroy()
    }
  })
  return ready.promise
}
async function copyIn(name, repo, signal, write) {
  // The read-only checkout is owned by a different, unprivileged UID.
  const user = write ? [] : ['--user', '1001:1001']
  const tar = spawn('tar', ['-cf', '-', '.'], {
    cwd: repo,
    signal,
    env: { PATH: process.env.PATH, COPYFILE_DISABLE: '1' },
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  const untar = spawn('docker', ['exec', '-i', ...user, name, 'tar', '--no-same-owner', '-xf', '-'], {
    signal,
    stdio: ['pipe', 'ignore', 'ignore'],
  })
  try {
    const [[a], [b]] = await Promise.all([
      once(tar, 'close'),
      once(untar, 'close'),
      pipeline(tar.stdout, untar.stdin),
    ])
    if (a !== 0 || b !== 0) throw Error()
    if (!write)
      await exec('docker', ['exec', ...user, name, 'chmod', '-R', 'a+rX,go-w', '/work'], {
        signal,
        timeout: 30000,
      })
  } catch {
    tar.kill()
    untar.kill()
    throw Error('Cannot prepare the isolated checkout. Check disk space and the 2 GiB worker limit.')
  }
}
export async function startWorker(id, cli, repo, signal, port, write = false) {
  signal.throwIfAborted()
  const name = 'foundry-stage-' + randomUUID()
  const proxy = 'http://127.0.0.1:8760'
  const child = spawn(
    'docker',
    [
      'run',
      '-i',
      '--name',
      name,
      ...hardening,
      '--network=none',
      ...profile(id, cli),
      '--tmpfs=/work:rw,exec,nosuid,nodev,size=2g,' +
        (write ? 'uid=1000,gid=1000,mode=0700' : 'uid=1001,gid=1001,mode=0755'),
      '--workdir=/work',
      ...['HTTPS_PROXY', 'HTTP_PROXY', 'https_proxy', 'http_proxy'].flatMap((k) => [
        '-e',
        k + '=' + proxy,
      ]),
      '-e',
      'NO_PROXY=localhost,127.0.0.1',
      '-e',
      'no_proxy=localhost,127.0.0.1',
      image,
      'node',
      '/opt/foundry/entry.mjs',
    ],
    { stdio: ['pipe', 'pipe', 'ignore'] },
  )
  // Ending stdin makes the relay exit and triggers Docker's --rm. Let one
  // removal finish before releasing the login volume or starting a new stage.
  let closing
  const close = () => {
    closing ??= dispose(name).finally(() => {
      child.stdin.end()
      child.kill()
    })
    return closing
  }
  const git = async (...args) =>
    (
      await exec(
        'docker',
        ['exec', name, 'git', '-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', ...args],
        { signal, timeout: 60000, maxBuffer: 10 * 1024 * 1024 },
      )
    ).stdout
  try {
    await relay(child, cli, port, signal)
    await copyIn(name, repo, signal, write)
    // Select non-sensitive fields only. Docker inspect also contains env and command lines.
    const { stdout } = await exec(
      'docker',
      [
        'inspect',
        '--type=container',
        '--format',
        '{{.Id}} {{.Image}} {{.HostConfig.NetworkMode}} {{.HostConfig.ReadonlyRootfs}} {{.Config.User}} {{.State.StartedAt}}',
        name,
      ],
      { signal, timeout: 8000 },
    )
    const [containerId, imageId, network, readOnlyRoot, user, startedAt] = stdout.trim().split(' ')
    if (
      !/^[a-f0-9]{64}$/.test(containerId) ||
      network !== 'none' ||
      readOnlyRoot !== 'true' ||
      user !== '1000:1000'
    )
      throw Error('Docker worker isolation could not be verified.')
    const info = { containerId, imageId, network, readOnlyRoot: true, user, startedAt, write }
    if (!write) return { name, close, git, info }
    const tree = (await git('write-tree')).trim()
    if (!/^[0-9a-f]{40,64}$/.test(tree)) throw Error('Invalid isolated checkout')
    return {
      name,
      close,
      git,
      info,
      async changes() {
        await git('add', '-A')
        return git('diff', '--cached', '--no-ext-diff', '--no-textconv', '--binary', tree)
      },
    }
  } catch (e) {
    await close()
    throw e
  }
}
