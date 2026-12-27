import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  readFileSync,
  rmSync,
  readdirSync,
  statSync,
  realpathSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { createServer } from 'node:net'
import { randomBytes } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { checkOrigin, serviceUnit, workerTag } from '../server/deploy.js'
import { controlRequest } from '../server/deployment.js'
import { serverVault } from '../server/server-vault.js'

function temp(t) {
  const home = realpathSync(mkdtempSync('/tmp/td-server-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  return home
}

test('HTTPS requires a canonical bare origin and a fixed service command', () => {
  for (const value of [
    'https://example.org/',
    'http://example.org',
    'https://user@example.org',
    'https://example.org?x',
    'https://example.org\n',
  ])
    assert.throws(() => checkOrigin(value))
  assert.equal(checkOrigin('https://example.org:4433'), 'https://example.org:4433')
  assert.throws(() => serviceUnit('/tmp/app\nExecStart=/bin/false', '/home/test'))
  const unit = serviceUnit('/home/me/my app 20%', '/home/test')
  assert.match(unit, /WorkingDirectory=\/home\/me\/my app 20%%/)
  assert.match(unit, /Restart=on-failure/)
  assert.doesNotMatch(unit, /npx|Bearer|token/)
  assert.match(workerTag('.'), /^tinydept-worker:[a-f0-9]{16}$/)
})

test('headless integration storage protects tokens and binds them to this connection', async (t) => {
  const dir = temp(t)
  writeFileSync(join(dir, 'credentials.key'), randomBytes(32), { mode: 0o600 })
  const vault = serverVault(dir, 'one')
  const data = { token: 'secret-for-storage-test', appToken: 'test' }
  await vault.put(data)
  const encrypted = readFileSync(join(dir, 'one.enc'))
  assert.ok(!encrypted.includes(data.token))
  assert.deepEqual(await vault.read(), data)
  writeFileSync(join(dir, 'two.enc'), encrypted, { mode: 0o600 })
  await assert.rejects(() => serverVault(dir, 'two').read(), /Restore/)
  await vault.remove()
  assert.deepEqual(await vault.read(), {})
})

test(
  'deployed project requires a one-time claim, isolates CLI/MCP and survives restart',
  { skip: process.getuid() === 0 },
  async (t) => {
    const home = temp(t)
    const cwd = join(home, 'project')
    mkdirSync(cwd)
    const cli = resolve('bin/tinydept.js')
    const env = {
      HOME: home,
      PATH: home + ':' + process.env.PATH,
      FOUNDRY_UPDATE_CHECK: '0',
      GIT_CONFIG_GLOBAL: '/dev/null',
    }
    const options = { cwd, env, encoding: 'utf8', stdio: 'pipe', timeout: 15000 }
    const git = (...args) => execFileSync('git', args, options)
    git('init', '-q', '-b', 'main')
    git(
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.invalid',
      'commit',
      '--allow-empty',
      '-qm',
      'test',
    )
    writeFileSync(join(home, 'docker'), '#!/bin/sh\necho no-session\n', { mode: 0o700 })
    writeFileSync(join(home, 'gh'), '#!/bin/sh\nexit 1\n', { mode: 0o700 })
    const command = (...args) => execFileSync(process.execPath, [cli, ...args], options)
    const s = createServer().listen(0, '127.0.0.1')
    await once(s, 'listening')
    const port = s.address().port
    s.close()
    const address = 'http://127.0.0.1:' + port
    const marker = join(cwd, '.tinydept/.local/instance.json')
    const args = ['deploy', '--foreground', '--port', String(port)]
    assert.match(command(...args, '--check'), /Preflight complete/)
    assert.ok(!existsSync(marker))
    let child
    const stop = async () => {
      if (child && child.exitCode === null && !child.signalCode) {
        child.kill('SIGTERM')
        await once(child, 'exit')
      }
    }
    async function start(...extra) {
      let output = ''
      child = spawn(process.execPath, [cli, ...args, ...extra], { cwd, env })
      child.stdout.on('data', (b) => (output += b))
      child.stderr.on('data', (b) => (output += b))
      for (let i = 0; i < 160 && !existsSync(marker) && child.exitCode === null; i++) await delay(80)
      assert.ok(existsSync(marker), output.replace(/[a-f0-9]{64}/g, '…'))
      return output.match(/^([a-f0-9]{64})$/m)?.[1]
    }
    const api = (path, body, headers = {}) =>
      fetch(address + '/api/' + path, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', 'X-Foundry': '1', ...headers },
        body: body && JSON.stringify(body),
      })
    const login = (key) => api('login', {}, { Authorization: 'Bearer ' + key })
    try {
      const code = await start()
      assert.ok(code)
      assert.equal((await api('factories')).status, 401)
      assert.equal(
        (await api('project/identity', null, { Origin: 'https://other.invalid' })).status,
        403,
      )
      assert.equal((await api('project/mcp', {})).status, 401)
      assert.equal((await login('incorrect')).status, 401)
      const claim = await login(code)
      assert.equal(claim.headers.get('set-cookie'), null)
      const { accessKey } = await claim.json()
      assert.ok(accessKey && accessKey !== code)
      assert.equal((await login(code)).status, 401)
      const session = await login(accessKey)
      const headers = { cookie: session.headers.get('set-cookie').split(';')[0] }
      const root = await (await api('factories', null, headers)).json()
      assert.ok(root.selfHosted && root.actor.owner && !root.actor.local && root.workspaces[0].isolated)
      assert.equal((await api('project/runner', { isolated: false }, headers)).status, 400)
      const { id } = await (
        await api(
          'project/setup',
          {
            name: 'Server',
            template: 'standard',
            cli: 'codex',
            spec: true,
            review: true,
            delivery: 'patch',
          },
          headers,
        )
      ).json()
      assert.ok(id)
      assert.match(command('deploy', 'status'), /Running/)
      assert.match(command('status'), /Server/)
      assert.throws(() => command('deploy', 'reset-owner'), /Stop the server/)
      const parent = join(home, '.local/share/tinydept/servers')
      const dir = join(parent, readdirSync(parent)[0])
      const file = join(dir, 'accounts.json')
      assert.equal(statSync(file).mode & 0o777, 0o600)
      assert.ok(!readFileSync(file, 'utf8').includes(accessKey))
      await assert.rejects(() =>
        controlRequest(join(dir, 'cli.sock'), 'workspaces/default/members', { name: 'bad' }),
      )
      const mcp = new Client({ name: 'test', version: '1' })
      await mcp.connect(
        new StdioClientTransport({ command: process.execPath, args: [cli, 'mcp'], cwd, env }),
      )
      try {
        const reply = await mcp.callTool({
          name: 'factory_create_run',
          arguments: {
            title: 'Server request',
            task: 'Inspect the README.',
            reason: 'Check the CLI approval queue.',
          },
        })
        assert.ok(JSON.parse(reply.content[0].text).needsApproval)
      } finally {
        await mcp.close()
      }
      assert.match(command('status'), /#1/)
      assert.equal(
        (
          await api(
            'project/mcp',
            { list: true, instance: JSON.parse(readFileSync(marker)).id },
            headers,
          )
        ).status,
        403,
      )
      const { token } = await (
        await api('workspaces/default/members', { role: 'viewer', name: 'Viewer' }, headers)
      ).json()
      const viewer = { cookie: (await login(token)).headers.get('set-cookie').split(';')[0] }
      assert.equal((await api(id + '/runs', { prompt: 'no' }, viewer)).status, 403)
      await stop()
      assert.throws(() => command('start', '--no-open'), /self-hosted project/)
      assert.throws(() => command(...args, '--native'), /This service uses Docker/)
      assert.equal(await start(), undefined)
      assert.equal((await login(code)).status, 401)
      assert.equal((await login(accessKey)).status, 200)
      assert.equal((await api('factories', null, headers)).status, 401)
      assert.match(command('status'), /#1/)
      await stop()
      const fresh = command('deploy', 'reset-owner').match(/^([a-f0-9]{64})$/m)[1]
      await start('--origin', 'https://factory.example.org')
      assert.equal((await login(accessKey)).status, 403)
      const fileData = JSON.parse(readFileSync(file))
      assert.ok(fileData[0].claimUntil)
      await stop()
      await start('--ssh')
      assert.equal((await login(accessKey)).status, 401)
      assert.ok((await (await login(fresh)).json()).accessKey)
    } finally {
      await stop()
    }
  },
)
