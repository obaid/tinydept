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
