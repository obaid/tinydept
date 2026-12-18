// Plain data shared by the dashboard gallery, project setup and workspace defaults.
function stage(stage, name, instructions, options = {}) {
  return { stage, name, instructions, write: false, gate: false, reviewer: false, ...options }
}
export const blueprints = [
  {
    id: 'bugfix',
    name: 'Bug fix',
    label: 'Diagnose and repair',
    description: 'Trace a reported bug, make a focused fix, then review the patch for regressions.',
    agents: [
      stage(
        'Diagnose',
        'Scout',
        'Trace the reported behavior to relevant code. Cite evidence, describe a minimal reproduction and propose a regression test. State what remains uncertain.',
      ),
      stage(
        'Fix',
        'Patch',
        'Use the diagnosis to address the root cause. Make a focused change and add a regression test where possible. Report the checks you ran.',
        { write: true },
      ),
      stage(
        'Verify fix',
        'Lens',
        'Check the patch against the reproduction and look for regressions. Explain test coverage, outstanding risks and whether to approve.',
        { reviewer: true, gate: true },
      ),
    ],
  },
  {
    id: 'review',
    name: 'Code review',
    label: 'Read only',
    description:
      'Review a change or file in the checkout and report actionable findings without editing files.',
    agents: [
      stage(
        'Review',
        'Lens',
        'Review the files or change identified in the task. Prioritize correctness, regressions and missing tests. Cite paths and evidence for each finding. Clearly identify unavailable context.',
        { reviewer: true },
      ),
    ],
  },
  {
    id: 'incident',
    name: 'Incident handoff',
    label: 'Human approval',
    description:
      'Reconstruct an incident from supplied notes. Approve the timeline before drafting a handoff.',
    agents: [
      stage(
        'Timeline',
        'Echo',
        'Organize the supplied incident notes and repository evidence into a timeline. Separate confirmed impact, mitigations and unknowns. Flag missing timestamps or conflicting information.',
        { gate: true },
      ),
      stage(
        'Handoff',
        'Relay',
        'Use the reviewed timeline to prepare a concise handoff for the next responder. Include current status, open questions and next checks. Do not publish or contact anyone.',
      ),
    ],
  },
  {
    id: 'release',
    name: 'Release notes',
    label: 'Draft and check',
    description: 'Draft release notes from the supplied changes and check every claim before approval.',
    agents: [
      stage(
        'Draft notes',
        'Quill',
        'Write concise user-facing release notes from the supplied changes and available repository evidence. Identify breaking changes, migration steps and any gaps in the evidence.',
      ),
      stage(
        'Fact check',
        'Lens',
        'Verify each claim in the draft against the supplied evidence. Return corrected release notes and flag claims you could not verify. Do not publish.',
        { reviewer: true, gate: true },
      ),
    ],
  },
  {
    id: 'docs',
    name: 'Docs update',
    label: 'Write and review',
    description:
      'Find documentation gaps, update the relevant pages, then check the instructions against the code.',
    agents: [
      stage(
        'Audit docs',
        'Orbit',
        'Compare the requested behavior, implementation and existing documentation. Identify the target reader, stale instructions and files that need updating.',
      ),
      stage(
        'Write docs',
        'Quill',
        'Edit the relevant documentation based on the audit. Use concrete examples and accurate commands. Keep changes scoped to documentation.',
        { write: true },
      ),
      stage(
        'Check docs',
        'Echo',
        'Check revised examples, links and instructions against the repository. Return a list of issues with locations and a recommendation for the reviewer.',
        { reviewer: true, gate: true },
      ),
    ],
  },
]
export function configuredAgents(agents, primary, reviewer) {
  return agents.map(({ reviewer: review, ...agent }) => ({
    ...agent,
    cli: review && reviewer ? reviewer : primary,
    model: '',
    enabled: true,
    optional: false,
  }))
}
