// The job with id-token permission runs only built-in Node modules and npm.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const registry = 'https://registry.npmjs.org/'
const name = 'tinydept'
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
const version = JSON.parse(readFileSync('package.json')).version
assert.match(version, stable)
// A workflow-only retry can use a fresh tag without moving the original.
assert.equal(process.env.GITHUB_REF?.replace(/\+ci\.[1-9]\d*$/, ''), 'refs/tags/v' + version)
const digest = (bytes) => 'sha512-' + createHash('sha512').update(bytes).digest('base64')

function archive() {
  const file = './release/' + name + '-' + version + '.tgz'
  const pkg = JSON.parse(execFileSync('tar', ['-xOf', file, 'package/package.json']))
  assert.equal(pkg.name, name)
  assert.equal(pkg.private, undefined)
  assert.deepEqual(pkg.bin, { tinydept: 'bin/tinydept.js' })
  assert.equal(pkg.version, version)
  assert.equal(pkg.license, 'SEE LICENSE IN LICENSE')
  assert.deepEqual(execFileSync('tar', ['-xOf', file, 'package/LICENSE']), readFileSync('LICENSE'))
  assert.equal(pkg.repository.url, 'git+https://github.com/obaid/tinydept.git')
  const integrity = digest(readFileSync(file))
  console.log(name, version, integrity)
  return { file, integrity }
}

async function latest() {
  const response = await fetch(registry + name + '/latest', { signal: AbortSignal.timeout(15000) })
  if (!response.ok) throw new Error(name + ' metadata returned ' + response.status)
  const data = await response.json()
  assert.equal(data.name, name)
  assert.match(data.version, stable)
  if (data.version === version) {
    assert.equal(
      data.dist.integrity,
      pkg.integrity,
      'Existing version has different contents for ' + name,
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

async function verify() {
  const deadline = Date.now() + 10 * 60_000
  while (Date.now() < deadline) {
    try {
      const url = await latest()
      if (url) {
        const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) })
        if (!response.ok) throw new Error('Download returned ' + response.status)
        assert.equal(digest(new Uint8Array(await response.arrayBuffer())), pkg.integrity)
        console.log('Verified latest and public SHA-512 for', name, version)
        return
      }
    } catch (error) {
      if (error instanceof assert.AssertionError) throw error
      console.warn(error.message)
    }
    console.log('Waiting for npm to serve', name, version)
    await sleep(10000)
  }
  throw new Error('Timed out waiting for ' + name)
}

function publish(dryRun) {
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

const mode = process.argv[2]
assert(['--check', '--publish'].includes(mode))
const pkg = archive()
if (mode === '--check') publish(true)
if (mode === '--publish') {
  assert.equal(process.env.GITHUB_ACTIONS, 'true')
  assert.equal(process.env.GITHUB_REPOSITORY, 'obaid/tinydept')
  assert(process.env.ACTIONS_ID_TOKEN_REQUEST_URL && process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN)
  assert(!process.env.NODE_AUTH_TOKEN && !process.env.NPM_TOKEN)
  // A retry of an identical upload still verifies the public download.
  if (!(await latest())) publish(false)
  await verify()
}
