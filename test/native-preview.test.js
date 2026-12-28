import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { nativePlan } from '../server/native-plan.js'
import { previewVariables } from '../server/preview-settings.js'

function fixture(t, files) {
  const path = mkdtempSync(join(tmpdir(), 'td-plan-'))
  t.after(() => rmSync(path, { recursive: true, force: true }))
  for (const [name, content] of Object.entries(files))
    writeFileSync(join(path, name), typeof content === 'string' ? content : JSON.stringify(content))
  return path
}

test('select the package manager from packageManager or the lock and fail on ambiguous locks', (t) => {
  for (const [tool, lock, frozen] of [
    ['npm', 'package-lock.json', 'ci'],
    ['pnpm', 'pnpm-lock.yaml', '--frozen-lockfile'],
    ['yarn', 'yarn.lock', '--frozen-lockfile'],
    ['bun', 'bun.lock', '--frozen-lockfile'],
  ]) {
    const plan = nativePlan(fixture(t, { 'package.json': { scripts: { dev: 'serve' } }, [lock]: '' }))
    assert.equal(plan.tool, tool)
    assert.equal(plan.command, tool + ' run dev')
    assert.ok(plan.installs[0].includes(frozen))
    assert.ok(plan.installs[0].includes('--ignore-scripts'))
  }
  const dir = fixture(t, { 'package.json': {}, 'package-lock.json': '', 'yarn.lock': '' })
  assert.throws(() => nativePlan(dir), /Multiple/)
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ packageManager: 'yarn@4.2.1' }))
  assert.deepEqual(nativePlan(dir).installs, [['yarn', 'install', '--mode=skip-build', '--immutable']])
})

test('select framework commands, avoid production builds and allow custom commands', (t) => {
  for (const [dep, framework] of [
    ['next', 'Next.js'],
    ['vite', 'Vite'],
    ['astro', 'Astro'],
    ['nuxt', 'Nuxt'],
  ]) {
    const dir = fixture(t, {
      'package.json': { devDependencies: { [dep]: '1' }, scripts: { start: 'exit 1' } },
    })
    const plan = nativePlan(dir)
    assert.equal(plan.framework, framework)
    assert.match(plan.command, /\$PORT/)
    assert.equal(nativePlan(dir, 'node start.js').command, 'node start.js')
  }
  const php = nativePlan(
    fixture(t, { 'package.json': { devDependencies: { vite: '1' } }, 'composer.json': {}, artisan: '' }),
  )
  assert.equal(php.framework, 'Laravel')
  assert.match(php.command, /artisan serve/)
  assert.deepEqual(
    php.installs.map((argv) => argv[0]),
    ['composer', 'npm'],
  )
  assert.ok(php.installs[0].includes('--no-plugins'))
  assert.ok(php.installs[0].includes('--no-scripts'))
})
test('do not follow links to a manifest outside the snapshot', (t) => {
  const outer = fixture(t, { 'package.json': { scripts: { dev: 'hello' } } })
  const root = fixture(t, {})
  symlinkSync(join(outer, 'package.json'), join(root, 'package.json'))
  assert.equal(nativePlan(root).command, undefined)
  assert.throws(() => nativePlan(fixture(t, { 'package.json': 'not valid JSON' })), /parse/)
})
test('preview variables are literal test data and cannot replace runtime variables', () => {
  assert.deepEqual(previewVariables('# hello\nAPP_MESSAGE=hello $USER=abc\r\nNODE_ENV=test\n'), {
    APP_MESSAGE: 'hello $USER=abc',
    NODE_ENV: 'test',
  })
  for (const name of [
    'PORT',
    'HOST',
    'PATH',
    'HOME',
    'LD_PRELOAD',
    'NODE_OPTIONS',
    'NPM_CONFIG_PREFIX',
    'FOUNDRY_HOME',
    'TINYDEPT_NATIVE',
    'BASH_ENV',
    'GIT_DIR',
  ]) {
    assert.throws(() => previewVariables(name + '=bad'), /Reserved/)
  }
  assert.throws(() => previewVariables('APP=test\nAPP=prod'), /Duplicate/)
  assert.throws(() => previewVariables('export KEY=bad'), /NAME=value/)
})
