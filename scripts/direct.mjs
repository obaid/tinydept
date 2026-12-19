// Repack only the allowlisted CLI contents. This distribution never asks an
// unclaimed registry name to supply an executable update.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
const out = resolve('release/direct')
mkdirSync(out, { recursive: true })
const dir = mkdtempSync(join(tmpdir(), 'tinydept-direct-'))
try {
  const tar = execFileSync('npm', ['pack', '--ignore-scripts', '--quiet', '--pack-destination', dir], {
    encoding: 'utf8',
  }).trim()
  execFileSync('tar', ['-xzf', join(dir, tar), '-C', dir])
  const pkg = join(dir, 'package')
  const file = join(pkg, 'package.json')
  const data = JSON.parse(readFileSync(file))
  data.tinydeptDirect = true
  writeFileSync(file, JSON.stringify(data, null, 2) + '\n')
  execFileSync('npm', ['pack', '--ignore-scripts', '--quiet', '--pack-destination', dir], { cwd: pkg })
  const bytes = readFileSync(join(dir, tar))
  const name = 'v' + data.version + '.tgz'
  writeFileSync(join(out, name), bytes)
  const sum = createHash('sha256').update(bytes).digest('hex') + '  ' + name + '\n'
  writeFileSync(join(out, name + '.sha256'), sum)
  console.log(sum)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
