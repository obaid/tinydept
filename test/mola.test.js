import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { runTests } from '../server/test-run.js'
import { config, defaults } from '../server/schema.js'
import { environmentFor, machineAccess } from '../src/groups.js'
import { probeMachine, verificationTarget, withMachine } from '../server/mola.js'

test('verification environments inherit independently, reject unknown hosts, and need local consent', () => {
  const original = config.parse(defaults())
  assert.equal(environmentFor(original, original.agents[0]), 'runner')
  const c = structuredClone(original)
  c.verificationEnvironment = 'mola-core'
  c.agents[1].verificationEnvironment = 'mola-cloud'
  c.agents[2].verificationEnvironment = 'runner'
  const copy = config.parse(c)
  assert.deepEqual(machineAccess(copy), ['mola-cloud', 'mola-core'])
  const r = { config: copy, verificationAccess: ['mola-core'] }
  assert.equal(verificationTarget(r, copy.agents[0]), 'mola-core')
  assert.throws(() => verificationTarget(r, copy.agents[1]), /Confirm Mola Cloud/)
  assert.equal(verificationTarget(r, copy.agents[2]), undefined)
  assert.throws(() => verificationTarget({ config: copy }, copy.agents[0]), /Confirm Mola Core/)
  assert.throws(() => config.parse({ ...c, verificationEnvironment: 'http://localhost' }))
  c.agents[0].verificationEnvironment = 'custom'
  assert.throws(() => config.parse(c))
  assert.equal(environmentFor(original, original.agents[1]), 'runner')
})

function mock(t, respond) {
  const old = process.env.MOLA_TOKEN
  process.env.MOLA_TOKEN = 'test-provider-token'
  t.after(() => {
    if (old === undefined) delete process.env.MOLA_TOKEN
    else process.env.MOLA_TOKEN = old
  })
  return t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.headers.Authorization, 'Bearer test-provider-token')
    assert.equal(options.redirect, 'error')
    assert.ok(url.startsWith('https://cloud.mola.sh/api/v1/computers'))
    const data = await respond(url, options)
    return data instanceof Response ? data : Response.json({ data })
  })
}
test('Cloud probes are read only, denied calls do not leak provider errors or retry locally', async (t) => {
  const f = mock(t, (_, opts) => {
    assert.equal(opts.method, 'GET')
    return new Response('sensitive secret', { status: 401 })
  })
  await assert.rejects(
    probeMachine('mola-cloud'),
    (e) => e.message.includes('401') && !e.message.includes('secret'),
  )
  assert.equal(f.mock.callCount(), 1)
})
test('Cloud uses fresh expiring computers and always destroys them, even on cancellation', async (t) => {
  const calls = []
  const controller = new AbortController()
  const ids = new Set()
  mock(t, (url, o) => {
    calls.push(o.method)
    if (o.method === 'POST') {
      const b = JSON.parse(o.body)
      assert.equal(b.on_expire, 'delete')
      assert.equal(b.ttl_minutes, 15)
      assert.equal(o.headers['Idempotency-Key'], b.external_id)
      ids.add(b.external_id)
      assert.ok(!o.body.includes('test-provider-token'))
      return { id: 'trial' }
    }
    assert.ok(url.endsWith('/trial'))
    if (o.method === 'DELETE') assert.equal(o.signal.aborted, false)
    return { status: 'ready' }
  })
  await assert.rejects(
    withMachine('mola-cloud', controller.signal, async (_, signal) => {
      controller.abort()
      signal.throwIfAborted()
    }),
    { name: 'AbortError' },
  )
  await assert.rejects(
    withMachine('mola-cloud', undefined, () => {
      throw Error('check failed')
    }),
    /check failed/,
  )
  assert.equal(ids.size, 2)
  assert.deepEqual(calls, ['POST', 'GET', 'DELETE', 'POST', 'GET', 'DELETE'])
})
test('cancelled requests never allocate a computer', async (t) => {
  const f = mock(t, () => {})
  await assert.rejects(
    withMachine('mola-cloud', AbortSignal.abort(), () => {}),
    { name: 'AbortError' },
  )
  assert.equal(f.mock.callCount(), 0)
})

test('an aborted queue slot releases immediately without admitting the next check early', async (t) => {
  let active = 0,
    created = 0
  mock(t, (_, o) => {
    if (o.method === 'POST') {
      assert.equal(active, 0)
      active++
      return { id: 'trial-' + ++created }
    }
    if (o.method === 'DELETE') active--
    return { status: 'ready' }
  })
  const entered = Promise.withResolvers()
  const done = Promise.withResolvers()
  const first = withMachine('mola-cloud', undefined, async () => {
    entered.resolve()
    await done.promise
  })
  await entered.promise
  const controller = new AbortController()
  const second = withMachine('mola-cloud', controller.signal, () => assert.fail())
  controller.abort()
  await assert.rejects(second, { name: 'AbortError' })
  const third = withMachine('mola-cloud', undefined, () => true)
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(created, 1)
  done.resolve()
  await Promise.all([first, third])
  assert.equal(created, 2)
  assert.equal(active, 0)
})

