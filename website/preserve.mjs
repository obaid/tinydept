// A website-only deploy must keep every URL used in a pinned project or MCP client.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import releases from './releases.json' with { type: 'json' }

process.chdir(import.meta.dirname)
const hash = (data) => createHash('sha256').update(data).digest('hex')
for (const [name, expected] of Object.entries(releases)) {
  assert.match(name, /^v\d+\.\d+\.\d+\.tgz$/)
  assert.match(expected, /^[a-f0-9]{64}$/)
  const file = 'dist/' + name
  const local = '../release/direct/' + name
  if (existsSync(local) && hash(readFileSync(local)) === expected) {
    writeFileSync(file, readFileSync(local))
  }
  if (!existsSync(file) || hash(readFileSync(file)) !== expected) {
    const response = await fetch('https://tinydept.dev/' + name, {
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    })
    assert.equal(
      response.status,
      200,
      'Cannot recover ' + name + '. Check the build and release digest.',
    )
    const shipped = Buffer.from(await response.arrayBuffer())
    assert.equal(hash(shipped), expected, 'Refusing to replace the shipped copy of ' + name)
    writeFileSync(file, shipped)
  }
  writeFileSync(file + '.sha256', expected + '  ' + name + '\n')
  console.log('Preserved', name, expected)
}
