import { spawn, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { Agent, createServer, request } from 'node:http'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import { Duplex } from 'node:stream'
import { pipeline } from 'node:stream/promises'

const exec = promisify(execFile)
export const defaultImage = 'node:24-bookworm-slim'
const image = process.env.FOUNDRY_PREVIEW_IMAGE || defaultImage
const sessions = new Set()
const ttl = 15 * 60 * 1000

// Docker exposes no ports. A connection can only reach the selected port
// inside this network namespace, even if the application binds to loopback.
function transport(name, port) {
  const agent = new Agent({ keepAlive: true, maxSockets: 8 })
  agent.createConnection = () => {
    const tunnel = spawn(
      'docker',
      [
        'exec',
        '-i',
        name,
        'node',
        '-e',
        'const s=require("net").connect(' +
          port +
          ',"127.0.0.1");process.stdin.pipe(s).pipe(process.stdout);s.on("error",()=>process.exit(1));s.on("close",()=>process.exit())',
      ],
      { stdio: ['pipe', 'pipe', 'ignore'] },
    )
    const socket = Duplex.from({ readable: tunnel.stdout, writable: tunnel.stdin })
    socket.ref =
      socket.unref =
      socket.setTimeout =
      socket.setKeepAlive =
      socket.setNoDelay =
        () => socket
    tunnel.on('error', (err) => socket.destroy(err))
    socket.on('close', () => tunnel.kill())
    return socket
  }
  return agent
}
function gateway(name, port, host) {
  const agent = transport(name, port)
  const backend = '127.0.0.1:' + port
  const server = createServer((req, res) => {
    if (!server.listening) return res.writeHead(410).end()
    const authority = host + ':' + server.address().port
    const h = req.headers
    if (
      h.host !== authority ||
      (h.origin && h.origin !== 'http://' + authority) ||
      !/^\/(?!\/)/.test(req.url) ||
      !['GET', 'HEAD', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'].includes(req.method)
    )
      return res.writeHead(403).end()
    const headers = { host: backend }
    for (const key of [
      'cookie',
      'accept',
      'accept-language',
      'content-type',
      'content-length',
      'range',
      'authorization',
      'user-agent',
      'x-csrf-token',
    ])
      if (h[key]) headers[key] = h[key]
    if (h.origin) headers.origin = 'http://' + backend
    const upstream = request(
      { agent, port, host: '127.0.0.1', method: req.method, path: req.url, headers },
      (reply) => {
        res.statusCode = reply.statusCode
        res.setHeader('Cache-Control', 'no-store')
        res.setHeader('Referrer-Policy', 'no-referrer')
        res.setHeader(
          'Content-Security-Policy',
          "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; worker-src 'none'",
        )
        for (const key of [
          'content-type',
          'content-length',
          'content-range',
          'accept-ranges',
          'content-encoding',
          'content-disposition',
        ])
          if (reply.headers[key]) res.setHeader(key, reply.headers[key])
        if (reply.headers['content-security-policy'])
          res.appendHeader('Content-Security-Policy', reply.headers['content-security-policy'])
        if (reply.headers['set-cookie'])
          res.setHeader(
            'Set-Cookie',
            reply.headers['set-cookie'].map((v) => v.replace(/;\s*domain=[^;]*/gi, '')),
          )
        if (reply.headers.location) {
          try {
            const dest = new URL(reply.headers.location, 'http://' + backend + req.url)
            if (dest.origin === 'http://' + backend)
              res.setHeader('Location', 'http://' + authority + dest.pathname + dest.search + dest.hash)
          } catch {}
        }
        reply.on('error', () => res.destroy())
        reply.pipe(res)
      },
    )
    const timeout = setTimeout(() => upstream.destroy(), 30000)
    res.on('close', () => {
      clearTimeout(timeout)
      upstream.destroy()
    })
    upstream.on('error', () => {
      if (!res.headersSent) res.writeHead(502)
      res.end('Preview unavailable')
    })
    req.pipe(upstream)
  })
  server.maxConnections = 32
  server.on('close', () => agent.destroy())
  return server
}

export async function launchPreview({ repo, tree, config = {}, signal }) {
  const started = Date.now()
  const { command = 'npm start', port = 3000 } = config
  if (!/^[a-f0-9]{40,64}$/.test(tree) || !Number.isInteger(port) || !/^\w[\w.:/@-]*$/.test(image))
    throw Error('Invalid preview configuration.')
  if (sessions.size >= 8) throw Error('Preview capacity reached. Stop an open preview and retry.')
  const name = 'foundry-preview-' + randomUUID()
  const host = randomUUID() + '.localhost'
  const server = gateway(name, port, host)
  const session = { tree, close, expires: Date.now() + ttl }
  sessions.add(session)
  const timer = setTimeout(close, ttl).unref()
  let app
  async function close() {
    if (!sessions.delete(session)) return
    clearTimeout(timer)
    session.closed = true
    const cleanup = session.onClose?.()?.catch(() => {})
    server.close()
    server.closeAllConnections()
    await cleanup
    await exec('docker', ['rm', '-f', name], { timeout: 10000 }).catch(() => {})
    app?.kill()
  }
  try {
    const loading = await loadSnapshot({ repo, tree, name, signal, port, image, lifetime: 920 })
    const loaded = Date.now()
    app = spawn('docker', ['exec', name, 'sh', '-c', command], { stdio: 'ignore' })
    app.on('error', close)
    app.on('exit', close)
    await exec(
      'docker',
      [
        'exec',
        name,
        'node',
        '-e',
        'function check(){const s=require("net").connect(' +
          port +
          ',"127.0.0.1",()=>process.exit());s.on("error",()=>setTimeout(check,150))} check()',
      ],
      { signal: loading, timeout: 24000 },
    ).catch(() => {
      throw Error(
        'Preview did not start. Check the command, offline dependencies and port ' +
          port +
          ' in Settings.',
      )
    })
    if (session.closed) throw Error('Preview stopped during startup.')
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    session.url = 'http://' + host + ':' + server.address().port
    session.timings = { startup: loaded - started, app: Date.now() - loaded }
    return session
  } catch (e) {
    await close()
    throw e
  }
}
export function closePreviews() {
  return Promise.all([...sessions].map((s) => s.close()))
}

// Tests and previews use identical archive exclusions and sandbox limits.
export async function loadSnapshot({ repo, tree, name, signal, port = 0, image, lifetime }) {
  if (!/^[a-f0-9]{40,64}$/.test(tree) || !/^\w[\w.:/@-]*$/.test(image))
    throw Error('Invalid snapshot or Docker image.')
  signal?.throwIfAborted()
  await exec(
    'docker',
    [
      'run',
      '-d',
      '--rm',
      '--pull=never',
      '--name',
      name,
      '--network=none',
      '--user=1000:1000',
      '--cap-drop=ALL',
      '--security-opt=no-new-privileges',
      '--read-only',
      '--memory=1g',
      '--cpus=1',
      '--pids-limit=192',
      '--tmpfs=/tmp:rw,nosuid,nodev,size=512m,mode=1777',
      '-e',
      'HOME=/tmp',
      '-e',
      'PORT=' + port,
      '-e',
      'npm_config_offline=true',
      '-w',
      '/tmp',
      '--entrypoint',
      'sleep',
      image,
      String(lifetime),
    ],
    { timeout: 20000 },
  ).catch(() => {
    throw Error('Start Docker and make sure the local Docker image is installed: ' + image)
  })
  const abort = AbortSignal.timeout(45000)
  const loading = signal ? AbortSignal.any([abort, signal]) : abort
  loading.throwIfAborted()
  // Export only committed/staged Git objects. Never bind-mount a project, home or Docker socket.
  const archive = spawn(
    'git',
    [
      '-C',
      repo,
      '-c',
      'core.hooksPath=/dev/null',
      'archive',
      '--format=tar',
      tree,
      '--',
      '.',
      // Git's glob pathspec matches the directory entry and its contents separately.
      ...[
        '.env*',
        '.factory',
        '.tinydept',
        '.npmrc',
        '.netrc',
        '*.pem',
        '*.key',
        '.git-credentials',
      ].flatMap((s) => [':(exclude,glob,icase)**/' + s, ':(exclude,glob,icase)**/' + s + '/**']),
    ],
    { stdio: ['ignore', 'pipe', 'ignore'], signal: loading },
  )
  const extract = spawn('docker', ['exec', '-i', name, 'tar', '-xf', '-'], {
    stdio: ['pipe', 'ignore', 'ignore'],
    signal: loading,
  })
  const [a, b] = await Promise.all([
    once(archive, 'close'),
    once(extract, 'close'),
    pipeline(archive.stdout, extract.stdin),
  ])
  if (a[0] || b[0]) throw Error('Could not load the Git snapshot into the container.')
  return loading
}
