// One factory invocation starts a fresh CLI session. Only terminal usage events
// are authoritative. Assistant/tool messages can repeat the same token counts.
const count = (value) => (Number.isSafeInteger(value) && value >= 0 ? value : 0)
const usd = (value) => Number.isFinite(value) && value >= 0

export function meter(cli, config) {
  const row = { input: 0, cached: 0, written: 0, output: 0, reasoning: 0 }
  let estimate = null
  const seen = new Set()
  return {
    read(event) {
      const claude = cli === 'claude'
      if (event.type !== (claude ? 'result' : 'turn.completed')) return
      if (claude && usd(event.total_cost_usd) && (estimate == null || event.total_cost_usd > 0))
        estimate = event.total_cost_usd
      const u = event.usage
      if (!u) return
      if (claude && event.result_index != null) {
        if (seen.has(event.result_index)) return
        seen.add(event.result_index)
      }
      const input = count(u.input_tokens),
        output = count(u.output_tokens)
      // Codex includes cached and reasoning tokens in the respective totals.
      // Claude reports cache reads and writes separately from ordinary input.
      const cached = claude
        ? count(u.cache_read_input_tokens)
        : Math.min(input, count(u.cached_input_tokens))
      const written = claude
        ? count(u.cache_creation_input_tokens)
        : Math.min(input - cached, count(u.cache_write_input_tokens))
      row.input += input + (claude ? cached + written : 0)
      row.output += output
      row.cached += cached
      row.written += written
      row.reasoning += Math.min(
        output,
        count(claude ? u.output_tokens_details?.thinking_tokens : u.reasoning_output_tokens),
      )
    },
    result() {
      const tokens = row.input + row.output
      if (estimate != null) return { ...row, tokens, cost: estimate, source: 'claude' }
      const { inputPrice = 0, outputPrice = 0, cachedInputPrice = inputPrice } = config
      if (tokens && (inputPrice || outputPrice || cachedInputPrice)) {
        const cost =
          ((row.input - row.cached) * inputPrice +
            row.cached * cachedInputPrice +
            row.output * outputPrice) /
          1e6
        return { ...row, tokens, cost, source: 'rates' }
      }
      return { ...row, tokens, cost: null, source: 'unpriced' }
    },
  }
}

export function partialCost(run) {
  if (run.cost == null) return false
  const calls = run.usage || []
  return (
    calls.some((c) => c.cost == null) ||
    (calls.length > 0 && calls.reduce((n, c) => n + c.tokens, 0) < run.tokens)
  )
}
