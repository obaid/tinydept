// Explicit opt-in. Consumes real CLI plan usage. Tests only synthetic input
// in a disposable checkout and never configures a remote or publishes.
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
const providers = process.argv.slice(2)
assert.ok(
  providers.length && providers.every((v) => ['codex', 'claude'].includes(v)),
  'Choose codex and/or claude explicitly.',
)
const work = mkdtempSync(join(tmpdir(), 'foundry-live-'))
const repo = join(work, 'source')
const port = 30000 + Math.floor(Math.random() * 20000)
const env = Object.fromEntries(
  [
    'PATH',
    'HOME',
    'LANG',
    'USER',
    'TMPDIR',
    'SHELL',
    'TERM',
    'CODEX_HOME',
    'CLAUDE_CONFIG_DIR',
    'FOUNDRY_CODEX',
    'FOUNDRY_CLAUDE',
  ].map((k) => [k, process.env[k]]),
)
const server = spawn(process.execPath, ['server/index.js'], {
  env: { ...env, FOUNDRY_HOME: join(work, 'state'), PORT: String(port) },
  stdio: ['ignore', 'pipe', 'inherit'],
})
const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim()
async function api(path, body, method = body ? 'POST' : 'GET') {
  const res = await fetch('http://127.0.0.1:' + port + '/api/' + path, {
    method,
    headers: { 'x-foundry': '1', 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
  })
  const text = await res.text()
  if (!res.ok) throw Error(text.slice(0, 300))
  return res.headers.get('content-type').includes('application/json') ? JSON.parse(text) : text
}
try {
  await once(server.stdout, 'data', { signal: AbortSignal.timeout(10000) })
  execFileSync('git', ['init', '-q', '-b', 'main', repo])
  writeFileSync(join(repo, 'answer.txt'), 'before\n')
  git('add', '.')
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'Fixture')
  const { runners } = await api('factories')
  for (const cli of providers) {
    try {
      assert.ok(runners[cli].ready, runners[cli].message)
      const { id } = await api('factories', { template: 'standard', name: 'Verification', repo, cli })
      const f = await api(id)
      for (const [i, a] of f.config.agents.entries()) {
        a.enabled = [2, 4].includes(i)
        a.gate = i === 2
        a.instructions =
          i === 2
            ? 'Use the file editing tool to make the requested one-line change. Do nothing else. Reply with only DONE.'
            : 'Do not edit. Check the changed file and report its exact new contents in one line.'
      }
      f.config.scorers = []
      // Synthetic USD rates to verify the fallback, not provider pricing.
      Object.assign(f.config, { inputPrice: 1, cachedInputPrice: 0.25, outputPrice: 2 })
      await api(id + '/config', f, 'PUT')
      const expected = 'verified-' + cli
      const run = await api(id + '/runs', {
        prompt:
          'The required final state is that answer.txt contains only ' +
          expected +
          ' followed by a newline.',
      })
      const path = id + '/runs/' + run.id
      console.log(cli, 'started using', runners[cli].account)
      let last,
        done = false
      for (let i = 0; i < 240; i++) {
        const r = await api(path)
        if (last !== r.status) {
          console.log(cli, r.status)
          last = r.status
        }
        if (r.status === 'Failed' || r.status === 'Cancelled') throw Error(r.error || r.status)
        if (r.status === 'Waiting') {
          const patch = await api(path + '/patch')
          assert.ok(patch.includes('+' + expected + '\n'), 'Patch lacks expected content')
          assert.equal(
            readFileSync(join(work, 'state', 'jobs', run.id, 'repo', 'answer.txt'), 'utf8'),
            expected + '\n',
          )
          console.log(cli, 'patch checked, approving fixture')
          await api(path, { action: 'approve', expected: r.updated })
        }
        if (r.status === 'Completed') {
          assert.ok(r.history.filter((h) => !h.user).length === 2)
          assert.equal(r.usage.length, 2)
          assert.equal(
            r.tokens,
            r.usage.reduce((n, c) => n + c.input + c.output, 0),
          )
          assert.equal(
            r.cost,
            r.usage.reduce((n, c) => n + c.cost, 0),
          )
          assert.ok(r.usage.every((c) => c.source === (cli === 'claude' ? 'claude' : 'rates')))
          console.log(cli, 'estimate', r.cost, r.usage[0].source)
          for (const h of r.history.filter((h) => !h.user)) {
            assert.equal(h.cli, cli)
            assert.equal(h.account, runners[cli].account)
            assert.ok(h.tokens > 0)
            console.log(cli, 'stage', h.step, h.account, h.model || 'default', h.tokens, 'tokens')
          }
          assert.ok(r.history.at(-1).text.includes(expected))
          assert.equal(git('status', '--porcelain'), '')
          assert.equal(readFileSync(join(repo, 'answer.txt'), 'utf8'), 'before\n')
          assert.ok(!r.pr)
          console.log(cli, 'PASS · source clean, no publication')
          done = true
          break
        }
        await wait(1000)
      }
      assert.ok(done, 'Timeout')
    } catch (e) {
      console.error(cli, 'FAIL', e.message.slice(0, 700))
      process.exitCode = 1
    }
  }
} finally {
  if (server.exitCode == null && server.signalCode == null) {
    server.kill()
    await once(server, 'exit')
  }
  rmSync(work, { recursive: true, force: true })
}
