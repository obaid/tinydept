#!/usr/bin/env node
import { spawn, execFileSync } from 'node:child_process'
import { join, delimiter, basename, resolve } from 'node:path'
import { readFileSync, realpathSync, existsSync, writeFileSync, unlinkSync } from 'node:fs'
import { createServer } from 'node:net'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import { parseArgs } from 'node:util'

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
async function main() {
  const {
    positionals: [command = 'start', ...words],
    values: opts,
  } = parseArgs({
    allowPositionals: true,
    options: {
      follow: { type: 'boolean', short: 'f' },
      'no-open': { type: 'boolean' },
      port: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
    },
  })
  if (opts.version) return console.log(JSON.parse(readFileSync(join(pkg, 'package.json'))).version)
  if (opts.help || command === 'help')
    return console.log(`dev-factory · Project dashboard

  npx dev-factory [init] [--no-open] [--port 4174]
  npx dev-factory doctor
  npx dev-factory status
  npx dev-factory run "Describe a task"
  npx dev-factory logs [run number] [--follow]
  npx dev-factory worktrees

Start from a trusted folder. Uses .factory/factory.yaml and private .factory/.local/.
Keep the dashboard running for run, status and logs. Ctrl+C stops the server.`)
  if (!['init', 'start', 'doctor', 'run', 'status', 'logs', 'worktrees'].includes(command))
    throw Error('Unknown command. Try dev-factory --help.')
  if (opts.port && (!/^\d+$/.test(opts.port) || +opts.port < 1 || +opts.port > 65535))
    throw Error('Invalid port.')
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
    if (e.code === 'ENOENT') throw Error('Install Git to use dev-factory.')
  }
  if (command === 'worktrees') {
    return process.stdout.write(execFileSync('git', ['worktree', 'list'], { cwd: root }))
  }
  const local = join(root, '.factory', '.local')
  const file = join(local, 'instance.json')
  process.env.FOUNDRY_PROJECT = root
  process.env.FOUNDRY_HOME = local
  const { discover, initFolder } = await import('../server/project.js')
  if (command === 'doctor') {
    const { runnerStatus } = await import('../server/cli.js')
    const [info, runners] = await Promise.all([discover(root), runnerStatus()])
    console.log(
      'dev-factory · ' +
        root +
        '\nGit · ' +
        (info.branch || info.head || 'No commit') +
        '\nGitHub · ' +
        (info.github || 'No GitHub remote') +
        ' · ' +
        (info.login || 'Sign in with gh auth login') +
        '\nDocker · ' +
        (info.docker ? 'Worker ready' : 'Worker unavailable'),
    )
    for (const r of Object.values(runners)) console.log(r.name + ' · ' + r.message)
    return
  }
  const action = ['run', 'status', 'logs'].includes(command)
  if (!action) initFolder(root)
  let address, identity
  const request = async (path, body) => {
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
  if (existsSync(file)) {
    const saved = JSON.parse(readFileSync(file, 'utf8'))
    if (Number.isInteger(saved.port) && saved.port > 0 && saved.port < 65536) {
      address = 'http://127.0.0.1:' + saved.port
      try {
        identity = await request('project/identity')
      } catch {}
      if (!identity || identity.id !== saved.id || identity.root !== root) address = null
    }
  }
  if (action) {
    if (!address) throw Error('Start npx dev-factory in this folder first.')
    const { list } = await request('factories')
    if (!list.length) throw Error('Finish setup in ' + address)
    const { id } = list[0],
      f = await request(id)
    if (command === 'run') {
      if (!words.join(' ').trim()) throw Error('Provide a task in quotes.')
      const run = await request(id + '/runs', { prompt: words.join(' '), requestId: randomUUID() })
      console.log('Queued ' + run.id + ' · ' + address + '/runs/' + run.id)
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
      console.log(f.name + ' · ' + address)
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
    console.log('Already running · ' + address)
    if (!opts['no-open']) show(address)
    return
  }
  if (!existsSync(join(pkg, 'dist', 'index.html')))
    throw Error('Missing dashboard assets. Run npm run build in ' + pkg)
  const port = opts.port
    ? await choosePort(+opts.port)
    : await choosePort(4173).catch((e) => {
        if (e.code !== 'EADDRINUSE') throw e
        return choosePort(0)
      })
  process.env.PORT = String(port)
  const id = randomUUID()
  process.env.FOUNDRY_INSTANCE = id
  console.log('\ndev-factory · ' + basename(root) + '\n' + root)
  const { server, project } = await import('../server/index.js')
  const ready = () => {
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
    console.log('Project files · .factory/   Stop · Ctrl+C')
    if (!opts['no-open']) show('http://127.0.0.1:' + port + '/')
  }
  if (server.listening) ready()
  else server.once('listening', ready)
}
main().catch((e) => {
  console.error('dev-factory · ' + e.message)
  process.exit(1)
})
