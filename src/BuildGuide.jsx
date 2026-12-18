import React from 'react'
import { ArrowRight, Plus, X } from '@phosphor-icons/react'
import { useApp } from './common'
import { suggestName } from './AgentAvatar'

export function rememberBuilder(id, reviewer) {
  localStorage.setItem('build:' + id, reviewer)
}

export function showBuilder(f, root) {
  if (!f?.id || root.actor.role !== 'admin' || f.runs.length) return false
  const state = localStorage.getItem('build:' + f.id)
  if (state) return state !== 'dismissed'
  // Recognize untouched factories created before the guided setup existed.
  const [first] = f.config.agents
  return (
    f.config.agents.length === 1 && first.stage === 'Analyze' && first.name === 'Pip' && !first.write
  )
}

const presets = {
  Implement: {
    name: 'Patch',
    instructions:
      'Use the previous findings to implement the requested change. Keep the patch focused, add relevant tests, and report what changed and how you verified it.',
    write: true,
    gate: false,
  },
  Review: {
    name: 'Lens',
    instructions:
      'Review the patch against the original task. Check for regressions, missing tests and edge cases. Summarize the evidence and recommend whether to approve it.',
    write: false,
    gate: true,
  },
}

export function BuildGuide() {
  const { f, open, go, page, dismissBuilder } = useApp()
  const { agents } = f.config
  const enabled = agents.filter((a) => a.enabled)
  const last = enabled.at(-1)
  const readOnly = !enabled.some((a) => a.write)
  const next = readOnly ? 'Implement' : last.write ? 'Review' : null
  const suggest =
    next && agents.length < 24 && !agents.some((a) => a.stage.toLowerCase() === next.toLowerCase())
  function addSuggested() {
    const preset = presets[next]
    const reviewer = localStorage.getItem('build:' + f.id)
    const cli = next === 'Review' && ['codex', 'claude'].includes(reviewer) ? reviewer : enabled[0].cli
    const name = agents.some((a) => a.name === preset.name) ? suggestName(agents) : preset.name
    open('Agent', { index: agents.length, preset: { ...preset, stage: next, name, cli } })
  }
  const dismiss = (
    <button
      className="icon"
      aria-label="Dismiss setup guide"
      title="Dismiss setup guide"
      onClick={dismissBuilder}
    >
      <X />
    </button>
  )
  if (page !== 'Blueprint')
    return (
      <div className="buildReturn">
        <span>
          {page === 'Skills'
            ? 'Skills and MCP tools are optional. Save any changes before returning.'
            : 'Continue building your pipeline or try your first task.'}
        </span>
        <button className="link" onClick={() => go('Blueprint')}>
          Open Blueprint <ArrowRight size={16} />
        </button>
        {dismiss}
      </div>
    )
  return (
    <section className="buildGuide" aria-label="Pipeline setup guide">
      <div className="between">
        <h3>{suggest ? 'What happens after ' + last.stage + '?' : 'Try your pipeline'}</h3>
        {dismiss}
      </div>
      <p>
        {readOnly
          ? (enabled.length === 1
              ? last.name + ' can inspect your repository and answer questions.'
              : 'Your agents can inspect the repository.') +
            (suggest
              ? ' Add an implementation stage to make changes in a separate worktree, or try a read-only task now.'
              : ' All enabled stages are read-only.')
          : suggest
            ? last.name +
              ' can edit the worktree. Add a reviewer to check the patch and pause for your approval.'
            : 'Draft a small task and follow the agents in Runs. You can still edit the stages below.'}
      </p>
      <div className="actions wrap">
        {suggest && (
          <button className="btn primary" onClick={addSuggested}>
            <Plus />
            {next === 'Implement' ? 'Add implementation stage' : 'Add review stage'}
          </button>
        )}
        {agents.length < 24 && (
          <button className="btn" onClick={() => open('Agent', agents.length)}>
            Add agent
          </button>
        )}
        <button
          className={suggest ? 'btn' : 'btn primary'}
          onClick={() =>
            open(
              'New run',
              readOnly
                ? 'Explain how this project works. Identify its entry points and how to run the tests, citing relevant files. Do not change files.'
                : '',
            )
          }
        >
          {readOnly ? 'Try a read-only task' : 'Draft first task'} <ArrowRight size={15} />
        </button>
      </div>
    </section>
  )
}
