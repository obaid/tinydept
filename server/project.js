import { reconcileLearning } from './learning.js'
import { execFile } from 'node:child_process'
import { reconcileKnowledge } from './knowledge.js'
import { currentVersion, releases } from './releases.js'
import { nativeServer } from './deployment.js'
import { promisify } from 'node:util'
import { randomUUID } from 'node:crypto'
import { basename, join } from 'node:path'
import {
  existsSync,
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
import { roster, plannedConfig } from './blueprint-draft.js'
import { inspect } from './runner.js'
import { current, legacy, safe } from './project-folder.js'
import { loopPreview } from './stages.js'
import { blueprints, configuredAgents } from '../src/blueprints.js'
export { initFolder } from './project-folder.js'
const exec = promisify(execFile)
// The original file remains the default. Only registered factories are loaded.
// A checkout containing extra YAML files must never enable a new factory.
function repoFile(root, secondary) {
  const folder = join(root, current)
  safe(folder, 'isDirectory')
  if (!secondary) return join(folder, 'factory.yaml')
  const dir = join(folder, 'factories')
  safe(dir, 'isDirectory')
  return join(dir, z.uuid().parse(secondary) + '.yaml')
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
async function checkTools(root) {
  const [login, docker] = await Promise.all([
    cmd(root, 'gh', 'api', '--hostname', 'github.com', 'user', '--jq', '.login').catch(() => ''),
    nativeServer()
      ? ''
      : cmd(
          root,
          'docker',
          'image',
          'inspect',
          process.env.FOUNDRY_WORKER_IMAGE || 'foundry-worker:1',
          '--format',
          '{{.Id}}',
        ).catch(() => ''),
  ])
  return { login: /^[a-zA-Z0-9-]{1,39}$/.test(login) ? login : '', docker: !!docker }
}
export async function discover(root) {
  const git = (...args) => cmd(root, 'git', ...args).catch(() => '')
  const [head, branch, { login, docker }, info, changes] = await Promise.all([
    git('rev-parse', '--verify', 'HEAD'),
    git('branch', '--show-current'),
    checkTools(root),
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
  const seen = new Set()
  for (const d of ['.agents/skills', '.claude/skills', current + '/skills', legacy + '/skills']) {
    const dir = join(root, d)
    if (!existsSync(dir)) continue
    const actual = realpathSync(dir)
    if (!actual.startsWith(root + '/') || seen.has(actual)) continue
    seen.add(actual)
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
function load(root, secondary) {
  const path = repoFile(root, secondary)
  const stat = safe(path, 'isFile')
  if (!stat) return
  if (stat.size > 650000) throw Error('Factory definition too large.')
  const text = readFileSync(path, 'utf8')
  const value = definition.parse(parse(text, { maxAliasCount: 0 }))
  return { value, text }
}
function write(root, value, previous, secondary) {
  const file = repoFile(root, secondary)
  if (load(root, secondary)?.text !== previous)
    throw Error(basename(file) + ' changed on disk. Restart Tiny Dept. before saving.')
  if (secondary) mkdirSync(join(root, current, 'factories'), { recursive: true })
  const temp = file + '.' + randomUUID()
  const text = stringify(definition.parse(value), { lineWidth: 105 })
  if (Buffer.byteLength(text) > 650000) throw Error('Factory definition too large.')
  writeFileSync(temp, text, { flag: 'wx' })
  renameSync(temp, file)
  return text
}
export async function projectMode(app, db, root, updateState) {
  if (!root) return null
  const info = await discover(root)
  let shared = load(root)
  const definitions = new Map()
  // SQLite row order can change after a save. Never infer which blueprint
  // owns old runs from the most recently written row.
  const primary = () => db.factories.find((f) => !f.secondary)
  if (db.factories.length && db.factories.filter((f) => !f.secondary).length !== 1)
    throw Error('Expected one original project factory. Check the project database.')
  db.factories.sort((a, b) => Number(!!a.secondary) - Number(!!b.secondary))
  function checkName(name, id) {
    if (db.factories.some((f) => f.id !== id && f.name.toLowerCase() === name.toLowerCase()))
      throw Error('Choose a unique factory name for this project.')
  }
  for (const existing of db.factories) {
    let source = shared
    if (existing.secondary) {
      // One missing or invalid sibling must not take the whole project offline
      // or silently start jobs against an out-of-date configuration.
      try {
        source = load(root, existing.id)
        if (!source) throw Error('Missing definition')
      } catch {
        existing.definitionError =
          'Restore .tinydept/factories/' +
          existing.id +
          '.yaml and restart Tiny Dept. before resuming this factory.'
        existing.factoryState = 'paused'
        db.save(existing)
        continue
      }
      delete existing.definitionError
    }
    if (!source) throw Error('Restore .tinydept/factory.yaml to reopen this project.')
    if (!info.head) throw Error('Restore the project Git checkout first.')
    definitions.set(existing.id, source)
    const { config, name, delivery } = source.value
    if (
      JSON.stringify(config) !== JSON.stringify(existing.config) ||
      name !== existing.name ||
      delivery !== existing.deliveryMode
    ) {
      existing.version = (existing.version || 0) + 1
    }
    reconcileKnowledge(existing, config)
    reconcileLearning(existing, config)
    Object.assign(existing, { repo: root, github: info.github, config, name, deliveryMode: delivery })
    db.save(existing)
  }
  const summary = () => ({
    ...info,
    configured: !!db.factories.length,
    primaryId: primary()?.id,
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
    if (nativeServer()) throw Error('This service uses native agents. Runner selection is locked.')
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
          const agents = roster.parse(body.agents)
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
        if (body.designed === true) {
          if (template !== 'minimal') throw Error('Select a custom pipeline to review the draft.')
          Object.assign(c, plannedConfig(body))
        }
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
        if (
          !editable &&
          info.scripts.includes('test') &&
          (nativeServer() ? body.verification === true : body.verification !== false)
        )
          c.verification = {
            command: 'npm test',
            cycles: 2,
            browser: body.browser === true,
            ...(body.browser === true ? { responsive: true } : {}),
          }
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
      definitions.set(f.id, shared)
      db.factories.push(f)
      res.json({ id: f.id })
    } finally {
      settingUp = false
    }
  })
  return {
    ...info,
    summary,
    primary,
    add(f) {
      if (!primary() || f.repo !== root || f.workspace !== 'default')
        throw Error('Finish setup and use this project checkout.')
      checkName(f.name)
      const value = definition.parse({ version: 1, name: f.name, config: f.config, delivery: 'patch' })
      const text = write(root, value, undefined, f.id)
      definitions.set(f.id, { value, text })
      f.secondary = true
      f.deliveryMode = value.delivery
    },
    async refreshTools() {
      Object.assign(info, await checkTools(root))
      return info.login
    },
    update(f, name, config, delivery = f.deliveryMode) {
      const value = definition.parse({ version: 1, name, config, delivery })
      checkName(value.name, f.id)
      const source = definitions.get(f.id)
      if (!source) throw Error(f.definitionError || 'Missing factory definition.')
      const updated = { value, text: write(root, value, source.text, f.secondary ? f.id : undefined) }
      definitions.set(f.id, updated)
      if (!f.secondary) shared = updated
      f.deliveryMode = value.delivery
    },
  }
}
