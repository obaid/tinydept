import React, { useEffect, useState } from 'react'
import { Plus, X } from '@phosphor-icons/react'
import { api, Select } from './common'

export function GitHubLabels({ projectId, labels, set }) {
  const [options, setOptions] = useState(null)
  const [query, setQuery] = useState('')
  const filtered = Boolean(labels)
  useEffect(() => {
    if (!projectId || !filtered) return
    let current = true
    setOptions(null)
    api(projectId + '/github-labels')
      .then((names) => current && setOptions(names))
      .catch(() => current && setOptions(false))
    return () => {
      current = false
    }
  }, [projectId, filtered])

  const selected = new Set(labels?.map((name) => name.toLowerCase()))
  const term = query.trim().toLowerCase()
  const choices = (options || []).filter(
    (name) => !selected.has(name.toLowerCase()) && name.toLowerCase().includes(term),
  )
  const full = labels?.length >= 50
  function add(name) {
    if (!name || full || selected.has(name.toLowerCase())) return
    set([...labels, name])
    setQuery('')
  }
  return (
    <div className="issueFilter">
      <label>
        Issues to pick up
        <Select
          label="Issues to pick up"
          value={filtered ? 'labels' : 'all'}
          onChange={(v) => {
            setQuery('')
            set(v === 'labels' ? [] : undefined)
          }}
        >
          <option value="all">All issues</option>
          <option value="labels">Specific labels</option>
        </Select>
      </label>
      {filtered && (
        <>
          <p>Match any selected label. Adding one to an open issue later also sends it to the Inbox.</p>
          {!!labels.length && (
            <div className="labelPills">
              {labels.map((name) => (
                <button
                  type="button"
                  key={name}
                  aria-label={'Remove label ' + name}
                  onClick={() => set(labels.filter((item) => item !== name))}
                >
                  <span>{name}</span>
                  <X size={13} />
                </button>
              ))}
            </div>
          )}
          {full ? (
            <p>50 labels selected. Remove one to add another.</p>
          ) : (
            <>
              <div className="flex">
                <input
                  className="grow"
                  aria-label="GitHub label"
                  maxLength={100}
                  autoComplete="off"
                  placeholder={projectId ? 'Find or enter a label' : 'Enter a label name'}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  ref={(input) =>
                    input?.setCustomValidity(
                      term ? 'Add this label or clear the search before saving.' : '',
                    )
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault()
                      add(query.trim())
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn"
                  disabled={!term || selected.has(term)}
                  onClick={() => add(query.trim())}
                >
                  <Plus />
                  Add
                </button>
              </div>
              {projectId && options === null && <p role="status">Loading repository labels…</p>}
              {projectId && options === false && (
                <p role="status">Couldn’t load labels. Enter the exact GitHub name above.</p>
              )}
              {projectId && !!choices.length && (
                <div className="labelPills suggestions">
                  {choices.map((name) => (
                    <button
                      type="button"
                      key={name}
                      aria-label={'Select label ' + name}
                      onClick={() => add(name)}
                    >
                      <Plus size={13} />
                      <span>{name}</span>
                    </button>
                  ))}
                </div>
              )}
              {selected.has(term) ? (
                <p>Already selected.</p>
              ) : (
                projectId &&
                Array.isArray(options) &&
                term &&
                !choices.length && (
                  <p>No match in this repository. Adding a name here won’t create a label on GitHub.</p>
                )
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}

export function LabelSummary({ automation }) {
  const names = automation.githubLabels
  return (
    <p className="labelSummary">
      {names?.length === 1
        ? 'Only ' + names[0]
        : names
          ? 'Any label · ' + names.join(' / ')
          : 'All issues'}
    </p>
  )
}
