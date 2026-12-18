import React, { useState } from 'react'
import { blueprints, configuredAgents } from './blueprints'
import { Form, Modal, Submit, useApp } from './common'
import AgentAvatar from './AgentAvatar'

export default function BlueprintLibrary({ save }) {
  const { f } = useApp()
  const [chosen, select] = useState(blueprints[0])
  const current = f.config.agents
  const reviewer =
    current.find((a) => a.enabled && !a.write && /review|verify|fact check/i.test(a.stage))?.cli ||
    localStorage.getItem('build:' + f.id)
  const primary = current.find((a) => a.enabled && a.write) || current.find((a) => a.enabled)
  const additions = configuredAgents(
    chosen.agents,
    primary.cli,
    ['codex', 'claude'].includes(reviewer) ? reviewer : undefined,
  )
  const duplicate = additions.find((a) =>
    current.some((c) => c.stage.toLowerCase() === a.stage.toLowerCase()),
  )
  const error = duplicate
    ? 'A stage named ' + duplicate.stage + ' already exists. Rename it or choose another blueprint.'
    : current.length + additions.length > 24
      ? 'A pipeline can have at most 24 agents.'
      : ''
  return (
    <Modal title="Blueprint library" wide>
      <p>
        Choose a starting point to add after your existing stages. Only future runs use the new agents.
      </p>
      <Form
        submit={() => {
          if (!error) save({ ...f.config, agents: [...current, ...additions] })
        }}
      >
        <div className="blueprintLibrary">
          <div className="libraryChoices" role="group" aria-label="Blueprints">
            {blueprints.map((b) => (
              <button
                type="button"
                key={b.id}
                aria-pressed={chosen.id === b.id}
                onClick={() => select(b)}
              >
                <b>{b.name}</b>
                <small>
                  {b.agents.length} {b.agents.length === 1 ? 'agent' : 'agents'} ·{' '}
                  {b.agents.some((a) => a.write) ? 'Can edit' : 'Read only'}
                </small>
              </button>
            ))}
          </div>
          <div className="libraryDetail" aria-live="polite">
            <h3>{chosen.name}</h3>
            <p>{chosen.description}</p>
            <small>After {current.at(-1).stage}</small>
            {additions.map((a) => (
              <details key={a.stage}>
                <summary>
                  <AgentAvatar name={a.name} size={26} />
                  <span>
                    <b>
                      {a.stage} · {a.name}
                    </b>
                    <small>
                      {a.write ? 'Can edit' : 'Read only'} ·{' '}
                      {a.cli === 'claude' ? 'Claude Code' : 'Codex'}
                      {a.gate ? ' · Approval required' : ''}
                    </small>
                  </span>
                </summary>
                <p>{a.instructions}</p>
              </details>
            ))}
            {error && (
              <p role="alert" className="warning">
                {error}
              </p>
            )}
          </div>
        </div>
        <Submit disabled={!!error}>
          Add {additions.length} {additions.length === 1 ? 'agent' : 'agents'} to pipeline
        </Submit>
      </Form>
    </Modal>
  )
}