test('a failed snapshot cannot allocate a computer, and a failed boot still deletes it', async (t) => {
  const calls = []
  mock(t, (_, o) => {
    calls.push(o.method)
    return o.method === 'POST' ? { id: 'fresh' } : { status: 'failed' }
  })
  await assert.rejects(
    withMachine(
      'mola-cloud',
      undefined,
      () => assert.fail(),
      () => {
        throw Error('oversize')
      },
    ),
    /oversize/,
  )
  assert.deepEqual(calls, [])
  await assert.rejects(
    withMachine('mola-cloud', undefined, () => assert.fail()),
    /did not become ready/,
  )
  assert.deepEqual(calls, ['POST', 'GET', 'DELETE'])
})

test('Cloud verifies a filtered Git tree and keeps the saved command out of the transport shell', async (t) => {
  const repo = mkdtempSync(join(tmpdir(), 'tinydept-mola-'))
  t.after(() => rmSync(repo, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim()
  git('init', '-q')
  mkdirSync(join(repo, 'config'))
  for (const name of ['.env', 'config/.env.prod', 'config/key.pem', 'config/.npmrc', 'id_ed25519'])
    writeFileSync(join(repo, name), 'private-credential')
  writeFileSync(join(repo, 'relay.txt'), 'committed input')
  git('add', '-f', '.')
  const tree = git('write-tree')
  writeFileSync(join(repo, 'relay.txt'), 'uncommitted input')
  const command = 'npm test && echo "request marker"'
  const chunks = []
  const commands = []
  let saved,
    deleted = false
  mock(t, (_, o) => {
    if (o.method === 'DELETE') {
      deleted = true
      return {}
    }
    if (o.method === 'GET') return { status: 'ready' }
    const b = JSON.parse(o.body)
    if (!b.action) return { id: 'ci-test' }
    if (b.action === 'write_file') {
      const bytes = Buffer.from(b.content, 'base64')
      if (b.path.includes('/source.tgz.')) chunks.push(bytes)
      if (b.path.includes('/request.json.')) saved = JSON.parse(bytes)
      return {}
    }
    if (b.action === 'exec') {
      commands.push(b.command)
      return { exit_code: 0 }
    }
    assert.equal(b.action, 'read_file')
    return {
      content_base64: Buffer.from(JSON.stringify({ exit: 1, output: 'A test failed' })).toString(
        'base64',
      ),
    }
  })
  const result = await runTests({
    repo,
    tree,
    command,
    environment: 'mola-cloud',
    signal: new AbortController().signal,
  })
  assert.equal(result.exit, 1)
  assert.equal(result.environment, 'mola-cloud')
  assert.equal(result.tree, tree)
  assert.equal(deleted, true)
  assert.equal(saved.command, command)
  assert.doesNotMatch(commands.join(' '), /request marker|test-provider-token/)
  const content = gunzipSync(Buffer.concat(chunks)).toString()
  assert.match(content, /committed input/)
  assert.doesNotMatch(content, /private-credential|uncommitted input/)
})

test('Cloud waits for 202 deletion to finish and retries capacity with one idempotency key', async (t) => {
  const keys = []
  let deleting = false
  const calls = []
  mock(t, (url, options) => {
    calls.push(options.method)
    if (options.method === 'POST') {
      keys.push(options.headers['Idempotency-Key'])
      if (keys.length === 1) return new Response(null, { status: 503 })
      return { id: 'cloud-check' }
    }
    assert.ok(url.endsWith('/cloud-check'))
    if (options.method === 'DELETE') {
      deleting = true
      return new Response(null, { status: 202 })
    }
    if (deleting)
      return calls.length === 5 ? { status: 'deleting' } : new Response(null, { status: 404 })
    return { status: 'ready' }
  })
  assert.equal(await withMachine('mola-cloud', undefined, () => 'done'), 'done')
  assert.ok(keys[0])
  assert.equal(keys[0], keys[1])
  assert.deepEqual(calls, ['POST', 'POST', 'GET', 'DELETE', 'GET', 'GET'])
})

test('a 503 during a guest action is not replayed', async (t) => {
  const calls = []
  mock(t, (url, options) => {
    calls.push(options.method)
    if (url.endsWith('/actions')) return new Response(null, { status: 503 })
    return options.method === 'POST' ? { id: 'trial' } : { status: 'ready' }
  })
  await assert.rejects(
    withMachine('mola-cloud', undefined, (act) => act({ action: 'exec', command: 'test' })),
    /503/,
  )
  assert.deepEqual(calls, ['POST', 'GET', 'POST', 'DELETE'])
})
