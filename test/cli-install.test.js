import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { createHash } from 'node:crypto'
import express from 'express'
import { archive, installRoutes } from '../server/cli-install.js'
import checksums from '../server/cli-checksums.json' with { type: 'json' }
import { challenge } from '../server/signins.js'

test('CLI releases cover supported targets and match the worker versions', () => {
  const worker = readFileSync('worker/Dockerfile', 'utf8')
  for (const os of ['darwin', 'linux'])
    for (const arch of ['arm64', 'x64']) {
      for (const name of ['codex', 'claude', 'github']) {
        const spec = archive(name, os, arch)
        assert.equal(new URL(spec.url).hostname, name === 'github' ? 'github.com' : 'registry.npmjs.org')
        if (name === 'github') assert.match(spec.digest, /^sha256:[a-f0-9]{64}$/)
        else {
          assert.match(spec.digest, /^sha512-[a-zA-Z0-9+/]{86}==$/)
          assert.ok(
            worker.includes(
              (name === 'codex' ? '@openai/codex@' : '@anthropic-ai/claude-code@') + spec.version,
            ),
          )
        }
      }
    }
  assert.equal(archive('github', 'win32', 'arm64'), undefined)
  assert.equal(archive('constructor'), undefined)
})

test('only a GitHub device URL and code reach the sign-in dialog', () => {
  const prompt =
    '! First copy your one-time code: GH12-ABCD\nOpen this URL to continue in your web browser: '
  const url = 'https://github.com/login/device'
  assert.equal(challenge('github', prompt + url + '?x=1'), undefined)
  assert.equal(challenge('github', prompt + 'https://github.com.example.org/login/device'), undefined)
  assert.equal(challenge('github', prompt + 'https://claude.ai/oauth/authorize?foo\n'), undefined)
  assert.deepEqual(challenge('github', prompt + url + '\nprivate'), { url, code: 'GH12-ABCD' })
})

test('owner-only installer refuses arbitrary packages, checks integrity before execution and retries without restarting', async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'tiny-tools-'))
  const env = { ...process.env }
  const target = checksums[process.platform + '-' + process.arch]
  const digest = target.github
  const app = express()
  const server = app.listen(0, '127.0.0.1')
  t.after(() => {
    server.close()
    rmSync(home, { recursive: true, force: true })
    target.github = digest
    for (const key of ['HOME', 'PATH', 'FOUNDRY_CODEX', 'FOUNDRY_CLAUDE', 'TINYDEPT_SERVER_DIR']) {
      if (env[key] === undefined) delete process.env[key]
      else process.env[key] = env[key]
    }
  })
  await once(server, 'listening')
  process.env.HOME = home
  process.env.PATH = home
  process.env.FOUNDRY_CODEX = process.env.FOUNDRY_CLAUDE = join(home, 'custom')
  delete process.env.TINYDEPT_SERVER_DIR
  const spec = archive('github')
  const bin = join(home, spec.exe)
  mkdirSync(dirname(bin), { recursive: true })
  writeFileSync(
    bin,
    '#!/bin/sh\necho checked > "$HOME/executed"\necho gh version ' + spec.version + '\n',
  )
  // GNU tar invokes gzip externally. Keep the installer's deliberately empty PATH.
  const data = execFileSync('/usr/bin/tar', ['-czf', '-', '-C', home, spec.exe], {
    env: { PATH: '/usr/bin:/bin' },
  })
  const nativeFetch = globalThis.fetch
  let count = 0
  t.mock.method(globalThis, 'fetch', async (url) => {
    count++
    assert.equal(url, spec.url)
    await wait(150)
    return { body: [data], url, ok: true }
  })
  let signedIn = false
  app.use(express.json())
  app.use((req, res, next) => {
    req.actor = { owner: !req.headers.member }
    req.workspace = { id: req.headers.other ? 'other' : 'default', isolated: !!req.headers.isolated }
    next()
  })
  const busy = installRoutes(app, { refreshTools: async () => {} }, () => signedIn)
  const api = (body, headers = {}) =>
    nativeFetch('http://127.0.0.1:' + server.address().port + '/api/workspaces/default/cli-tools', {
      headers: { 'Content-Type': 'application/json', ...headers },
      method: body ? 'POST' : 'GET',
      body: body ? JSON.stringify(body) : undefined,
    })
  async function finish() {
    for (let i = 0; i < 200 && busy(); i++) await wait(15)
    assert.equal(busy(), false)
    return (await api()).json()
  }
  const request = { provider: 'github' }
  assert.equal((await api(request, { member: 'yes' })).status, 403)
  assert.equal((await api(request, { other: 'yes' })).status, 403)
  assert.equal((await api({ provider: 'worker' })).status, 400)
  assert.equal((await api({ provider: 'codex' }, { isolated: 'yes' })).status, 400)
  assert.equal((await api({ provider: 'toString' })).status, 400)
  assert.equal((await api({ ...request, url: 'https://example.org' })).status, 400)
  signedIn = true
  assert.equal((await api(request)).status, 409)
  signedIn = false
  assert.equal((await api(request)).status, 202)
  assert.equal((await api(request)).status, 409)
  const failed = await finish()
  assert.equal(failed.job.failed, true)
  assert.match(failed.job.message, /integrity/)
  assert.equal(existsSync(join(home, 'executed')), false)
  target.github = 'sha256:' + createHash('sha256').update(data).digest('hex')
  assert.equal((await api(request)).status, 202)
  const ok = await finish()
  assert.equal(ok.tools.github.version, spec.version)
  assert.equal(ok.tools.github.install, null)
  assert.ok(existsSync(join(home, 'executed')))
  assert.equal(count, 2)
})
