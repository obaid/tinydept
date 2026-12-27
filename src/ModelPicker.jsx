import React, { useEffect, useState } from 'react'
import { api, Select } from './common'

const custom = ':custom'
const suggestions = {
  codex: ['gpt-6.2-sol', 'gpt-6.1-terra', 'gpt-6-luna'],
  claude: ['opus', 'sonnet', 'haiku'],
}

export default function ModelPicker({ factory, cli, label, value = '', onChange }) {
  const [catalog, setCatalog] = useState(null)
  const [editing, setEditing] = useState(false)
  useEffect(() => {
    let current = true
    api(factory + '/models/' + cli)
      .catch(() => null)
      .then((result) => {
        if (!current) return
        setCatalog(
          result?.models?.length
            ? result
            : {
                source: 'suggested',
                models: suggestions[cli].map((id) => ({ id, name: id })),
              },
        )
      })
    return () => {
      current = false
    }
  }, [factory, cli])

  const models = catalog?.models || []
  const selected = models.find((m) => m.id === value)
  const manual = editing || !!(catalog && value && !selected)
  const alias = cli === 'claude' && selected && !selected.id.startsWith('claude-')
  const provider = cli === 'claude' ? 'Claude Code' : 'Codex'
  function choose(next) {
    setEditing(next === custom)
    // A manual choice starts empty even if the CLI is still loading its catalog.
    onChange(next === custom ? '' : next)
  }
  return (
    <>
      <label>
        {label}
        <Select label={label} value={manual ? custom : value} onChange={choose}>
          <option value="">CLI default</option>
          {!catalog && value && <option value={value}>{value}</option>}
          {!catalog && <option disabled>Loading models…</option>}
          {catalog && (
            <optgroup label={catalog.source === 'suggested' ? 'Common choices' : provider}>
              {models.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                  {cli === 'claude' && !id.startsWith('claude-') && name !== id ? ' (alias)' : ''}
                </option>
              ))}
            </optgroup>
          )}
          <option value={custom}>Custom model ID…</option>
        </Select>
      </label>
      {manual ? (
        <label className="customModel">
          Custom model ID
          <input
            autoFocus={editing}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            required
            maxLength={90}
            pattern="[a-zA-Z0-9_][a-zA-Z0-9_.\x2d]*"
            title="Start with a letter, number or underscore. Use letters, numbers, underscores, dots or hyphens."
            placeholder={'Enter an ID supported by ' + provider}
            value={value}
            onChange={(e) => {
              setEditing(true)
              onChange(e.target.value)
            }}
          />
        </label>
      ) : (
        <small className="modelHint" role="status">
          {selected && selected.name !== value && <code>{value}</code>}
          {alias && catalog.source !== 'suggested'
            ? 'This alias follows Claude Code updates.'
            : !catalog
              ? 'Checking ' + provider + ' models…'
              : catalog.source === 'suggested'
                ? 'Couldn’t load the CLI list. Check these suggestions against your plan.'
                : catalog.source === 'bundled'
                  ? 'Models bundled with Codex. Access depends on your plan.'
                  : 'Model access depends on your ' + provider + ' account.'}
        </small>
      )}
    </>
  )
}
