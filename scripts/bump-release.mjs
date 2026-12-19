import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import semver from 'semver'

const version = process.argv[2]
const read = (file) => JSON.parse(readFileSync(file))
const pkg = read('package.json')
const lock = read('package-lock.json')
const compat = read('compat/package.json')
const { name, version: previous } = pkg
assert(
  /^\d+\.\d+\.\d+$/.test(version) && semver.valid(version) && semver.gt(version, previous),
  'Supply a higher stable version, e.g. node scripts/bump-release.mjs 0.2.4',
)

const changes = new Map()
for (const file of [
  'README.md',
  'compat/README.md',
  'docs/reference/README.md',
  ...readdirSync('docs')
    .filter((file) => file.endsWith('.md'))
    .map((file) => 'docs/' + file),
  'test/tutorial.mjs',
  'CONTRIBUTING.md',
  'bin/tinydept.js',
  'server/isolation.js',
  'src/Setup.jsx',
  'src/controls.jsx',
]) {
  const original = readFileSync(file, 'utf8')
  if (
    !original.includes(name + '@' + previous) &&
    !original.includes('tinydept.dev/v' + previous + '.tgz')
  )
    continue
  changes.set(
    file,
    original
      .replaceAll('tinydept.dev/v' + previous + '.tgz', 'tinydept.dev/v' + version + '.tgz')
      .replaceAll(name + '@' + previous, name + '@' + version)
      .replace('direct download pins version ' + previous, 'direct download pins version ' + version)
      .replace('pin the MCP launcher to ' + previous, 'pin the MCP launcher to ' + version),
  )
}
for (const manifest of [pkg, lock, lock.packages[''], compat]) {
  assert.equal(manifest.version, previous)
  manifest.version = version
}
assert.equal(compat.dependencies[name], previous)
compat.dependencies[name] = version
for (const [file, data] of Object.entries({
  'package.json': pkg,
  'package-lock.json': lock,
  'compat/package.json': compat,
})) {
  changes.set(file, JSON.stringify(data, null, 2) + '\n')
}
for (const [file, content] of changes) writeFileSync(file, content)
