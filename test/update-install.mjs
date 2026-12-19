import assert from 'node:assert/strict'
import { cpSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const [file, command, ...args] = process.argv.slice(2)
assert.equal(command, 'install')
assert(args.includes('--ignore-scripts'))
assert.equal(args.at(-1), 'tinydept@99.10.0')
assert.equal(process.env.NPM_TOKEN, undefined)
assert.equal(process.env.HOME, args[args.indexOf('--prefix') + 1])
while (readFileSync(file, 'utf8') === 'hold') await sleep(100)
const mode = readFileSync(file, 'utf8')
const pkg = 'node_modules/tinydept'
cpSync(join(dirname(file), 'package'), pkg, { recursive: true })
const manifest = JSON.parse(readFileSync(join(pkg, 'package.json')))
assert.equal(manifest.name, 'tinydept')
assert.equal(manifest.private, undefined)
writeFileSync(join(pkg, 'package.json'), JSON.stringify({ ...manifest, version: '99.10.0' }))
const integrity = mode === 'tamper' ? 'bad' : 'sha512-' + Buffer.alloc(64).toString('base64')
writeFileSync('package-lock.json', JSON.stringify({ packages: { [pkg]: { integrity } } }))
if (mode === 'broken') writeFileSync(join(pkg, 'server/index.js'), 'process.exit(1)')
await sleep(500)
