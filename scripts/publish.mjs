// The job with id-token permission runs only built-in Node modules and npm.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const registry = 'https://registry.npmjs.org/'
const primary = 'tinydept'
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
const version = JSON.parse(readFileSync('package.json')).version
assert.match(version, stable)
// A workflow-only retry can use a fresh tag without moving the original.
assert.equal(process.env.GITHUB_REF?.replace(/\+ci\.[1-9]\d*$/, ''), 'refs/tags/v' + version)
const digest = (bytes) => 'sha512-' + createHash('sha512').update(bytes).digest('base64')

function archive(name) {
  const file = './release/' + name.replace('@', '').replace('/', '-') + '-' + version + '.tgz'
  const pkg = JSON.parse(execFileSync('tar', ['-xOf', file, 'package/package.json']))
  assert.equal(pkg.name, name)
  assert.equal(pkg.private, undefined)
  const command = name.split('/').at(-1)
  assert.equal(pkg.bin[command], command === 'dev-factory' ? 'dev-factory.js' : 'bin/' + command + '.js')
  assert.equal(pkg.version, version)
  assert.equal(pkg.repository.url, 'git+https://github.com/obaid/tinydept.git')
  if (name === 'dev-factory') assert.equal(pkg.dependencies[primary], version)
  const integrity = digest(readFileSync(file))
  console.log(name, version, integrity)
  return { file, name, integrity }
}

async function latest(pkg) {
  const response = await fetch(registry + pkg.name + '/latest', { signal: AbortSignal.timeout(15000) })
  if (response.status === 404 && pkg.name === primary) return null
  if (!response.ok) throw new Error(pkg.name + ' metadata returned ' + response.status)
  const data = await response.json()
  assert.equal(data.name, pkg.name)
  assert.match(data.version, stable)
  if (data.version === version) {
    assert.equal(
      data.dist.integrity,
      pkg.integrity,
      'Existing version has different contents for ' + pkg.name,
    )
    assert.equal(new URL(data.dist.tarball).origin, new URL(registry).origin)
    return data.dist.tarball
  }
  const parts = version.split('.').map(Number)
  const current = data.version.split('.').map(Number)
  const index = parts.findIndex((part, i) => part !== current[i])
  assert(parts[index] > current[index], 'Refusing to move latest backwards from ' + data.version)
  return null
}

async function verify(pkg) {
  const deadline = Date.now() + 10 * 60_000
  while (Date.now() < deadline) {
    try {
      const url = await latest(pkg)
      if (url) {
        const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) })
        if (!response.ok) throw new Error('Download returned ' + response.status)
        assert.equal(digest(new Uint8Array(await response.arrayBuffer())), pkg.integrity)
        console.log('Verified latest and public SHA-512 for', pkg.name, version)
        return
      }
    } catch (error) {
      if (error instanceof assert.AssertionError) throw error
      console.warn(error.message)
    }
    console.log('Waiting for npm to serve', pkg.name, version)
    await sleep(10000)
  }
  throw new Error('Timed out waiting for ' + pkg.name)
}

function publish(pkg, dryRun) {
  execFileSync(
    'npm',
    [
      'publish',
      ...(dryRun ? ['--dry-run'] : []),
      pkg.file,
      '--registry=' + registry,
      '--access=public',
      '--tag=latest',
      '--ignore-scripts',
      '--provenance=false',
      '--loglevel=warn',
    ],
    { stdio: 'inherit' },
  )
}

const packages = [archive(primary), archive('@obaidahmed/foundry'), archive('dev-factory')]
const mode = process.argv[2]
assert(['--check', '--publish'].includes(mode))
if (mode === '--check') {
  for (const pkg of packages) publish(pkg, true)
}
if (mode === '--publish') {
  assert.equal(process.env.GITHUB_ACTIONS, 'true')
  assert.equal(process.env.GITHUB_REPOSITORY, 'obaid/tinydept')
  assert(process.env.ACTIONS_ID_TOKEN_REQUEST_URL && process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN)
  assert(!process.env.NODE_AUTH_TOKEN && !process.env.NPM_TOKEN)
  // Preflight every package before changing any tag. Re-check before each publish
  // so a retry can safely finish a partially completed release.
  await Promise.all(packages.map(latest))
  for (const pkg of packages) {
    if (!(await latest(pkg))) {
      publish(pkg, false)
    }
    await verify(pkg)
  }
}
