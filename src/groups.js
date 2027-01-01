// Older project definitions have no clarify field. Use the stage name as
// their default, while letting teams choose a different read-only stage.
export function clarifies(agent) {
  return !agent.write && (agent.clarify ?? agent.stage?.trim().toLowerCase() === 'triage')
}

// Existing runs and benchmarks keep their original handoff and group boundaries.
export function scopeEnabled(r) {
  return !r.benchmark && (!r.id || !!r.scopeVersion)
}

export function together(agents, i) {
  if (!i || !agents[i]?.parallel) return false
  return ![agents[i - 1], agents[i]].some((a) => a.enabled && clarifies(a))
}

// Build groups before filtering so skipping the first member never moves its
// siblings across a dependency boundary.
export function groups(r) {
  const result = []
  const pinned = !scopeEnabled(r)
  r.config.agents.forEach((a, i) => {
    if (!i || !(pinned ? a.parallel : together(r.config.agents, i))) result.push([])
    if (a.enabled && !(r.skipSpec && a.optional)) result.at(-1).push(i)
  })
  return result.filter((g) => g.length)
}
export function group(r) {
  return groups(r).find((g) => g.includes(r.step)) || []
}

// The editor shown to the reviewer must be the one the scheduler will run.
// Parallel stages always restart together. Before the first edit, repeat the current group.
export function revisionGroup(r) {
  const plan = groups(r)
  return (
    plan.findLast((g) => g[0] <= r.step && g.some((i) => r.config.agents[i].write)) ??
    plan.find((g) => g.includes(r.step)) ??
    []
  )
}

// A policy belongs to a run's frozen blueprint, including any skipped stages.
export function verificationSteps(r) {
  const plan = groups(r)
  const agents = r.config.agents
  const lastWrite = plan.findLastIndex((g) => g.some((i) => agents[i].write))
  const review = plan[lastWrite + 1]
  if (lastWrite < 0 || !review || review.some((i) => agents[i].stage.toLowerCase() === 'ship'))
    return null
  const writer = plan[lastWrite]
  const spec = plan
    .slice(0, lastWrite)
    .flat()
    .find((i) => !agents[i].write && /^spec$/i.test(agents[i].stage))
  return { writer, review, spec }
}

export const verificationEnvironments = {
  runner: 'Runner',
  'mola-core': 'Mola Core',
  'mola-cloud': 'Mola Cloud',
}

export function environmentFor(config, agent) {
  return agent?.verificationEnvironment ?? config.verificationEnvironment ?? 'runner'
}

// Include disabled stages so re-enabling one never requests a new permission implicitly.
export function machineAccess(config) {
  return [
    ...new Set(
      [config, ...config.agents]
        .map((a) => a.verificationEnvironment)
        .filter((id) => id && id !== 'runner'),
    ),
  ].sort()
}
