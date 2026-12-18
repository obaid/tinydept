import { test } from 'node:test'
import assert from 'node:assert/strict'
import { meter, partialCost } from '../server/usage.js'

test('Claude reads final cumulative USD once, including error responses, with separate cache tokens', () => {
  const usage = meter('claude', { inputPrice: 1, outputPrice: 10 })
  usage.read({ type: 'assistant', usage: { input_tokens: 100 } })
  const first = {
    type: 'result',
    result_index: 0,
    total_cost_usd: 0.025,
    usage: {
      input_tokens: 5,
      cache_read_input_tokens: 200,
      cache_creation_input_tokens: 40,
      output_tokens: 30,
      output_tokens_details: { thinking_tokens: 10 },
    },
  }
  usage.read(first)
  usage.read(first)
  usage.read({
    type: 'result',
    result_index: 1,
    is_error: true,
    total_cost_usd: 0.03,
    usage: { input_tokens: 3, output_tokens: 2 },
  })
  assert.deepEqual(usage.result(), {
    input: 248,
    output: 32,
    cached: 200,
    written: 40,
    reasoning: 10,
    cost: 0.03,
    tokens: 280,
    source: 'claude',
  })
})
test('Codex cache and reasoning tokens are subsets, with configurable rates', () => {
  const usage = meter('codex', { inputPrice: 2, cachedInputPrice: 0.5, outputPrice: 10 })
  usage.read({
    type: 'turn.completed',
    usage: {
      input_tokens: 1000,
      cached_input_tokens: 800,
      cache_write_input_tokens: 30,
      output_tokens: 50,
      reasoning_output_tokens: 35,
    },
  })
  usage.read({ type: 'turn.completed', usage: { input_tokens: 100, output_tokens: 10 } })
  assert.deepEqual(usage.result(), {
    input: 1100,
    cached: 800,
    written: 30,
    output: 60,
    reasoning: 35,
    tokens: 1160,
    cost: 0.0016,
    source: 'rates',
  })
})
test('Missing prices remain unknown, mixed coverage stays partial and invalid data cannot skew totals', () => {
  const usage = meter('codex', {})
  usage.read({
    type: 'turn.completed',
    usage: { input_tokens: 10, cached_input_tokens: 32, output_tokens: -100 },
  })
  assert.equal(usage.result().cost, null)
  assert.equal(usage.result().tokens, 10)
  const known = { cost: 0.002, tokens: 20 }
  assert.equal(partialCost({ ...known, usage: [known] }), false)
  assert.equal(partialCost({ ...known, tokens: 30, usage: [known, usage.result()] }), true)
  const fallback = meter('claude', { inputPrice: 1 })
  fallback.read({ type: 'result', total_cost_usd: 'bad', usage: { input_tokens: 500 } })
  assert.equal(fallback.result().cost, 0.0005)
})
