import { groups } from '../src/groups.js'
export { groups, group } from '../src/groups.js'
export function move(r) {
  const next = groups(r).find((g) => g[0] > r.step)
  if (!next) r.status = 'Completed'
  else {
    r.step = next[0]
    r.status = 'Queued'
  }
}
export function revise(r) {
  const index = groups(r).findLast((g) => g[0] <= r.step && g.some((i) => r.config.agents[i].write))
  if (index) r.step = index[0]
}
