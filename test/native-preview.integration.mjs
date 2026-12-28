// Run as a regular Linux user on a disposable machine with Bubblewrap.
// --packages additionally exercises real public registries and system tools.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readdirSync, statSync } from 'node:fs'
import { get } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deployment } from '../server/deployment.js'
import { launchPreview } from '../server/preview.js'
import { runTests } from '../server/test-run.js'
import { configurePreviews, nativePolicy, preparePreviewSettings } from '../server/preview-settings.js'

assert.equal(process.platform, 'linux')
const root = mkdtempSync(join(tmpdir(), 'td-native-test-'))
process.env.HOME = root
process.env.TMPDIR = root
process.env.TINYDEPT_NATIVE = '1'
process.env.TINYDEPT_SERVER_DIR = join(root, 'service')
process.env.TEST_HOST_SECRET = 'must stay outside'
const owner = { owner: true }
const policy = { enabled: true, install: true, variables: 'APP_ENV=testing' }
function stage(files) {
  const repo = mkdtempSync(join(root, 'project-'))
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim()
  git('init', '-q')
  for (const [name, body] of Object.entries(files)) {
    const path = join(repo, name)
    mkdirSync(join(path, '..'), { recursive: true })
    writeFileSync(path, typeof body === 'string' ? body : JSON.stringify(body))
  }
  git('add', '.')
  const tree = git('write-tree')
  writeFileSync(join(repo, 'index.html'), 'unstaged')
  return { repo, tree, signal: new AbortController().signal }
}
function read(session, spoof = false) {
  const { port, host } = new URL(session.url)
  return new Promise((resolve, reject) => {
    get(
      {
        host: '127.0.0.1',
        port,
        headers: { host: spoof ? 'localhost' : host },
        signal: AbortSignal.timeout(60000),
      },
      (res) => {
        let body = ''
        res.on('data', (x) => (body += x))
        res.on('end', () => resolve({ status: res.statusCode, body }))
      },
    ).on('error', reject)
  })
}
async function visit(snapshot, framework) {
  const s = await launchPreview(snapshot)
  try {
    assert.equal(s.framework, framework)
    assert.equal((await read(s, true)).status, 403)
    const result = await read(s)
    assert.equal(result.status, 200, result.body.slice(0, 400))
    assert.match(result.body, /hello-staged/)
    console.log('PASS private preview', framework)
  } finally {
    await s.close()
  }
}
try {
  const sample = stage({
    'index.html': 'hello-staged',
    '.env': 'password',
    'a/.npmrc': 'password',
    '.tinydept/private': 'password',
  })
  let eligible = true
  configurePreviews(sample.repo, () => eligible)
  assert.throws(() => nativePolicy(), /Enable native/)
  assert.throws(() => preparePreviewSettings(policy, { owner: false }), /owner/)
  assert.throws(() => preparePreviewSettings(policy, { owner: true, control: true }), /owner/)
  assert.throws(() => preparePreviewSettings({ ...policy, variables: 'PORT=33' }, owner), /Reserved/)
  preparePreviewSettings(policy, owner)()
  assert.equal(statSync(join(deployment(sample.repo).dir, 'preview-settings.json')).mode & 0o777, 0o600)
  configurePreviews(sample.repo, () => eligible)
  eligible = false
  assert.throws(() => nativePolicy(), /Enable native/)
  eligible = true
  const result = await runTests({
    ...sample,
    command:
      'set -e; test "$APP_ENV" = testing; test -z "$TEST_HOST_SECRET"; test ! -e .env; test ! -e a/.npmrc; test ! -e .tinydept; test ! -e "' +
      root +
      '"; test "$(ls /sys/class/net 2>/dev/null || true)" = ""; test "$(cat /proc/net/dev | wc -l)" -eq 3; grep hello-staged index.html',
  })
  assert.equal(result.exit, 0, result.output)
  assert.equal((await runTests({ ...sample, command: 'exit 3' })).exit, 3)
  console.log(
    'PASS opt-in, private settings, staged files, excluded files, environment and offline test exits',
  )
  await Promise.all([visit(sample, 'Static HTML'), visit(sample, 'Static HTML')])
  await assert.rejects(launchPreview({ ...sample, config: { command: 'exit 1' } }), /Preview exited/)
  await assert.rejects(
    launchPreview({ ...sample, config: { command: 'sleep 60' }, signal: AbortSignal.timeout(500) }),
    /abort|timeout/i,
  )
  if (process.argv.includes('--packages')) {
    for (const tool of ['npm', 'pnpm', 'yarn', 'bun']) {
      const pkg = {
        name: 'test-app',
        version: '1.0.0',
        private: true,
        packageManager: tool + '@' + execFileSync(tool, ['--version'], { encoding: 'utf8' }).trim(),
        dependencies: { 'is-number': '7.0.0' },
        scripts: { postinstall: 'touch unauthorized' },
      }
      const t = await runTests({
        ...stage({ 'package.json': pkg }),
        command: 'test ! -e unauthorized && node -e "require(\'is-number\')" ',
      })
      assert.equal(t.exit, 0, t.output)
      console.log('PASS dependency install', tool)
    }
    const php = await runTests({
      ...stage({ 'composer.json': { require: { 'psr/log': '3.0.2' } } }),
      command: 'php -r "require \'vendor/autoload.php\';"',
    })
    assert.equal(php.exit, 0, php.output)
    console.log('PASS Composer install')
    await visit(
      stage({ 'index.html': 'hello-staged', 'package.json': { devDependencies: { vite: '8.4.4' } } }),
      'Vite',
    )
    await visit(
      stage({
        'pages/index.jsx': 'export default function Page(){return <main>hello-staged</main>}',
        'package.json': { dependencies: { next: '16', react: '19', 'react-dom': '19' } },
      }),
      'Next.js',
    )
  }
  assert.deepEqual(
    readdirSync(root).filter((name) => name.startsWith('tinydept-check-')),
    [],
  )
  console.log('PASS cleanup after stop, failure and cancellation')
} finally {
  rmSync(root, { recursive: true, force: true })
}
