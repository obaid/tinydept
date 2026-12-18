import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { command, probe } from '../server/cli.js'
test('API key login, logged-out CLI and missing executable never trigger inference', async () => {
  const path = mkdtempSync(join(tmpdir(), 'foundry-login-'))
  const exe = join(path, 'cli')
  try {
    process.env.FOUNDRY_CODEX = exe
    process.env.FOUNDRY_CLAUDE = exe
    assert.equal((await probe('codex')).ready, false)
    for (const [cli, status] of [
      ['codex', 'Logged in using an API key'],
      ['claude', '{"loggedIn":false}'],
      ['claude', '{"loggedIn":true,"authMethod":"apiKey","apiProvider":"firstParty"}'],
    ]) {
      writeFileSync(exe, "#!/bin/sh\necho '" + status + "'\n", { mode: 0o700 })
      assert.equal((await probe(cli)).ready, false)
      await assert.rejects(command(cli, '', false), /No API key fallback/)
    }
  } finally {
    delete process.env.FOUNDRY_CODEX
    delete process.env.FOUNDRY_CLAUDE
    rmSync(path, { recursive: true, force: true })
  }
})
