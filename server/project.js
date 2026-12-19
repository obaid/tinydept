import { execFile, execFileSync } from 'node:child_process'
import { currentVersion, releases } from './releases.js'
import { promisify } from 'node:util'
import { randomUUID } from 'node:crypto'
import { basename, join } from 'node:path'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  renameSync,
  realpathSync,
} from 'node:fs'
import { parse, stringify } from 'yaml'
import { z } from 'zod'
import { config, cli, defaults, builtins, nonempty } from './schema.js'
import { inspect } from './runner.js'
import { loopPreview } from './stages.js'
import { blueprints, configuredAgents } from '../src/blueprints.js'
const exec = promisify(execFile)
const repoFile = (root) => join(root, '.factory', 'factory.yaml')
const safe = (path, kind) => {
  const stat = lstatSync(path, { throwIfNoEntry: false })
  if (stat && (!stat[kind]() || stat.isSymbolicLink()))
    throw Error('Expected a regular file or directory at ' + path)
  return stat
}
export function initFolder(root) {
  const folder = join(root, '.factory'),
    local = join(folder, '.local'),
    ignore = join(folder, '.gitignore')
  if (!safe(folder, 'isDirectory')) mkdirSync(folder, { mode: 0o700 })
  safe(local, 'isDirectory')
  safe(repoFile(root), 'isFile')
  if (existsSync(join(root, '.git'))) {
    const out = execFileSync('git', ['ls-files', '--', '.factory/.local'], { cwd: root })
    if (out.length) throw Error('Remove .factory/.local from Git tracking before starting.')
  }
  const prev = safe(ignore, 'isFile') ? readFileSync(ignore, 'utf8') : ''
  if (prev.trimEnd().split(/\r?\n/).at(-1) !== '/.local/')
    writeFileSync(ignore, prev + (prev && !prev.endsWith('\n') ? '\n' : '') + '/.local/\n')
  if (!existsSync(local)) mkdirSync(local, { mode: 0o700 })
  for (const n of ['instance.json', 'foundry.sqlite', 'foundry.sqlite-journal'])
    safe(join(local, n), 'isFile')
}
async function cmd(cwd, exe, ...args) {
  return (
    await exec(exe, args, {
      cwd,
      timeout: 9000,
      maxBuffer: 65536,
      env: { ...process.env, GH_PROMPT_DISABLED: '1', GIT_TERMINAL_PROMPT: '0' },
    })
  ).stdout.trim()
}
function data(root, file) {
  const path = join(root, file)
  try {
    const stat = safe(path, 'isFile')
    if (stat && stat.size < 500000 && realpathSync(path).startsWith(root + '/'))
      return JSON.parse(readFileSync(path, 'utf8'))
  } catch {}
  return {}
}
export async function discover(root) {
  const git = (...args) => cmd(root, 'git', ...args).catch(() => '')
  const [head, branch, login, docker, info, changes] = await Promise.all([
    git('rev-parse', '--verify', 'HEAD'),
    git('branch', '--show-current'),
    cmd(root, 'gh', 'api', 'user', '--jq', '.login').catch(() => ''),
    cmd(
      root,
      'docker',
      'image',
      'inspect',
      process.env.FOUNDRY_WORKER_IMAGE || 'foundry-worker:1',
      '--format',
      '{{.Id}}',
    ).catch(() => ''),
    inspect(root).catch(() => ({})),
    git('status', '--porcelain', '--untracked-files=no'),
  ])
  const pkg = data(root, 'package.json')
  const stack = pkg.dependencies?.next
    ? 'Next.js'
    : pkg.dependencies?.react
      ? 'React'
      : existsSync(join(root, 'package.json'))
        ? 'Node.js'
        : existsSync(join(root, 'pyproject.toml'))
          ? 'Python'
          : existsSync(join(root, 'go.mod'))
            ? 'Go'
            : 'Git'
  const docs = ['AGENTS.md', 'CLAUDE.md'].filter((n) => existsSync(join(root, n)))
  const skills = []
  for (const d of ['.agents/skills', '.claude/skills', '.factory/skills']) {
    const dir = join(root, d)
    if (!existsSync(dir) || !realpathSync(dir).startsWith(root + '/')) continue
    for (const e of readdirSync(dir, { withFileTypes: true }).slice(0, 60)) {
      const path = join(d, e.name, 'SKILL.md')
      if (e.isDirectory() && existsSync(join(root, path))) skills.push(path)
    }
  }
  const mcp = Object.keys(data(root, '.mcp.json').mcpServers || {}).slice(0, 20)
  return {
    root,
    name: basename(root).slice(0, 42),
    head,
    branch,
    login,
    github: info.github,
    docker: !!docker,
    dirty: !!changes,
    git: existsSync(join(root, '.git')),
    stack,
    docs,
    skills,
    mcp,
    scripts: ['check', 'test', 'lint', 'build'].filter((k) => typeof pkg.scripts?.[k] === 'string'),
  }
}
const definition = z.object({
  version: z.literal(1),
  name: nonempty.max(42),
  delivery: z.enum(['patch', 'draft']),
  config,
})
function load(root) {
  const path = repoFile(root)
  const stat = safe(path, 'isFile')
  if (!stat) return
  if (stat.size > 650000) throw Error('Factory definition too large.')
  const text = readFileSync(path, 'utf8')
  const value = definition.parse(parse(text, { maxAliasCount: 0 }))
  return { value, text }
}
function write(root, value, previous) {
  if (load(root)?.text !== previous)
    throw Error('factory.yaml changed on disk. Restart Tiny Dept. before saving.')
  const file = repoFile(root),
    temp = file + '.' + randomUUID()
  const text = stringify(definition.parse(value), { lineWidth: 105 })
  writeFileSync(temp, text, { flag: 'wx' })
  renameSync(temp, file)
  return text
}
export async function projectMode(app, db, root, updateState) {
  if (!root) return null
  const info = await discover(root)
  let shared = load(root)
  const existing = db.factories[0]
  if (existing) {
    if (!shared) throw Error('Restore .factory/factory.yaml to reopen this project.')
    if (!info.head) throw Error('Restore the project Git checkout first.')
    const { config, name, delivery } = shared.value
    if (
      JSON.stringify(config) !== JSON.stringify(existing.config) ||
      name !== existing.name ||
      delivery !== existing.deliveryMode
    ) {
      existing.version = (existing.version || 0) + 1
    }
    Object.assign(existing, { repo: root, github: info.github, config, name, deliveryMode: delivery })
    db.save(existing)
  }
  const summary = () => ({
    ...info,
    configured: !!db.factories.length,
    shared: shared && {
      ...loopPreview(shared.value),
      skills: shared.value.config.skills.map((s) => s.name),
      tools: [
        ...shared.value.config.tools.map((t) => t.name),
        ...shared.value.config.mcp.map((t) => t.tool),
      ],
      delivery: shared.value.delivery,
      stages: shared.value.config.agents.filter((a) => a.enabled).map((a) => a.stage),
      providers: [...new Set(shared.value.config.agents.map((a) => a.cli))],
    },
  })
  app.get('/api/project/identity', (req, res) =>
    res.json({
      root,
      id: process.env.FOUNDRY_INSTANCE,
      version: currentVersion,
      latest: releases.state().latest,
      update: updateState?.(req.actor),
    }),
  )
  app.post('/api/project/runner', (req, res) => {
    if (!req.actor.owner || db.factories.length)
      throw Error('Runner selection is only available during setup.')
    const isolated = z.boolean().parse(req.body.isolated)
    if (!isolated && (db.resources.has('owner') || process.env.FOUNDRY_ACCOUNTS))
      throw Error('This workspace requires Docker.')
    db.store({ ...db.resources.get('default'), isolated, separate: isolated })
    res.json({ ok: true })
  })
  let settingUp = false
  app.post('/api/project/setup', async (req, res) => {
    if (!req.actor.owner || db.factories.length || settingUp) throw Error('Project setup unavailable.')
    settingUp = true
    try {
      const body = req.body
      if (!info.head) {
        if (!body.initialize) throw Error('Create a first commit or choose Initialize Git.')
        if (!existsSync(join(root, '.git'))) await cmd(root, 'git', 'init', '-b', 'main')
        if (!(await cmd(root, 'git', 'rev-parse', '--verify', 'HEAD').catch(() => ''))) {
          await cmd(
            root,
            'git',
            '-c',
            'core.hooksPath=/dev/null',
            'commit',
            '--only',
            '--allow-empty',
            '-m',
            'Initialize repository',
          )
        }
        Object.assign(info, await discover(root))
      }
      const meta = await inspect(root)
      if (meta.repo !== root) throw Error('Repository root changed. Restart Tiny Dept.')
      let value = shared?.value
      if (!value) {
        const template = z.enum(builtins.map((t) => t.id)).parse(body.template)
        const c = defaults(cli.parse(body.cli), template)
        const editable = template === 'minimal' || blueprints.some((b) => b.id === template)
        if (editable && body.agents !== undefined) {
          const agents = z
            .array(
              z
                .object({
                  stage: nonempty.max(48),
                  name: nonempty.max(50),
                  instructions: nonempty.max(8000),
                  gate: z.boolean(),
                  write: z.boolean(),
                  reviewer: z.boolean(),
                })
                .strict(),
            )
            .min(1)
            .max(24)
            .parse(body.agents)
          c.agents = configuredAgents(
            agents,
            body.cli,
            body.reviewCli ? cli.parse(body.reviewCli) : undefined,
          )
        } else if (template === 'minimal' && body.firstStage) {
          const first = z
            .object({
              stage: nonempty.max(48),
              name: nonempty.max(50),
              instructions: nonempty.max(8000),
              gate: z.boolean(),
            })
            .strict()
            .parse(body.firstStage)
          Object.assign(c.agents[0], first)
        }
        if (!editable && body.reviewCli)
          for (const a of c.agents)
            if (['Verify', 'Review', 'Accessibility'].includes(a.stage))
              a.cli = cli.parse(body.reviewCli)
        if (body.tools === false) c.tools = []
        if (body.instructions && info.docs.length)
          c.context += '\nRead the project guidelines in ' + info.docs.join(' and ') + '.'
        for (const file of z
          .array(z.string())
          .max(10)
          .parse(body.skills || [])) {
          if (!info.skills.includes(file)) throw Error('Unrecognized skill.')
          const path = join(root, file)
          if (!realpathSync(path).startsWith(root + '/') || safe(path, 'isFile')?.size > 32000)
            throw Error('Check the selected skill file.')
          c.skills.push({
            name: file.split('/').at(-2),
            instructions: readFileSync(path, 'utf8').trim().slice(0, 6000),
            stages: c.agents.filter((a) => a.write).map((a) => a.stage),
          })
        }
        if (!editable) {
          c.agents[1].gate = z.boolean().parse(body.spec)
          c.agents[3].gate = z.boolean().parse(body.review)
        }
        if (!editable && info.scripts.includes('test') && body.verification !== false)
          c.verification = { command: 'npm test', cycles: 2, browser: false }
        value = definition.parse({ version: 1, config: c, name: body.name, delivery: body.delivery })
        shared = { value, text: write(root, value, undefined) }
      } else if (load(root)?.text !== shared.text)
        throw Error('Project definition changed. Restart setup.')
      const f = {
        ...meta,
        id: randomUUID(),
        name: value.name,
        config: value.config,
        deliveryMode: value.delivery,
        workspace: 'default',
        sequence: 0,
        automations: [],
        runs: [],
      }
      db.save(f)
      db.factories.push(f)
      res.json({ id: f.id })
    } finally {
      settingUp = false
    }
  })
  return {
    ...info,
    summary,
    update(f, name, config, delivery = f.deliveryMode) {
      const value = definition.parse({ version: 1, name, config, delivery })
      shared = { value, text: write(root, value, shared.text) }
      f.deliveryMode = value.delivery
    },
  }
}
