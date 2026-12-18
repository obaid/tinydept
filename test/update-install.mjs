import assert from 'node:assert/strict'
import { cpSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'

const [file, command, ...args] = process.argv.slice(2)
assert.equal(command, 'install')
assert(args.includes('--ignore-scripts'))
assert.equal(args.at(-1), '@obaidahmed/foundry@99.10.0')
assert.equal(process.env.NPM_TOKEN, undefined)
assert.equal(process.env.HOME, args[args.indexOf('--prefix') + 1])
while (readFileSync(file, 'utf8') === 'hold') await sleep(100)
const mode = readFileSync(file, 'utf8')
const root = fileURLToPath(new URL('../', import.meta.url))
const pkg = 'node_modules/@obaidahmed/foundry'
mkdirSync(pkg, { recursive: true })
for (const entry of ['server', 'bin']) cpSync(join(root, entry), join(pkg, entry), { recursive: true })
for (const entry of ['src', 'dist', 'node_modules'])
  symlinkSync(join(root, entry), join(pkg, entry), 'dir')
const manifest = JSON.parse(readFileSync(join(root, 'package.json')))
writeFileSync(join(pkg, 'package.json'), JSON.stringify({ ...manifest, version: '99.10.0' }))
const integrity = mode === 'tamper' ? 'bad' : 'sha512-' + Buffer.alloc(64).toString('base64')
writeFileSync('package-lock.json', JSON.stringify({ packages: { [pkg]: { integrity } } }))
if (mode === 'broken') writeFileSync(join(pkg, 'server/index.js'), 'process.exit(1)')
await sleep(500)
