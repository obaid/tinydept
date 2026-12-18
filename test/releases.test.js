import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createReleaseCheck, currentVersion, reopenMessage } from '../server/releases.js'

const metadata = (version, name = '@obaidahmed/foundry') => Response.json({ name, version })
test('dashboard checks are shared, rate limited and retain the last valid version on failure', async () => {
  let time = 1000,
    calls = 0
  const check = createReleaseCheck({
    disabled: false,
    now: () => time,
    request: async (url, options) => {
      calls++
      assert.equal(url, 'https://registry.npmjs.org/@obaidahmed/foundry/latest')
      assert.equal(options.redirect, 'error')
      assert.ok(options.signal)
      if (calls === 2) throw Error('offline')
      return metadata(calls === 1 ? '99.1.0' : currentVersion)
    },
  })
  const pending = check.check()
  assert.ok(check.state().checking)
  assert.equal(check.check(true), pending)
  await pending
  assert.ok(check.state().available)
  await check.check(true)
  assert.equal(calls, 1)
  time += 60001
  await check.check()
  assert.equal(calls, 1)
  await check.check(true)
  assert.equal(calls, 2)
  assert.ok(check.state().failed)
  assert.equal(check.state().checkedAt, 1000)
  assert.equal(check.state().latest, '99.1.0')
  time += 15 * 60000
  await check.check()
  assert.equal(check.state().available, false)
  assert.equal(check.state().failed, false)
  time += 6 * 3600000
  await check.check()
  assert.equal(calls, 4)
})
test('version checks respect offline mode and reject unexpected releases', async () => {
  let requested = false
  const offline = createReleaseCheck({
    disabled: true,
    request: () => {
      requested = true
    },
  })
  await offline.check(true)
  await offline.check()
  assert.equal(requested, false)
  assert.equal(offline.state().current, currentVersion)
  for (const result of [
    metadata('10.0.0-rc.1'),
    metadata('10.0.0', 'other'),
    metadata('10.0.0 && echo foo'),
    new Response(null, { status: 503 }),
  ]) {
    const releases = createReleaseCheck({ disabled: false, request: async () => result })
    await releases.check()
    assert.ok(releases.state().failed)
    assert.equal(releases.state().latest, null)
    assert.equal(releases.state().available, false)
  }
})
test('reopening distinguishes legacy, older, current and newer servers and uses numeric ordering', () => {
  const msg = (version, latest) => reopenMessage('http://127.0.0.1:4173', { version, latest })
  assert.match(msg(), /version unknown/)
  assert.match(msg('0.0.1'), /older instance/)
  assert.match(msg('0.0.1'), /Ctrl\+C/)
  assert.ok(msg('0.0.1').includes('npx @obaidahmed/foundry@' + currentVersion))
  assert.doesNotMatch(msg(currentVersion), /older instance|Ctrl\+C/)
  assert.doesNotMatch(msg('99.10.0', '99.9.0'), /older instance|Ctrl\+C/)
  assert.match(msg('99.9.0', '99.10.0'), /npx @obaidahmed\/foundry@99\.10\.0/)
  assert.doesNotMatch(msg('bad\nversion', '99.0.0;bad'), /bad/)
})

test('supported local dashboards offer an in-app restart when a release is available', () => {
  const message = reopenMessage('http://127.0.0.1:4173', {
    version: '0.2.5',
    latest: '99.10.0',
    update: {},
  })
  assert.match(message, /Update and restart/)
  assert.doesNotMatch(message, /Ctrl\+C/)
})
