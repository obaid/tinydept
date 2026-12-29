#!/usr/bin/env node
import { spawn, execFileSync } from 'node:child_process'
import { join, delimiter, basename, resolve } from 'node:path'
import { readFileSync, realpathSync, existsSync, writeFileSync, unlinkSync, lstatSync } from 'node:fs'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { parseArgs } from 'node:util'
import { currentVersion, reopenMessage } from '../server/releases.js'
import { current, initFolder, projectFolder } from '../server/project-folder.js'
import { deployment, controlRequest, serverConfig, configureRunner } from '../server/deployment.js'

process.umask(0o077)
const pkg = fileURLToPath(new URL('../', import.meta.url))
// npm exec prepends repository-local bins. Discover trusted user CLIs instead.
process.env.PATH = process.env.PATH.split(delimiter)
  .filter((d) => d.startsWith('/') && !d.endsWith('/node_modules/.bin'))
  .join(delimiter)
function show(url) {
  const [cmd, ...args] =
    process.platform === 'darwin'
      ? ['open']
      : process.platform === 'win32'
        ? ['explorer.exe']
        : ['xdg-open']
  const child = spawn(cmd, [...args, url], { detached: true, stdio: 'ignore' })
  child.once('error', () => console.log('Open the address above in your browser.'))
  child.unref()
}
async function choosePort(port) {
  const s = createServer()
  return new Promise((ok, fail) => {
    s.once('error', fail)
    s.listen(port, '127.0.0.1', () => {
      const selected = s.address().port
      s.close(() => ok(selected))
    })
  })
}
function factoryRoot(checkout) {
  if (!existsSync(join(checkout, '.git'))) return checkout
  // Git lists the main checkout first. A bare repository has no main checkout.
  // NUL separators preserve spaces and non-ASCII paths without Git's quoting.
  const records = execFileSync('git', ['worktree', 'list', '--porcelain', '-z'], {
    cwd: checkout,
    encoding: 'utf8',
  }).split('\0\0')
  const [first, ...fields] = records[0].split('\0')
  if (!first.startsWith('worktree ') || fields.includes('bare')) return checkout
  const main = first.slice('worktree '.length)
  if (main === checkout || !records.some((r) => r.startsWith('worktree ' + checkout + '\0')))
    return checkout
  // A committed blueprint alone doesn't mean this clone has a local factory.
  const folder = projectFolder(main)
  if (
    !existsSync(join(folder, '.local/foundry.sqlite')) ||
    !(existsSync(join(folder, 'factory.yaml')) || existsSync(join(main, current, 'factory.yaml')))
  )
    return checkout
  return realpathSync(main)
}

// A link to a pre-0.3.2 checkout can make npm skip the registry before
// this program even starts. An explicit @latest can still run doctor.
function checkLegacyLink(root) {
  const modules = join(root, 'node_modules')
  const legacy = join(modules, 'dev-factory')
  if (existsSync(join(modules, '.bin/tinydept'))) return
  try {
    if (!lstatSync(legacy).isSymbolicLink()) return
    const file = join(legacy, 'package.json')
    const stat = lstatSync(file)
    if (!stat.isFile() || stat.size > 500000) return
    const pkg = JSON.parse(readFileSync(file, 'utf8'))
    if (pkg.name === 'tinydept' && pkg.bin?.tinydept)
      console.log(
        'Launcher · An old dev-factory link can block npx tinydept. ' +
          'Update the linked source checkout or run npx tinydept@latest.',
      )
  } catch {
    // Missing or unreadable dependency metadata should not prevent other checks.
  }
}

