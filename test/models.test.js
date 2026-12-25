import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { command, runnerStatus } from '../server/cli.js'
import { modelCatalog, parseModels } from '../server/models.js'

test('catalogs omit hidden, duplicate and unsafe IDs, CLI context and unrelated responses', () => {
  const codex = JSON.stringify({
    models: [
      { slug: 'pinned.2', visibility: 'list', display_name: 'Planner', instructions: 'private' },
      { slug: 'pinned.2', visibility: 'list' },
      { slug: 'hidden', visibility: 'hide' },
      { slug: '--flag', visibility: 'list' },
      { slug: 'a'.repeat(91), visibility: 'list' },
      { slug: 'bad id', visibility: 'list' },
      { slug: 'plain', visibility: 'list', display_name: 'private@example.test' },
    ],
  })
  assert.deepEqual(parseModels('codex', codex), [
    { id: 'pinned.2', name: 'Planner' },
    { id: 'plain', name: 'plain' },
  ])
  const reply = (id, value) =>
    JSON.stringify({
      type: 'control_response',
      response: {
        request_id: id,
        subtype: 'success',
        response: {
          email: 'private@example.test',
          models: [{ value: 'default' }, { value, displayName: 'Sonnet', description: 'private' }],
        },
      },
    })
  assert.deepEqual(
    parseModels('claude', [reply('other', 'ignore'), reply('models', 'sonnet')].join('\n')),
    [{ id: 'sonnet', name: 'Sonnet' }],
  )
})

test('discover models in CLI fixtures and pass exact saved IDs to execution', async () => {
  process.env.FOUNDRY_CODEX = resolve('test/fake-codex')
  process.env.FOUNDRY_CLAUDE = resolve('test/fake-claude')
  process.env.OPENAI_API_KEY = process.env.ANTHROPIC_API_KEY = 'must-not-be-forwarded'
  for (const [cli, id] of [
    ['codex', 'codex-planner'],
    ['claude', 'sonnet'],
  ]) {
    const [catalog, cached] = await Promise.all([modelCatalog(cli), modelCatalog(cli)])
    assert.equal(catalog, cached)
    assert.equal(catalog.source, 'cli')
    assert.equal(catalog.models[0].id, id)
    for (const value of [id, 'my-model_1.2', '']) {
      const { args } = await command(cli, value, false)
      const pos = args.indexOf('--model')
      if (value) {
        assert.ok(pos >= 0)
        assert.equal(args[pos + 1], value)
      } else assert.equal(pos, -1)
    }
  }
  process.env.FOUNDRY_CODEX = process.env.FOUNDRY_CLAUDE = resolve('test/absent-cli')
  await runnerStatus(true)
  for (const cli of ['codex', 'claude']) {
    assert.deepEqual(await modelCatalog(cli), { source: 'unavailable', models: [] })
  }
})
