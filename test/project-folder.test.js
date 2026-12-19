import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { initFolder, projectFolder } from '../server/project-folder.js'
import { discover } from '../server/project.js'
import { volume } from '../server/isolation.js'

function project(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'tinydept-upgrade-')))
  t.after(() => rmSync(root, { force: true, recursive: true }))
  const old = join(root, '.factory')
  const dest = join(root, '.tinydept')
  const local = join(old, '.local')
  const file = join(local, 'foundry.sqlite')
  mkdirSync(local, { recursive: true })
  return { root, old, dest, local, file }
}

test('an upgrade moves the entire tree once, keeps relative aliases and discovers skills once', async (t) => {
  const { root, old, dest, local, file } = project(t)
  writeFileSync(join(old, 'factory.yaml'), '# uncommitted edits\nname: Demo\n')
  writeFileSync(join(old, '.gitignore'), 'custom')
  mkdirSync(join(old, 'skills/check'), { recursive: true })
  writeFileSync(join(old, 'skills/check/SKILL.md'), '# Check')
  const db = new DatabaseSync(file)
  db.exec('CREATE TABLE runs(id TEXT)')
  db.close()
  const inode = statSync(file).ino
  const evidence = join(local, 'jobs/run-1/video.webm')
  mkdirSync(join(local, 'jobs/run-1'), { recursive: true })
  writeFileSync(evidence, Buffer.from([0, 1, 42]))
  assert.equal(projectFolder(root), old)
  assert.equal(initFolder(root), dest)
  assert.equal(initFolder(root), dest)
  assert.equal(projectFolder(root), dest)
  assert.equal(readlinkSync(old), '.tinydept')
  assert.equal(statSync(join(dest, '.local/foundry.sqlite')).ino, inode)
  assert.equal(readFileSync(join(dest, 'factory.yaml'), 'utf8'), '# uncommitted edits\nname: Demo\n')
  assert.equal(readFileSync(join(old, '.gitignore'), 'utf8'), 'custom\n/.local/\n')
  assert.deepEqual(readFileSync(evidence), Buffer.from([0, 1, 42]))
  const path = process.env.PATH
  try {
    process.env.PATH = root
    assert.deepEqual((await discover(root)).skills, ['.tinydept/skills/check/SKILL.md'])
  } finally {
    process.env.PATH = path
  }
})

test('the last local database follows a shared blueprint rename pulled from Git', (t) => {
  const { root, dest, old, file } = project(t)
  mkdirSync(dest)
  writeFileSync(join(dest, 'factory.yaml'), 'name: Shared')
  new DatabaseSync(file).close()
  const inode = statSync(file).ino
  assert.equal(projectFolder(root), old)
  assert.equal(initFolder(root), dest)
  assert.equal(readlinkSync(old), '.tinydept')
  assert.equal(statSync(join(dest, '.local/foundry.sqlite')).ino, inode)
  assert.equal(readFileSync(join(old, 'factory.yaml'), 'utf8'), 'name: Shared')
  assert.equal(readFileSync(join(dest, '.gitignore'), 'utf8'), '/.local/\n')
})

test('a live legacy launcher or a locked SQLite database prevents moving any files', (t) => {
  const { root, local, dest, old, file } = project(t)
  const marker = join(local, 'instance.json')
  writeFileSync(marker, JSON.stringify({ pid: process.pid, id: 'test' }))
  assert.throws(() => initFolder(root), /Stop it/)
  assert(!existsSync(dest))
  assert(!existsSync(join(old, '.gitignore')))
  rmSync(marker)
  const db = new DatabaseSync(file)
  try {
    db.exec('PRAGMA locking_mode=EXCLUSIVE; BEGIN EXCLUSIVE; CREATE TABLE runs(id TEXT); COMMIT')
    assert.throws(() => initFolder(root), /Stop it/)
    // A dashboard update inherits the supervisor, but must wait for the old
    // dashboard's database lock to go away before migrating.
    writeFileSync(marker, JSON.stringify({ pid: process.ppid, id: 'supervisor' }))
    assert.throws(() => initFolder(root, 'supervisor'), /Stop it/)
    assert(!existsSync(dest))
    assert(existsSync(file))
  } finally {
    db.close()
  }
  assert.throws(() => initFolder(root, 'different-instance'), /Stop it/)
  assert.equal(initFolder(root, 'supervisor'), dest)
})

test('two independent folders are never overwritten or combined', (t) => {
  const { root, old, dest, file } = project(t)
  mkdirSync(join(dest, '.local'), { recursive: true })
  writeFileSync(join(dest, 'factory.yaml'), 'new')
  writeFileSync(join(old, 'factory.yaml'), 'old')
  writeFileSync(file, 'old runs')
  const other = join(dest, '.local/foundry.sqlite')
  writeFileSync(other, 'new runs')
  assert.throws(() => initFolder(root), /Both .tinydept and .factory/)
  assert.equal(readFileSync(file, 'utf8'), 'old runs')
  assert.equal(readFileSync(other, 'utf8'), 'new runs')
  assert.equal(readFileSync(join(old, 'factory.yaml'), 'utf8'), 'old')
  assert.equal(readFileSync(join(dest, 'factory.yaml'), 'utf8'), 'new')
})

test('unrelated .factory files are left in place', (t) => {
  const { root, dest, old, local } = project(t)
  writeFileSync(join(local, 'unrelated'), 'untouched')
  assert.equal(initFolder(root), dest)
  assert.equal(realpathSync(old), old)
  assert.equal(readFileSync(join(local, 'unrelated'), 'utf8'), 'untouched')
  assert(!existsSync(join(old, '.gitignore')))
})

test('legacy tracked state and redirected state are refused before migration', (t) => {
  const { root, dest, old, file } = project(t)
  const git = (...args) => execFileSync('git', args, { cwd: root })
  git('init', '-q')
  writeFileSync(file, 'private')
  git('add', '-f', '.factory/.local/foundry.sqlite')
  assert.throws(() => initFolder(root), /tracking/)
  assert(!existsSync(dest))
  assert(existsSync(file))
  git('rm', '-q', '--cached', '.factory/.local/foundry.sqlite')
  symlinkSync(root, dest)
  assert.throws(() => initFolder(root), /regular/)
  rmSync(dest)
  symlinkSync(join(root, 'outside'), join(old, '.local/foundry.sqlite-wal'))
  assert.throws(() => initFolder(root), /regular/)
  assert(!existsSync(dest))
})

test('project Docker login volumes keep their pre-migration names', (t) => {
  const { root, dest, local } = project(t)
  const env = process.env
  try {
    process.env = { ...env, FOUNDRY_HOME: local, FOUNDRY_PROJECT: root }
    const original = volume('team', 'claude')
    process.env.FOUNDRY_HOME = join(dest, '.local')
    assert.equal(volume('team', 'claude'), original)
    assert.notEqual(volume('team', 'codex'), original)
    assert.notEqual(volume('team2', 'claude'), original)
    delete process.env.FOUNDRY_PROJECT
    assert.notEqual(volume('team', 'claude'), original)
  } finally {
    process.env = env
  }
})