async function main() {
  const {
    positionals: [command = 'start', ...words],
    values: opts,
  } = parseArgs({
    allowPositionals: true,
    options: {
      factory: { type: 'string' },
      follow: { type: 'boolean', short: 'f' },
      'no-open': { type: 'boolean' },
      port: { type: 'string' },
      origin: { type: 'string' },
      ssh: { type: 'boolean' },
      foreground: { type: 'boolean' },
      native: { type: 'boolean' },
      pair: { type: 'boolean' },
      check: { type: 'boolean' },
      'install-deps': { type: 'boolean' },
      'enable-linger': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  })
  if (opts.version) return console.log(currentVersion)
  if (opts.help || command === 'help')
    return console.log(`Tiny Dept. · Project dashboard

  npx tinydept [init] [--no-open] [--port 4174]
  npx tinydept team               Open a separate multi-factory dashboard on this machine
  npx tinydept deploy             Install a private Linux service in this checkout
  npx tinydept deploy --pair      Install a new service with private browser setup
  npx tinydept deploy --native --pair  Owner-only service with host CLIs, no Docker required
  npx tinydept deploy pair        Open a 10-minute pairing window on a running service
  npx tinydept deploy approve CODE    Approve the browser code supplied by the owner
  npx tinydept deploy cancel-pair     Cancel pending browser approvals
  npx tinydept deploy --check     Check Docker and systemd without installing
  npx tinydept deploy [--port 4173] [--origin https://factory.example.com | --ssh]
  npx tinydept deploy --foreground    Run with authentication without systemd
  npx tinydept deploy list | status | logs | stop | start | restart | reset-owner
  npx tinydept doctor
  npx tinydept mcp                Project MCP server over stdio
  npx tinydept status [--factory <name-or-id>]
  npx tinydept run "Describe a task"
  npx tinydept logs [run number] [--follow]
  npx tinydept worktrees
  npx tinydept build-worker       Build the Docker agent image
  npx tinydept install-browser [--native] [--install-deps]    Prepare and test preview tools

Start from a trusted folder. Uses .tinydept/factory.yaml and private .tinydept/.local/.
Starting a stopped legacy project moves .factory to .tinydept and keeps a compatibility link.
Linked worktrees use the main checkout's existing factory and run history.
Use --factory <name-or-id> with run, status, logs or mcp. Defaults to the original factory.
Keep the dashboard running for run, status, logs and mcp. Ctrl+C stops the server.
Agent setup: https://tinydept.dev/docs/agent-setup · Plain text: https://tinydept.dev/llms.txt`)
  if (command === 'build-worker') {
    execFileSync('docker', ['build', '-t', 'foundry-worker:1', join(pkg, 'worker')], {
      stdio: 'inherit',
    })
    return
  }
  if (
    ![
      'install-browser',
      'team',
      'deploy',
      'init',
      'start',
      'doctor',
      'run',
      'status',
      'mcp',
      'logs',
      'worktrees',
    ].includes(command)
  )
    throw Error('Unknown command. Try npx tinydept --help.')
  if (
    command !== 'deploy' &&
    ['origin', 'ssh', 'foreground', 'native', 'pair', 'check', 'install-deps', 'enable-linger'].some(
      (k) => k in opts && !(command === 'install-browser' && ['native', 'install-deps'].includes(k)),
    )
  )
    throw Error('These server options require npx tinydept deploy.')
  if (opts.port && (!/^\d+$/.test(opts.port) || +opts.port < 1 || +opts.port > 65535))
    throw Error('Invalid port.')
  if (command === 'team') {
    if (words.length || opts.follow) throw Error('Use tinydept team [--port 4174] [--no-open].')
    if (process.env.TINYDEPT_SERVER_DIR || process.env.FOUNDRY_PROJECT || process.env.FOUNDRY_SUPERVISED)
      throw Error('Start team mode outside an existing runner process.')
    const port = await choosePort(opts.port ? Number(opts.port) : 4174)
    process.env.PORT = String(port)
    console.log('Tiny Dept. v' + currentVersion + ' · Team server · Ctrl+C to stop')
    const { server } = await import('../server/index.js')
    if (!opts['no-open']) {
      const launch = () => show('http://127.0.0.1:' + port + '/')
      if (server.listening) launch()
      else server.once('listening', launch)
    }
    return
  }
  let root = realpathSync(process.cwd())
  try {
    root = realpathSync(
      execFileSync('git', ['rev-parse', '--show-toplevel'], {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trimEnd(),
    )
  } catch (e) {
    if (e.code === 'ENOENT') throw Error('Install Git to use Tiny Dept.')
  }
  if (command === 'worktrees') {
    return process.stdout.write(execFileSync('git', ['worktree', 'list'], { cwd: root }))
  }
  const checkout = root
  root = factoryRoot(checkout)
  if (root !== checkout) {
    if (command !== 'mcp') console.log('Linked worktree · Using the main project factory at ' + root)
    process.chdir(root)
  }
  const folder = projectFolder(root)
  const marker = join(folder, '.local', 'instance.json')
  process.env.FOUNDRY_PROJECT = root
  process.env.FOUNDRY_HOME = join(root, current, '.local')
  const paths = deployment(root)
  const managed = serverConfig(paths, root)
  if (command === 'install-browser') {
    const { preparePreviews } = await import('../server/browser-setup.js')
    const native = opts.native || managed?.native || false
    if (!(await preparePreviews({ native, installDeps: opts['install-deps'] })))
      throw Error('Preview tools incomplete. Check the messages above.')
    return
  }
  let servicePort
  if (command === 'deploy') {
    const { deploy } = await import('../server/deploy.js')
    servicePort = await deploy({ root, pkg, marker, opts, words, choosePort })
    if (!servicePort) return
    opts['no-open'] = true
    opts.port = String(servicePort)
  }
  if (command === 'doctor') {
    if (managed) configureRunner(paths, managed)
    const { enableTools } = await import('../server/cli-install.js')
    enableTools()
    const { discover } = await import('../server/project.js')
    const { runnerStatus } = await import('../server/cli.js')
    const [info, runners] = await Promise.all([
      discover(root),
      runnerStatus(false, managed && !managed.native ? 'default' : undefined),
    ])
    console.log(
      'Tiny Dept. · ' +
        root +
        '\nProject files · ' +
        folder +
        (basename(folder) === current ? '' : ' (moves to .tinydept on the next cold start)') +
        '\nGit · ' +
        (info.branch || info.head || 'No commit') +
        '\nGitHub · ' +
        (info.github || 'No GitHub remote') +
        ' · ' +
        (info.login || 'Open CLI sign-ins to connect GitHub') +
        (managed?.native
          ? '\nAgents · Native · owner only'
          : '\nDocker · ' + (info.docker ? 'Worker ready' : 'Worker unavailable')),
    )
    if (managed) {
      const { preparePreviews } = await import('../server/browser-setup.js')
      await preparePreviews({ check: true, managed: true, native: managed.native })
    }
    for (const r of Object.values(runners)) console.log(r.name + ' · ' + r.message)
    checkLegacyLink(checkout)
    return
  }
  const action = ['run', 'status', 'mcp', 'logs'].includes(command)
  let address, identity
  const request = async (path, body) => {
    if (managed) return controlRequest(paths.socket, path, body)
    const res = await fetch(address + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'X-Foundry': '1', 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    })
    const result = await res.json()
    if (!res.ok) throw Error(result.error || 'Request failed.')
    return result
  }
  if (managed && !servicePort) {
    identity = await request('project/identity').catch(() => null)
    if (!identity || identity.root !== root)
      throw Error(
        'This is a self-hosted project. Use npx tinydept deploy ' +
          (managed.service ? 'start' : '--foreground') +
          '.',
      )
    address = managed.origin || 'http://127.0.0.1:' + managed.port
    opts['no-open'] = true
  } else if (!servicePort && existsSync(marker)) {
    const saved = JSON.parse(readFileSync(marker, 'utf8'))
    if (Number.isInteger(saved.port) && saved.port > 0 && saved.port < 65536) {
      address = 'http://127.0.0.1:' + saved.port
      try {
        identity = await request('project/identity')
      } catch {}
      if (!identity && !action) {
        const response = await fetch(address + '/api/project/identity', {
          headers: { 'X-Foundry': '1' },
          redirect: 'error',
          signal: AbortSignal.timeout(1500),
        }).catch(() => null)
        if (response?.status === 401)
          throw Error('This dashboard requires sign-in. Open ' + address + ' in your browser.')
      }
      if (!identity || identity.id !== saved.id || identity.root !== root) address = null
    }
  }
  if (action) {
    if (!address) throw Error('Start npx tinydept in this folder first.')
    const { list, project } = await request('factories')
    if (!list.length) throw Error('Finish setup in ' + address)
    const key = opts.factory
    if (key !== undefined && !project?.primaryId)
      throw Error('Restart Tiny Dept. with 0.13.0 or later before selecting a factory.')
    const chosen =
      key === undefined
        ? list[0]
        : list.find((f) => f.id === key) ||
          list.find((f) => f.name.toLowerCase() === key.trim().toLowerCase())
    if (!chosen) throw Error('Unknown factory. Choose ' + list.map((f) => f.name).join(', ') + '.')
    const { id } = chosen
    if (command === 'mcp') {
      const { serveProject } = await import('../server/factory-stdio.js')
      return serveProject(request, identity.id, key === undefined ? undefined : id)
    }
    const scope = chosen === list[0] ? '' : '?factory=' + id
    const f = await request(id)
    if (command === 'run') {
      if (!words.join(' ').trim()) throw Error('Provide a task in quotes.')
      const run = await request(id + '/runs', { prompt: words.join(' '), requestId: randomUUID() })
      console.log('Queued ' + run.id + ' · ' + address + '/runs/' + run.id + scope)
    } else if (command === 'logs') {
      const r = words.length ? f.runs.find((r) => String(r.number) === words[0]) : f.runs[0]
      if (!r) throw Error('No matching run.')
      let seen = 0
      do {
        const events = (await request(id + '/activity?run=' + r.id)).reverse()
        for (const e of events.slice(seen))
          console.log(
            new Date(e.at).toISOString(),
            [e.stage || 'Intake', e.agent].filter(Boolean).join(' · '),
            e.kind,
            e.text,
          )
        seen = events.length
        if (!opts.follow) break
        await new Promise((done) => setTimeout(done, 1200))
      } while (true)
    } else {
      console.log(f.name + ' · ' + address + scope)
      if (list.length > 1)
        console.log(
          'Factories · ' +
            list.map((item) => item.name + (item.id === id ? ' (selected)' : '')).join(' · '),
        )
      if (!f.runs.length) console.log('No runs yet.')
      for (const r of f.runs.slice(0, 15))
        console.log(
          '#' + r.number,
          r.questions?.length ? 'Needs answers' : r.status,
          [r.stages?.join(' + ') || r.stage, r.agentNames?.join(' + ')].filter(Boolean).join(' · '),
          r.title,
          r.blockers?.length
            ? 'Waiting for ' + r.blockers.map((b) => '#' + b.run).join(', ')
            : r.latest || '',
          r.worktree || '',
        )
    }
    return
  }
  if (address) {
    console.log(reopenMessage(address, identity))
    if (basename(folder) !== current)
      console.log(
        'Project files stay in .factory until you stop this dashboard and start Tiny Dept. again.',
      )
    if (!opts['no-open']) show(address)
    return
  }
  if (!existsSync(join(pkg, 'dist', 'index.html')))
    throw Error('Missing dashboard assets. Run npm run build in ' + pkg)
  const requestedPort = opts.port ? await choosePort(+opts.port) : 'auto'
  const readyFolder = initFolder(root)
  if (readyFolder !== folder)
    console.log('Moved .factory to .tinydept. Existing paths work through the .factory link.')
  const file = join(readyFolder, '.local', 'instance.json')
  process.env.PORT = String(requestedPort)
  const id = randomUUID()
  process.env.FOUNDRY_INSTANCE = id
  console.log('\nTiny Dept. v' + currentVersion + ' · ' + basename(root) + '\n' + root)
  const { supervise } = await import('../server/launcher.js')
  supervise({ pkg, version: currentVersion }, (project, port) => {
    // Updates and rollbacks reopen the same dashboard URL.
    process.env.PORT = String(port)
    writeFileSync(file, JSON.stringify({ port, id, pid: process.pid }), { mode: 0o600 })
    process.on('exit', () => {
      try {
        if (JSON.parse(readFileSync(file)).id === id) unlinkSync(file)
      } catch {}
    })
    console.log(
      'Git · ' +
        (project.branch || project.head || 'Setup required') +
        '   GitHub · ' +
        (project.github || 'Local only') +
        '   Account · ' +
        (project.login || 'Signed out'),
    )
    console.log(
      'Project files · .tinydept/   Stop · ' +
        (command === 'deploy' && words[0] === 'serve' ? 'npx tinydept deploy stop' : 'Ctrl+C'),
    )
    if (!opts['no-open']) show('http://127.0.0.1:' + port + '/')
  })
}
main().catch((e) => {
  console.error('Tiny Dept. · ' + e.message)
  process.exit(1)
})
