import { groups } from './groups.js'

export function beforeShip(r) {
  if (
    r.questions?.length ||
    r.benchmark ||
    r.status !== 'Waiting' ||
    r.intake ||
    !r.branch ||
    !r.hasPatch
  )
    return false
  const plan = groups(r)
  const final = plan.at(-1)
  if (plan.at(-2)?.[0] !== r.step || final.length !== 1) return false
  const agent = r.config.agents[final[0]]
  return agent.stage === 'Ship' && !agent.write && !agent.gate
}
export const needsPr = (r) =>
  !!r.pr && !r.approval && (!r.pull || (r.pull.state === 'OPEN' && r.pull.matches))
export const needsApproval = (r) => r.status === 'Waiting' || needsPr(r)

export const needsAttention = (r) =>
  needsApproval(r) || r.status === 'Blocked' || r.status === 'Failed' || !!r.shipError
