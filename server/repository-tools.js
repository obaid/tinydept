import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { join } from 'node:path'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { z } from 'zod'
import { accessFor, permittedPath } from './knowledge.js'
const exec = promisify(execFile)
const file = z.string().refine(permittedPath)
const key = z.string().max(31)
const definitions = {
  repo_list: [
    'List accessible tracked files. Optional path prefix and offset for pagination.',
    {
      repo: key,
      prefix: z.string().max(350).optional(),
      offset: z.number().int().nonnegative().optional(),
    },
  ],
  repo_read: [
    'Read a UTF-8 file by exact path. Optional character offset for long files.',
    { repo: key, path: file, offset: z.number().int().nonnegative().optional() },
  ],
  repo_write: [
    'Create or replace a UTF-8 file in a writable repo for this stage. Send the complete file.',
    { repo: key, path: file, text: z.string().max(48000) },
  ],
  repo_delete: ['Remove a tracked text file from this stage’s patch.', { repo: key, path: file }],
}
// Validate separately from the MCP JSON schema (the latter cannot express path rules).
const validators = new Map(
  Object.entries(definitions).map(([k, [, fields]]) => [k, z.strictObject(fields)]),
)
const invoke = async (path, args, env = {}, encoding = 'utf8') =>
  (
    await exec(
      'git',
      ['-C', path, '-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', ...args],
      {
        maxBuffer: 10 * 1024 * 1024,
        timeout: 30000,
        encoding,
        env: { ...process.env, ...env, GIT_NO_REPLACE_OBJECTS: '1' },
      },
    )
  ).stdout
const textFile = async (path, oid) => {
  const size = Number(await invoke(path, ['cat-file', '-s', oid]))
  if (size > 512000) throw Error('File exceeds 512 KB.')
  const data = await invoke(path, ['cat-file', 'blob', oid], {}, 'buffer')
  if (data.includes(0)) throw Error('Binary file.')
  return new TextDecoder('utf-8', { fatal: true }).decode(data)
}
async function manifest(root, tree) {
  const files = new Map()
  const hidden = new Set()
  const raw = await invoke(root, ['ls-tree', '-rz', tree])
  for (const line of raw.split('\0')) {
    const m = line.match(/^(100644|100755) blob ([0-9a-f]{40,64})\t(.+)$/)
    if (m && permittedPath(m[3])) files.set(m[3], { mode: m[1], oid: m[2] })
    else if (line)
      hidden.add(
        line
          .slice(line.indexOf('\t') + 1)
          .normalize()
          .toLowerCase(),
      )
  }
  return { files, hidden }
}
export async function loadNotes(r, primary) {
  if (!r.knowledge) return
  const loaded = []
  const manifests = new Map()
  for (const n of r.knowledge.notes) {
    if (!n.file) {
      loaded.push(n)
      continue
    }
    const source =
      n.repo === 'primary'
        ? { worktree: primary, base: r.base }
        : r.repositories.find((x) => x.alias === n.repo)
    try {
      if (!manifests.has(n.repo))
        manifests.set(n.repo, (await manifest(source.worktree, source.base)).files)
      const file = manifests.get(n.repo).get(n.file)
      const text = await textFile(source.worktree, file.oid)
      if (text.length > 8000 || !text.trim()) throw Error()
      loaded.push({ ...n, text, base: source.base })
    } catch {
      throw Error(
        'Check knowledge source ' +
          n.repo +
          '/' +
          n.file +
          '. Use a committed UTF-8 file with 1–8,000 characters.',
      )
    }
  }
  if (loaded.reduce((total, n) => total + n.text.length, 0) > 32000)
    throw Error('Keep the knowledge for one run under 32,000 characters.')
  r.knowledge.notes = loaded
}

