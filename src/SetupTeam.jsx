import React, { useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Plus, Trash } from '@phosphor-icons/react'
import AgentAvatar, { suggestName } from './AgentAvatar'
import { Toggle } from './common'

export function teamIssue(agents) {
  const seen = new Set()
  for (const [i, agent] of agents.entries()) {
    const stage = agent.stage.trim().toLowerCase()
    if (!stage || !agent.name.trim() || !agent.instructions.trim())
      return 'Complete the stage, name and instructions for agent ' + (i + 1) + '.'
    if (seen.has(stage)) return 'Give each stage a unique name.'
    seen.add(stage)
  }
}

export default function SetupTeam({ agents, update, differentReviewer }) {
  const [index, select] = useState(0)
  const stageField = useRef(null)
  // Move focus as soon as React commits the new fields. Delaying it to
  // the next animation frame can interrupt an edit in the next input.
  const focusNew = useRef(false)
  useLayoutEffect(() => {
    if (!focusNew.current) return
    focusNew.current = false
    stageField.current?.focus()
  }, [agents.length])
  const active = agents[index]
  const issue = teamIssue(agents)
  function edit(values) {
    update(agents.map((a, i) => (i === index ? { ...a, ...values } : a)))
  }
  function move(to) {
    const reordered = agents.slice()
    reordered.splice(to, 0, ...reordered.splice(index, 1))
    update(reordered)
    select(to)
  }
  function add() {
    focusNew.current = true
    update([
      ...agents,
      {
        name: suggestName(agents),
        stage: '',
        instructions: '',
        write: false,
        gate: false,
        reviewer: false,
      },
    ])
    select(agents.length)
  }
  return (
    <>
      <div className="setupRoster" role="group" aria-label="Agent order">
        {agents.map((a, i) => (
          <button key={i} aria-pressed={i === index} onClick={() => select(i)}>
            <AgentAvatar name={a.name} size={24} />
            <span>
              <b>
                {i + 1}. {a.stage || 'New stage'}
              </b>
              <small>
                {a.name || 'New agent'} · {a.write ? 'Can edit' : 'Read only'}
              </small>
            </span>
          </button>
        ))}
        <button className="rosterAdd" disabled={agents.length >= 24} onClick={add}>
          <Plus size={16} /> Add agent
        </button>
      </div>
      <div className="setupPair setupTeamFields">
        <label>
          Stage name
          <input
            ref={stageField}
            maxLength={48}
            placeholder="e.g. Review"
            required
            value={active.stage}
            onChange={(e) => edit({ stage: e.target.value })}
          />
        </label>
        <label>
          Agent name
          <input
            maxLength={50}
            required
            value={active.name}
            onChange={(e) => edit({ name: e.target.value })}
          />
        </label>
      </div>
      <label>
        Instructions
        <textarea
          rows={3}
          maxLength={8000}
          required
          value={active.instructions}
          placeholder="What should this agent do, and what should it hand off?"
          onChange={(e) => edit({ instructions: e.target.value })}
        />
      </label>
      <div className="rosterActions">
        <Toggle value={active.write} set={(write) => edit({ write })}>
          Allow edits in the run worktree
        </Toggle>
        {agents.length > 1 && (
          <div>
            <button
              aria-label="Move agent earlier"
              disabled={index === 0}
              onClick={() => move(index - 1)}
            >
              <ArrowLeft />
            </button>
            <button
              aria-label="Move agent later"
              disabled={index === agents.length - 1}
              onClick={() => move(index + 1)}
            >
              <ArrowRight />
            </button>
            <button
              onClick={() => {
                update(agents.filter((_, i) => i !== index))
                select(Math.max(index - 1, 0))
              }}
            >
              <Trash size={15} /> Remove
            </button>
          </div>
        )}
      </div>
      {differentReviewer && (
        <Toggle value={active.reviewer} set={(reviewer) => edit({ reviewer })}>
          Use the review provider
        </Toggle>
      )}
      {issue && (
        <p className="warning" role="status">
          {issue}
        </p>
      )}
    </>
  )
}
