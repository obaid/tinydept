// Build groups before filtering so skipping the first member never moves its
// siblings across a dependency boundary.
export function groups(r) {
  const result = []
  r.config.agents.forEach((a, i) => {
    if (!a.parallel || !result.length) result.push([])
    if (a.enabled && !(r.skipSpec && a.optional)) result.at(-1).push(i)
  })
  return result.filter((g) => g.length)
}
export function group(r) {
  return groups(r).find((g) => g.includes(r.step)) || []
}