// Each scope reads immutable Git objects, never paths supplied directly to the OS.
// Stage edits live in memory until the CLI exits successfully.
export async function repositoryTools(r, agent, primary, write) {
  if (!r.knowledge?.managed) return
  const scopes = new Map()
  for (const row of [{ alias: 'primary', worktree: primary, tree: r.previewTree }, ...r.repositories]) {
    const access = accessFor(r.knowledge, agent, row.alias)
    if (!access) continue
    const { files, hidden } = await manifest(row.worktree, row.tree)
    scopes.set(row.alias, {
      ...row,
      files,
      hidden,
      edits: new Map(),
      write: write && access === 'write',
    })
  }
  const writable = Array.from(scopes.keys()).filter((k) => scopes.get(k).write)
  const specs = Object.entries(definitions)
    .filter(
      ([name]) => scopes.size && (!['repo_write', 'repo_delete'].includes(name) || writable.length),
    )
    .map(([name, [description, fields]]) => {
      const repos = ['repo_write', 'repo_delete'].includes(name) ? writable : Array.from(scopes.keys())
      return {
        name,
        description,
        inputSchema: z.toJSONSchema(z.strictObject({ ...fields, repo: z.enum(repos) }), {
          target: 'draft-7',
        }),
      }
    })
  let sealed = false
  return {
    list: () => specs,
    prompt:
      'Use only repo_list and repo_read for repository files. repo_write and repo_delete, if offered, stage text edits for review. Paths are relative to a repo alias. No shell or direct checkout access. Your repositories: ' +
      ([...scopes].map(([alias, s]) => alias + ' (' + (s.write ? 'write' : 'read') + ')').join(', ') ||
        'none') +
      '.',
    async call(name, input) {
      const data = validators.get(name)?.safeParse(input)
      if (!data?.success || sealed) throw Error('Invalid repository request.')
      const { repo, path, text, prefix = '', offset = 0 } = data.data
      const s = scopes.get(repo)
      if (!s) throw Error('No repository access.')
      if (name === 'repo_list') {
        const all = [...new Set([...s.files.keys(), ...s.edits.keys()])].filter(
          (k) => k.startsWith(prefix) && s.edits.get(k) !== null,
        )
        return { paths: all.slice(offset, offset + 100), total: all.length }
      }
      const prior = s.files.get(path)
      if (name === 'repo_read') {
        const value = s.edits.has(path)
          ? s.edits.get(path)
          : prior
            ? await textFile(s.worktree, prior.oid)
            : null
        if (value === null) throw Error('File unavailable.')
        return { text: value.slice(offset, offset + 24000), length: value.length }
      }
      if (!s.write) throw Error('Repository is read-only.')
      if (!prior) {
        const normalized = path.normalize().toLowerCase()
        for (const blocked of s.hidden)
          if (
            normalized === blocked ||
            normalized.startsWith(blocked + '/') ||
            blocked.startsWith(normalized + '/')
          )
            throw Error('File unavailable.')
      }
      if (name === 'repo_delete' && !prior && !s.edits.has(path)) throw Error('File unavailable.')
      if (prior) await textFile(s.worktree, prior.oid)
      if (sealed || text?.includes('\0')) throw Error('Invalid edit.')
      s.edits.set(path, name === 'repo_delete' ? null : text)
      return { staged: true, repo, path }
    },
    async deltas(folder) {
      sealed = true
      const deltas = Object.create(null)
      for (const [alias, s] of scopes) {
        if (!s.write || !s.edits.size) continue
        const tmp = await mkdtemp(join(folder, 'index-'))
        try {
          const git = (...args) => invoke(s.worktree, args, { GIT_INDEX_FILE: join(tmp, 'index') })
          await git('read-tree', s.tree)
          for (const [path, text] of s.edits) {
            if (text === null) {
              await git('update-index', '--force-remove', '--', path)
              continue
            }
            const blob = join(tmp, 'blob')
            await writeFile(blob, text)
            const id = (await git('hash-object', '-w', '--no-filters', blob)).trim()
            await git(
              'update-index',
              '--add',
              '--cacheinfo',
              s.files.get(path)?.mode || '100644',
              id,
              path,
            )
          }
          const delta = await git(
            'diff',
            '--cached',
            '--no-ext-diff',
            '--no-textconv',
            '--binary',
            s.tree,
          )
          if (delta) deltas[alias] = delta
        } finally {
          await rm(tmp, { recursive: true, force: true })
        }
      }
      return deltas
    },
  }
}
