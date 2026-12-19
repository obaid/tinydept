// Package the exact same build for old dashboard updaters. Foundry 0.2.x
// verifies the package name, executable, server and dist before restarting.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pack, stageRelease } from './stage.mjs'

const output = resolve(process.argv[2] || 'release')
mkdirSync(output, { recursive: true })
const dir = mkdtempSync(join(tmpdir(), 'tinydept-release-'))
try {
  const { cwd, file, pkg } = stageRelease(dir)
  const main = pack(cwd, output)
  pkg.name = '@obaidahmed/foundry'
  pkg.bin = { foundry: 'bin/foundry.js' }
  pkg.description = 'Tiny Dept. for existing Foundry installations. New projects can run npx tinydept.'
  writeFileSync(file, JSON.stringify(pkg, null, 2) + '\n')
  console.log(main, pack(cwd, output), pack('compat', output))
} finally {
  rmSync(dir, { recursive: true, force: true })
}
