// Package the exact same build for old dashboard updaters. Foundry 0.2.x
// verifies the package name, executable, server and dist before restarting.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'

const output = resolve(process.argv[2] || 'release')
mkdirSync(output, { recursive: true })
const pack = (cwd) =>
  execFileSync('npm', ['pack', '--ignore-scripts', '--quiet', '--pack-destination', output], {
    cwd,
    encoding: 'utf8',
  }).trim()

const main = pack('.')
const dir = mkdtempSync(join(tmpdir(), 'tinydept-legacy-'))
try {
  execFileSync('tar', ['-xzf', join(output, main), '-C', dir, '--strip-components=1'])
  const file = join(dir, 'package.json')
  const pkg = JSON.parse(readFileSync(file))
  assert.equal(pkg.name, 'tinydept')
  pkg.name = '@obaidahmed/foundry'
  pkg.bin = { foundry: 'bin/foundry.js' }
  pkg.description = 'Tiny Dept. for existing Foundry installations. New projects can run npx tinydept.'
  writeFileSync(file, JSON.stringify(pkg, null, 2) + '\n')
  console.log(main, pack(dir), pack('compat'))
} finally {
  rmSync(dir, { recursive: true, force: true })
}
