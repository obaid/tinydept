import { environmentFor, groups, verificationSteps } from './groups.js'

// Run the default once, even for a parallel review. A read-only blueprint
// has no writer, so its last group is the natural checkpoint.
export function suiteDefaultStep(r) {
  const plan = groups(r)
  return (
    verificationSteps(r)?.review[0] ??
    (plan.findLast((g) => g.some((i) => r.config.agents[i].write)) ?? plan.at(-1))?.[0]
  )
}

export function suiteBindings(r, step) {
  if (r.benchmark || r.reviewOnly) return []
  const local = r.config.agents[step]?.suitePolicy
  if (Array.isArray(local)) return local
  if (local === 'factory' || step === suiteDefaultStep(r)) return r.config.suitePolicy ?? []
  return []
}

export function suiteJobs(r, steps) {
  if (
    !r.config?.testSuites?.length &&
    !r.config?.suitePolicy?.length &&
    !steps.some((i) => r.config?.agents?.[i]?.suitePolicy)
  )
    return []
  return steps.flatMap((step) => {
    const agent = r.config.agents[step]
    return suiteBindings(r, step).flatMap(({ id, mode }) => {
      const suite = r.config.testSuites?.find((s) => s.id === id)
      if (!suite) throw Error('Unknown suite at ' + agent.stage + '. Review the factory settings.')
      return suite.commands.map((command, index) => ({
        step,
        stage: agent.stage,
        id,
        name: suite.name,
        mode,
        command,
        index,
        environment: environmentFor(r.config, agent),
      }))
    })
  })
}

// Compare against the frozen policy, never against the last command alone.
// A checkpoint before another editing group is proof for that intermediate
// tree. Everything from the final edit onward must match the delivered tree.
export function suiteFailures(r, through = r.step) {
  if (!r.config?.testSuites?.length || r.reviewOnly || r.benchmark) return []
  const plan = groups(r)
  const writer = plan.findLast((g) => g.some((i) => r.config.agents[i].write))?.[0] ?? -1
  const failures = []
  for (const steps of plan) {
    if (steps[0] > through) break
    const batch = r.suiteRuns?.findLast((b) => b.step === steps[0])
    for (const job of suiteJobs(r, steps)) {
      if (job.mode !== 'required') continue
      const result = batch?.results.find(
        (x) =>
          x.id === job.id &&
          x.step === job.step &&
          x.index === job.index &&
          x.command === job.command &&
          x.environment === job.environment &&
          x.mode === job.mode,
      )
      const label = job.stage + ' · ' + job.name + ' · check ' + (job.index + 1)
      if (
        !result ||
        !batch.tree ||
        ((steps[0] >= writer || steps.includes(r.step)) && batch.tree !== r.previewTree)
      )
        failures.push(label + ' needs a result for this revision.')
      else if (result.exit !== 0)
        failures.push(
          label + (result.exit == null ? ' could not run' : ' failed (exit ' + result.exit + ')') + '.',
        )
    }
  }
  return failures
}

export function suiteSummary(r) {
  const batches = new Map()
  for (const b of r.suiteRuns || []) if (b.tree === r.previewTree) batches.set(b.step, b)
  return Array.from(batches.values()).flatMap((b) =>
    b.results.map(
      (x) =>
        x.stage +
        ' · ' +
        x.name +
        ' #' +
        (x.index + 1) +
        ' · ' +
        x.mode +
        ' · ' +
        (x.exit === 0 ? 'passed' : x.exit == null ? 'unavailable' : 'failed (exit ' + x.exit + ')'),
    ),
  )
}
