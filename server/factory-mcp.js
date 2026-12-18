import { partialCost } from './usage.js'
import { z } from 'zod'
import { loopPreview } from './stages.js'

export const projectAccess = z.enum(['off', 'observe', 'suggest', 'autonomous'])
const number = z.number().int().positive()
const byNumber = { run: number }
const proposal = {
  title: z
    .string()
    .trim()
    .min(3)
    .max(110)
    .regex(/^[^\r\n]+$/),
  task: z
    .string()
    .trim()
    .min(10)
    .max(4000)
    .describe('Self-contained instructions and acceptance criteria for a fresh checkout'),
  reason: z
    .string()
    .trim()
    .min(5)
    .max(1200)
    .describe('Why this is useful, with specific evidence for the reviewer'),
  dependsOn: number
    .optional()
    .describe('Wait for this project run to complete. Does not import its patch.'),
}
const specs = {
  factory_get_blueprint: ['Read this project’s stage order and approval gates.', {}],
  factory_list_runs: ['List the 25 most recent runs in this project.', {}],
  factory_get_run: ['Read one project run’s status, stages and dependencies.', byNumber],
  factory_get_logs: [
    'Read recent stage and tool events without raw commands or agent transcripts.',
    byNumber,
  ],
  factory_propose_improvement: [
    'Submit one evidence-backed follow-up for human Inbox approval. Never starts work directly.',
    proposal,
  ],
  factory_create_run: [
    'Request a follow-up run. Requires Inbox approval unless this stage explicitly has autonomous access.',
    proposal,
  ],
}
const schemas = new Map(
  Object.entries(specs).map(([name, [, fields]]) => [name, z.strictObject(fields)]),
)
const tools = [...schemas].map(([name, schema]) => ({
  name,
  description: specs[name][0],
  inputSchema: z.toJSONSchema(schema, { target: 'draft-7' }),
}))
const canonical = (text) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\p{P}\s]+/gu, ' ')
    .trim()
const summary = (r) => ({
  number: r.number,
  title: r.title,
  status: r.status,
  needsApproval: !!r.intake && r.status === 'Waiting',
  parent: r.proposal?.parentNumber,
  stage: r.config.agents[r.step]?.stage,
  blockers: r.blockers?.map((b) => b.run) || [],
})
export function reviewConfig(c) {
  const reviewer = c.agents.find((a) => a.enabled && !a.write) || c.agents.find((a) => a.enabled)
  c.agents = [
    {
      name: reviewer.name,
      cli: reviewer.cli,
      model: reviewer.model,
      enabled: true,
      write: false,
      optional: false,
      gate: false,
      parallel: false,
      clarify: false,
      stage: 'Improvement review',
      instructions:
        'Inspect relevant files for one specific improvement within the requested scope. Do not implement anything. Check existing runs for duplicates. If supported by evidence, call factory_propose_improvement once with a self-contained task, testable acceptance criteria and a reason citing relevant files. Report the returned run number and approval state. If there is no actionable finding, explain why.',
    },
  ]
  c.tools = []
  c.mcp = []
  c.skills = []
  c.scorers = []
}

// The scheduler binds the identity. No caller-supplied workspace, author,
// pipeline, provider, approval or publication arguments are accepted.
export function projectTools(f, enqueue, save, parent, step) {
  const agent = parent?.config.agents[step]
  const mode = () => f.projectAccess ?? 'suggest'
  const readable = () => mode() !== 'off' && !parent?.benchmark
  const writable = () => readable() && ['suggest', 'autonomous'].includes(mode()) && !parent?.proposal
  const auto = () => !!parent?.autonomous && mode() === 'autonomous' && !parent.reviewOnly
  const list = () => (readable() ? tools.filter((t) => specs[t.name][1] !== proposal || writable()) : [])
  return {
    list,
    call(name, args = {}) {
      if (!list().some((t) => t.name === name) || (parent && parent.status !== 'Running'))
        throw Error('Project tool unavailable.')
      const parsed = schemas.get(name).safeParse(args)
      if (!parsed.success) throw Error('Check the tool arguments against its schema.')
      const data = parsed.data
      if (name === 'factory_get_blueprint')
        return {
          ...loopPreview(f),
          followUps: !writable() ? 'observe' : auto() ? 'autonomous' : 'suggest',
        }
      if (name === 'factory_list_runs') return f.runs.slice(0, 25).map(summary)
      if (data.run) {
        const run = f.runs.find((r) => r.number === data.run)
        if (!run) throw Error('Run unavailable in this project.')
        if (name === 'factory_get_run')
          return {
            ...summary(run),
            tokens: run.tokens,
            estimatedCostUsd: run.cost,
            costPartial: partialCost(run),
            pipeline: loopPreview({ config: run.config }).groups,
          }
        return (run.activity || [])
          .filter((e) =>
            ['stage', 'status', 'mcp', 'question', 'outcome', 'dependency'].includes(e.kind),
          )
          .slice(-40)
          .map((e) => ({
            at: e.at,
            stage: run.config.agents[e.step]?.stage,
            kind: e.kind,
            event:
              e.kind === 'status' || e.kind === 'stage' || (e.kind === 'mcp' && e.mode === 'agent')
                ? e.text.slice(0, 160)
                : e.kind,
          }))
      }
      const proposals = f.runs.filter((r) => r.proposal)
      const old = f.runs.find(
        (r) =>
          (r.status !== 'Cancelled' || (parent && r.proposal?.parentId === parent.id)) &&
          (canonical(r.title) === canonical(data.title) ||
            (r.proposal &&
              canonical(r.prompt.split('\n').slice(1).join('\n')) === canonical(data.task))),
      )
      if (old) return { ...summary(old), duplicate: true }
      if (parent && proposals.some((r) => r.proposal.parentId === parent.id))
        throw Error('This run has already proposed a follow-up.')
      if (proposals.filter((r) => r.created > Date.now() - 86400000).length >= 5)
        throw Error('Project limit reached. Up to five follow-ups per 24 hours.')
      if (
        data.dependsOn &&
        !f.runs.some(
          (r) =>
            r.number === data.dependsOn &&
            !r.intake &&
            !r.benchmark &&
            ['Running', 'Queued', 'Waiting', 'Blocked'].includes(r.status),
        )
      )
        throw Error('Choose an active dependency in this project.')
      const start = name === 'factory_create_run' && auto() && !data.dependsOn
      if (!start && f.runs.filter((r) => r.intake && r.status === 'Waiting').length >= 50)
        throw Error('Inbox full.')
      const r = enqueue(f, { prompt: data.title + '\n\n' + data.task }, 'Agent')
      r.author = agent?.name || 'External MCP client'
      r.proposal = {
        parentId: parent?.id,
        parentNumber: parent?.number,
        agent: r.author,
        stage: agent?.stage,
        reason: data.reason,
        dependsOn: data.dependsOn,
        tool: name,
        autonomous: !!start,
      }
      if (!start) {
        r.intake = true
        r.status = 'Waiting'
      }
      const text =
        r.author +
        (start ? ' queued' : ' proposed') +
        ' follow-up #' +
        r.number +
        (parent ? ' from run #' + parent.number : '')
      const event = { at: r.created, kind: 'mcp', mode: 'agent', agent: r.author, text }
      r.activity = [{ ...event, step: r.step }]
      if (parent) (parent.activity ??= []).push({ ...event, step })
      if (parent) parent.externalAction = true
      save(f, parent ? [r, parent] : r)
      return summary(r)
    },
  }
}
