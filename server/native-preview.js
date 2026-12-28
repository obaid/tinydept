import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdtemp, mkdir, rm, readdir, lstat } from 'node:fs/promises'
import { Agent } from 'node:http'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { stripVTControlCharacters } from 'node:util'
import { nativePlan } from './native-plan.js'
import { previewVariables } from './preview-settings.js'
import { exportSnapshot } from './snapshot.js'

const helper = fileURLToPath(new URL('./preview-bridge.cjs', import.meta.url))
const local = process.execPath.startsWith('/usr/')
const basePath = (local ? '' : '/runtime/bin:') + '/usr/local/bin:/usr/bin:/bin'
const mounts = [
  '/usr',
  '/bin',
  '/lib',
  '/lib64',
  '/sbin',
  '/etc/alternatives',
  '/etc/ld.so.cache',
  '/etc/ssl/certs',
  '/etc/hosts',
  '/etc/resolv.conf',
  '/etc/nsswitch.conf',
  '/etc/php',
  '/etc/mime.types',
  '/etc/localtime',
  '/etc/fonts',
]
function sandbox(folder, online = false) {
  // No /home, host /tmp, service directory, project checkout or daemon socket.
  const args = [
    '--die-with-parent',
    '--new-session',
    '--unshare-all',
    '--cap-drop',
    'ALL',
    '--proc',
    '/proc',
    '--dev',
    '/dev',
    '--tmpfs',
    '/tmp',
    '--dir',
    '/tmp/home',
    '--dir',
    '/run',
  ]
  if (online) args.push('--share-net')
  for (const path of mounts) if (existsSync(path)) args.push('--ro-bind', path, path)
  if (!local) {
    // nvm installations live under the operator's home. Expose only the runtime and npm.
    args.push('--ro-bind', process.execPath, '/runtime/bin/node')
    const npm = join(dirname(process.execPath), '../lib/node_modules/npm')
    if (existsSync(npm))
      args.push(
        '--ro-bind',
        npm,
        '/runtime/lib/node_modules/npm',
        '--symlink',
        '../lib/node_modules/npm/bin/npm-cli.js',
        '/runtime/bin/npm',
      )
  }
  return [...args, '--bind', folder, '/work', '--chdir', '/work']
}
const environment = {
  PATH: basePath,
  HOME: '/tmp/home',
  LANG: 'C.UTF-8',
  CI: 'true',
  NO_UPDATE_NOTIFIER: '1',
  NEXT_TELEMETRY_DISABLED: '1',
  YARN_ENABLE_SCRIPTS: 'false',
  YARN_IGNORE_PATH: '1',
  npm_config_ignore_pnpmfile: 'true',
}
const resources = new Set()
export async function closeNative() {
  await Promise.all([...resources].map((close) => close()))
}
// Normal completion removes the directory immediately. After a crash, only
// reclaim private copies from dead processes for this same service.
async function freshDirectory(service) {
  const prefix = 'tinydept-check-' + basename(service) + '-'
  const root = tmpdir()
  for (const name of await readdir(root)) {
    if (!name.startsWith(prefix)) continue
    const pid = /^(\d+)-[a-zA-Z0-9]{6}$/.exec(name.slice(prefix.length))?.[1]
    if (!pid) continue
    try {
      process.kill(Number(pid), 0)
      continue
    } catch (e) {
      if (e.code !== 'ESRCH') continue
    }
    const path = join(root, name)
    const info = await lstat(path).catch(() => null)
    if (info?.isDirectory() && info.uid === process.getuid() && !(info.mode & 0o077))
      await rm(path, { recursive: true, force: true }).catch(() => {})
  }
  return mkdtemp(join(root, prefix + process.pid + '-'))
}
async function workspace({ repo, tree, signal, policy }) {
  signal?.throwIfAborted()
  const variables = previewVariables(policy.variables)
  const dir = await freshDirectory(policy.dir)
  const work = join(dir, 'app')
  const stop = new AbortController()
  const cancelled = AbortSignal.any([stop.signal, ...(signal ? [signal] : [])])
  let active, cleanup, bridge
  async function close() {
    if (cleanup) return cleanup
    cleanup = (async () => {
      stop.abort()
      await bridge?.()
      await active?.catch(() => {})
      await rm(dir, { recursive: true, force: true, maxRetries: 3 })
      resources.delete(close)
    })()
    return cleanup
  }
  resources.add(close)

  function execute(argv, { online = false, port, pipe = false } = {}) {
    cancelled.throwIfAborted()
    const args = sandbox(work, online)
    if (port)
      args.push('--ro-bind', join(dir, 'gateway'), '/gateway', '--ro-bind', helper, '/bridge.cjs')
    const env = {
      ...environment,
      ...(!online && !pipe ? variables : {}),
      ...(port ? { PORT: String(port), HOST: '127.0.0.1', HOSTNAME: '127.0.0.1' } : {}),
    }
    const child = spawn('/usr/bin/bwrap', [...args, '--', ...argv], {
      env,
      stdio: [pipe || port ? 'pipe' : 'ignore', 'pipe', 'pipe'],
    })
    let output = ''
    function append(chunk) {
      output = (output + chunk).slice(-12000)
    }
    if (!port) child.stdout.on('data', append)
    child.stderr.on('data', append)
    child.stdin?.on('error', () => {})
    const kill = () => child.kill('SIGKILL')
    cancelled.addEventListener('abort', kill, { once: true })
    const done = once(child, 'close')
      .then(([exit]) => {
        cancelled.throwIfAborted()
        if (exit === null) throw Error('Native command stopped unexpectedly.')
        return { exit, output: stripVTControlCharacters(output).slice(-10000) }
      })
      .finally(() => cancelled.removeEventListener('abort', kill))
    active = done
    done.catch(() => {})
    return { child, done }
  }
  try {
    await mkdir(work, { mode: 0o700 })
    const extract = execute(['tar', '-xf', '-'], { pipe: true })
    const [, result] = await Promise.all([
      exportSnapshot(repo, tree, extract.child.stdin, cancelled),
      extract.done,
    ])
    if (result.exit !== 0)
      throw Error(
        'Cannot extract the project snapshot in Bubblewrap. Check Linux namespace support and tar.',
      )
    const plan = nativePlan(work)
    if (policy.install)
      for (const install of plan.installs) {
        const result = await execute(install, { online: true }).done
        if (result.exit !== 0)
          throw Error(
            'Dependency install failed (' +
              install.join(' ') +
              '). Check the system package manager, lockfile and registry access. ' +
              result.output.slice(-400),
          )
      }
    return {
      dir,
      execute,
      plan,
      close,
      cleanupWith(fn) {
        bridge = fn
      },
    }
  } catch (e) {
    await close()
    throw e
  }
}

