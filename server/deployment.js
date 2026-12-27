// The service, credentials and local control socket must live outside the checkout.
import { createHash, randomUUID } from 'node:crypto'
import { lstatSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'

export const nativeServer = () =>
  !!process.env.TINYDEPT_SERVER_DIR && process.env.TINYDEPT_NATIVE === '1'

export function configureRunner(paths, config) {
  process.env.TINYDEPT_SERVER_DIR = paths.dir
  if (config.native === true) {
    process.env.TINYDEPT_NATIVE = '1'
    delete process.env.FOUNDRY_WORKER_IMAGE
    process.env.CODEX_HOME = join(paths.dir, 'codex')
    process.env.CLAUDE_CONFIG_DIR = join(paths.dir, 'claude')
  } else {
    delete process.env.TINYDEPT_NATIVE
    process.env.FOUNDRY_WORKER_IMAGE = config.image
  }
}

export function deployment(root) {
  const id = createHash('sha256').update(root).digest('hex').slice(0, 16)
  const dir = join(homedir(), '.local/share/tinydept/servers', id)
  return {
    dir,
    unit: 'tinydept-' + id + '.service',
    config: join(dir, 'server.json'),
    accounts: join(dir, 'accounts.json'),
    socket: join(dir, 'cli.sock'),
  }
}

export function privateFile(file, directory = false) {
  const stat = lstatSync(file, { throwIfNoEntry: false })
  if (!stat) return false
  if (
    (directory ? !stat.isDirectory() : !stat.isFile()) ||
    stat.uid !== process.getuid() ||
    stat.mode & 0o077
  )
    throw Error('Expected a private, owner-only ' + (directory ? 'directory' : 'file') + ' at ' + file)
  return true
}
export function savePrivate(file, data) {
  const temp = file + '.' + randomUUID()
  writeFileSync(temp, JSON.stringify(data) + '\n', { mode: 0o600, flag: 'wx' })
  try {
    renameSync(temp, file)
  } finally {
    rmSync(temp, { force: true })
  }
}
export function serverConfig(paths, root) {
  if (!privateFile(paths.dir, true) || !privateFile(paths.config)) return
  const config = JSON.parse(readFileSync(paths.config, 'utf8'))
  if (config.root !== root || !Number.isInteger(config.port) || config.port < 1 || config.port > 65535)
    throw Error('Invalid Tiny Dept. server configuration.')
  return config
}

// Only the owning OS account can use this socket. Never trust a browser header,
// forwarded IP address, port or project marker as a CLI credential.
const localRequests = new WeakSet()
export function localControl(req) {
  return localRequests.has(req)
}
export async function listenControl(app, paths) {
  if (!privateFile(paths.dir, true) || Buffer.byteLength(paths.socket) > 100)
    throw Error('The private control directory is missing or the socket path is too long.')
  const old = lstatSync(paths.socket, { throwIfNoEntry: false })
  if (old) {
    if (!old.isSocket() || old.uid !== process.getuid()) throw Error('Invalid control socket.')
    rmSync(paths.socket)
  }
  const server = createServer((req, res) => {
    const path = req.url.split('?')[0]
    const allowed =
      req.method === 'GET'
        ? /^\/api\/(project\/identity|factories|[a-f0-9-]{36}(\/activity)?)$/.test(path)
        : req.method === 'POST' &&
          /^\/api\/(owner\/authorize|project\/mcp|[a-f0-9-]{36}\/runs)$/.test(path)
    if (!allowed || req.headers.origin) return res.writeHead(403).end()
    localRequests.add(req)
    app(req, res)
  })
  server.listen(paths.socket)
  await once(server, 'listening')
  return server
}

export function controlRequest(socketPath, path, body) {
  return new Promise((resolve, reject) => {
    const req = request(
      {
        socketPath,
        path: '/api/' + path,
        method: body ? 'POST' : 'GET',
        headers: { 'X-Foundry': '1', 'Content-Type': 'application/json' },
        agent: false,
      },
      (res) => {
        let raw = ''
        res.setEncoding('utf8')
        res.on('data', (chunk) => {
          raw += chunk
        })
        res.on('error', reject)
        res.on('end', () => {
          try {
            const data = JSON.parse(raw)
            if (res.statusCode !== 200) throw Error(data.error || 'Server request failed.')
            resolve(data)
          } catch (error) {
            reject(error)
          }
        })
      },
    )
    req.setTimeout(30000, () => req.destroy(Error('Server request timed out.')))
    req.on('error', reject)
    req.end(body ? JSON.stringify(body) : undefined)
  })
}
