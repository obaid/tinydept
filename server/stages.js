import { groups, revisionGroup } from '../src/groups.js'
export { groups, group } from '../src/groups.js'
export function loopPreview({ id, name, config }) {
  const plan = groups({ config }).map((group) => group.map((i) => config.agents[i]))
  const gateAfter = plan.flatMap((group, i) => (group.some((agent) => agent.gate) ? [i] : []))
  return {
    id,
    name,
    groups: plan.map((group) => group.map((agent) => agent.stage)),
    names: plan.map((group) => group.map((agent) => agent.name)),
    gateAfter,
    gates: gateAfter.length,
  }
}
export function move(r) {
  const next = groups(r).find((g) => g[0] > r.step)
  if (!next) r.status = 'Completed'
  else {
    r.step = next[0]
    r.status = 'Queued'
  }
}
export function revise(r) {
  r.step = revisionGroup(r)[0] ?? r.step
}