export async function nativeTests(options) {
  const start = Date.now()
  const box = await workspace(options)
  try {
    const { tree, command } = options
    const { exit, output } = await box.execute(['sh', '-c', command]).done
    if ([126, 127, 137].includes(exit))
      throw Error('Check the native test command and installed dependencies. ' + output.slice(-300))
    return {
      tree,
      command,
      image: 'Native Linux',
      exit,
      output,
      at: Date.now(),
      duration: Date.now() - start,
    }
  } finally {
    await box.close()
  }
}

export async function startNative({ repo, tree, config, policy, signal, port, onExit }) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 180000).unref()
  const timeout = controller.signal
  const startup = AbortSignal.any([timeout, ...(signal ? [signal] : [])])
  let box
  try {
    box = await workspace({ repo, tree, policy, signal: startup })
    const command = config.command?.trim() || box.plan.command
    if (!command)
      throw Error('No app start script detected. Set the start command in Settings → Previews.')
    const loaded = Date.now()
    const agent = new Agent({ keepAlive: true, maxSockets: 8 })
    const pending = []
    const listener = createServer((socket) => {
      const request = pending.shift()
      if (!request) return socket.destroy()
      request(null, socket)
    })
    box.cleanupWith(() => {
      if (listener.listening) listener.close()
      for (const cb of pending.splice(0)) cb(Error('Preview stopped.'))
      agent.destroy()
    })
    await mkdir(join(box.dir, 'gateway'))
    startup.throwIfAborted()
    listener.listen(join(box.dir, 'gateway', 'control'))
    await once(listener, 'listening')
    const { child, done } = box.execute(['node', '/bridge.cjs', command], { port })
    const ready = once(child.stdout, 'data', { signal: startup })
    await Promise.race([
      ready,
      done.then(({ output }) => {
        throw Error(
          'Preview exited. Check the start command and port in Settings. ' + output.slice(-400),
        )
      }),
    ])
    startup.throwIfAborted()
    agent.createConnection = (_, cb) => {
      if (child.stdin.destroyed || !listener.listening) {
        queueMicrotask(() => cb(Error('Preview stopped.')))
        return
      }
      pending.push(cb)
      child.stdin.write('c')
    }
    done.then(onExit, onExit).catch(() => {})
    return {
      agent,
      loaded,
      close: box.close,
      framework: config.command?.trim() ? 'Custom command' : box.plan.framework,
    }
  } catch (e) {
    await box?.close()
    if (timeout.aborted)
      throw Error('Preview start timed out. Check the start command, port and dependencies.')
    throw e
  } finally {
    clearTimeout(timer)
  }
}
