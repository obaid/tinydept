import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import test from 'node:test'
import { promisify } from 'node:util'

test('plain npx resolves the registry package beside an old dev-factory source link', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'tinydept-npx-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const project = join(root, 'project')
  const modules = join(project, 'node_modules')
  mkdirSync(join(modules, '.bin'), { recursive: true })
  writeFileSync(join(project, 'package.json'), '{"name":"test-project","private":true}')
  symlinkSync(resolve('.'), join(modules, 'dev-factory'), 'dir')
  symlinkSync('../dev-factory/bin/dev-factory.js', join(modules, '.bin/dev-factory'))

  // Real npx with a private cache and a tiny local registry. A unique marker
  // distinguishes the registry executable from a checkout with the same version.
  const { version } = JSON.parse(readFileSync('package.json'))
  const pkg = { name: 'tinydept', version, bin: { tinydept: 'cli.js' } }
  mkdirSync(join(root, 'package'))
  writeFileSync(join(root, 'package/package.json'), JSON.stringify(pkg))
  writeFileSync(join(root, 'package/cli.js'), '#!/usr/bin/env node\nconsole.log("registry")\n', {
    mode: 0o755,
  })
  const archive = execFileSync('tar', ['-czf', '-', 'package'], { cwd: root })
  const registry = createServer((req, res) => {
    if (req.url === '/tinydept.tgz') return res.end(archive)
    if (req.url !== '/tinydept') return res.writeHead(404).end()
    const dist = { tarball: url + '/tinydept.tgz' }
    res.setHeader('content-type', 'application/json')
    res.end(
      JSON.stringify({
        name: pkg.name,
        'dist-tags': { latest: version },
        versions: { [version]: { ...pkg, dist } },
      }),
    )
  })
  registry.listen(0, '127.0.0.1')
  await once(registry, 'listening')
  t.after(() => registry.close())
  const url = 'http://127.0.0.1:' + registry.address().port
  const launch = async (name) => {
    const result = await promisify(execFile)('npx', ['--yes', name, '--version'], {
      cwd: project,
      timeout: 20000,
      env: {
        PATH: process.env.PATH,
        HOME: root,
        npm_config_registry: url,
        npm_config_cache: join(root, 'cache'),
        npm_config_prefix: join(root, 'global'),
        npm_config_fetch_retries: '0',
        npm_config_ignore_scripts: 'true',
        npm_config_update_notifier: 'false',
      },
    })
    return result.stdout.trim()
  }
  assert.equal(await launch('tinydept'), 'registry')
  assert.equal(await launch('tinydept@' + version), 'registry')
  assert.equal(await launch('dev-factory'), version)
  assert.ok(!existsSync(join(modules, '.bin/tinydept')))
})
