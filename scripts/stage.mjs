import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export function pack(cwd, output) {
  return execFileSync('npm', ['pack', '--ignore-scripts', '--quiet', '--pack-destination', output], {
    cwd,
    encoding: 'utf8',
  }).trim()
}

// An old node_modules/dev-factory link can still point at this checkout.
// npx matches the manifest name even if only .bin/dev-factory exists, so
// only the staged release may identify itself as the registry package.
export function stageRelease(dir) {
  const source = pack('.', dir)
  execFileSync('tar', ['-xzf', join(dir, source), '-C', dir])
  const cwd = join(dir, 'package')
  const file = join(cwd, 'package.json')
  const pkg = JSON.parse(readFileSync(file))
  assert.equal(pkg.name, 'tinydept-source')
  assert.equal(pkg.private, true)
  pkg.name = 'tinydept'
  delete pkg.private
  writeFileSync(file, JSON.stringify(pkg, null, 2) + '\n')
  return { cwd, file, pkg }
}
