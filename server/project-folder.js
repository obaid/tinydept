import { execFileSync } from 'node:child_process'
import {
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  renameSync,
  rmdirSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

export const current = '.tinydept'
export const legacy = '.factory'
const stat = (path) => lstatSync(path, { throwIfNoEntry: false })

export function safe(path, kind) {
  const entry = stat(path)
  if (entry && !entry[kind]()) throw Error('Expected a regular file or directory at ' + path)
  return entry
}

// Inspect before reading instance.json, including on the read-only CLI paths.
// Only the sibling link created by our migration is a supported redirect.
function inspect(folder) {
  if (!safe(folder, 'isDirectory')) return
  const yaml = safe(join(folder, 'factory.yaml'), 'isFile')
  const ignore = safe(join(folder, '.gitignore'), 'isFile')
  const local = join(folder, '.local')
  const state = safe(local, 'isDirectory')
  if (!state) return { yaml }
  const marker = safe(join(local, 'instance.json'), 'isFile')
  const db = safe(join(local, 'foundry.sqlite'), 'isFile')
  for (const suffix of ['-journal', '-wal', '-shm'])
    safe(join(local, 'foundry.sqlite' + suffix), 'isFile')
  return { yaml, ignore, state, db, marker }
}

function layout(root) {
  const dest = join(root, current)
  const old = join(root, legacy)
  const project = inspect(dest)
  if (stat(old)?.isSymbolicLink()) {
    if (!project || readlinkSync(old) !== current)
      throw Error('Expected a regular project directory at ' + old)
    return { folder: dest }
  }
  const previous = inspect(old)
  // Other tools also use .factory. Do not claim their files or skills.
  if (!previous?.yaml && !previous?.db && !previous?.marker) {
    if (!previous?.ignore || !/^\/\.local\/$/m.test(readFileSync(join(old, '.gitignore'), 'utf8')))
      return { folder: dest }
  }
  // After pulling a teammate's committed rename, Git leaves the ignored state
  // behind. Only rejoin an unambiguous, state-only directory with the blueprint.
  if (project?.yaml && !project.state && previous.db && readdirSync(old).length === 1)
    return { folder: old, split: true }
  if (project)
    throw Error(
      'Both .tinydept and .factory exist. No files were merged. Back up both folders and move the unused one outside this project before restarting.',
    )
  return { folder: old }
}

export function projectFolder(root) {
  return layout(root).folder
}

function alive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code !== 'ESRCH'
  }
}

function checkIdle(folder, supervisor) {
  const marker = join(folder, '.local/instance.json')
  const message =
    'The previous dashboard may still be running. Stop it before moving .factory to .tinydept.'
  if (stat(marker)) {
    const { pid, id } = JSON.parse(readFileSync(marker, 'utf8'))
    // An in-dashboard update keeps the original launcher and replaces its worker.
    if (
      Number.isSafeInteger(pid) &&
      pid > 0 &&
      !(supervisor && id === supervisor && pid === process.ppid) &&
      alive(pid)
    )
      throw Error(message)
  }
  // Cover a missing/stale marker and the interval before a launcher reports ready.
  // Never rename the directory out from under the scheduler's SQLite lock.
  const database = join(folder, '.local/foundry.sqlite')
  if (stat(database)) {
    const { DatabaseSync } = process.getBuiltinModule('node:sqlite')
    const db = new DatabaseSync(database, { readOnly: true })
    try {
      db.prepare('PRAGMA schema_version').get()
    } catch (error) {
      if ([5, 6].includes(error.errcode & 255)) throw Error(message)
      throw error
    } finally {
      db.close()
    }
  }
}

export function initFolder(root, supervisor) {
  const { folder, split } = layout(root)
  const dest = join(root, current)
  if (stat(join(root, '.git'))) {
    const paths = execFileSync('git', ['ls-files', '-z', '--', current, legacy], {
      cwd: root,
      encoding: 'utf8',
    })
    if (paths.split('\0').some((p) => /^\.(tinydept|factory)\/\.local(?:\/|$)/.test(p)))
      throw Error('Remove private .local files from Git tracking before starting.')
  }
  if (folder !== dest) checkIdle(folder, supervisor)
  if (!stat(folder)) mkdirSync(folder, { mode: 0o700 })
  const ignore = join(split ? dest : folder, '.gitignore')
  const prev = safe(ignore, 'isFile') ? readFileSync(ignore, 'utf8') : ''
  if (prev.trimEnd().split(/\r?\n/).at(-1) !== '/.local/')
    writeFileSync(ignore, prev + (prev && !prev.endsWith('\n') ? '\n' : '') + '/.local/\n')
  if (folder !== dest) {
    // Move the entire tree together, including journals, jobs, skills and evidence.
    // The relative alias keeps old MCP commands and stored absolute paths working.
    const from = split ? join(folder, '.local') : folder
    const to = split ? join(dest, '.local') : dest
    renameSync(from, to)
    try {
      if (split) rmdirSync(folder)
      symlinkSync(current, folder, 'dir')
    } catch (error) {
      if (split && !stat(folder)) mkdirSync(folder, { mode: 0o700 })
      if ((!split || safe(folder, 'isDirectory')) && !stat(from)) renameSync(to, from)
      throw error
    }
  }
  const local = join(dest, '.local')
  if (!safe(local, 'isDirectory')) mkdirSync(local, { mode: 0o700 })
  return dest
}
