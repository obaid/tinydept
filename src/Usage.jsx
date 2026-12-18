import React from 'react'
import { money } from './common'
import './usage.css'

const sources = { claude: 'Claude estimate', rates: 'Factory rates', unpriced: 'Unpriced' }
export default function Usage({ run }) {
  const calls = run.usage || []
  if (!calls.length) return null
  const total = (key) => calls.reduce((n, c) => n + c[key], 0)
  const missing = calls.filter((c) => c.cost == null).length
  const legacy = run.tokens - total('tokens')
  return (
    <details className="entry runUsage">
      <summary>
        Usage breakdown · {calls.length} {calls.length === 1 ? 'call' : 'calls'}
        {missing > 0 ? ' · ' + missing + ' unpriced' : ''}
      </summary>
      <p>USD estimates reflect model usage. Your subscription bill may differ.</p>
      {legacy > 0 && (
        <p>Earlier calls contributed {legacy.toLocaleString()} additional tokens without a breakdown.</p>
      )}
      <dl>
        {[
          ['input', 'Input'],
          ['cached', 'Cached reads'],
          ['written', 'Cache writes'],
          ['output', 'Output'],
          ['reasoning', 'Reasoning'],
        ].map(([key, label]) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd>{total(key).toLocaleString()}</dd>
          </div>
        ))}
      </dl>
      <p>Input includes cache reads and writes. Output includes reasoning when reported.</p>
      {calls.map((c, i) => (
        <div key={i} className="usageCall">
          <div>
            <strong>
              {c.agent} · {c.kind === 'Stage' ? run.config.agents[c.step]?.stage : c.kind}
            </strong>
            <small>
              {c.cli === 'claude' ? 'Claude Code' : 'Codex'} · {c.model || 'Default model'}
            </small>
            <small>
              {c.tokens
                ? c.input.toLocaleString() +
                  ' in · ' +
                  c.cached.toLocaleString() +
                  ' cached · ' +
                  c.output.toLocaleString() +
                  ' out'
                : 'Token count unavailable'}
            </small>
          </div>
          <div>
            <strong>{money(c.cost)}</strong>
            <small>{sources[c.source]}</small>
          </div>
        </div>
      ))}
      {missing > 0 && (
        <p>
          For calls without a CLI estimate, set token rates in Settings before creating a run.
          Interrupted calls can lack usage data.
        </p>
      )}
    </details>
  )
}
