import { readFileSync } from 'node:fs'
import { parse } from 'yaml'
import { z } from 'zod'
import { verificationSteps } from '../src/groups.js'
import { blueprints, configuredAgents } from '../src/blueprints.js'
export const stages = ['Triage', 'Spec', 'Implement', 'Review', 'Ship']
export const agentNames = ['Scout', 'Quill', 'Patch', 'Lens', 'Comet']
const instructions = [
  'Inspect the repository for relevant code, clarify scope, identify risks, and outline the smallest practical change.',
  'Write a concise implementation plan with affected files, acceptance criteria and a test strategy. Account for feedback.',
  'Implement the requested change. Add relevant regression coverage. Run the appropriate checks, fix failures and summarize changes and verification. Leave edits uncommitted.',
  'Review the actual changes against the request. Check for regressions, correctness, maintainability and missing tests. Clearly identify blockers and give a recommendation.',
  'Write a concise pull request description with summary, verification evidence, known limitations and rollout considerations.',
]
export const cli = z.enum(['codex', 'claude'])
export const model = z
  .string()
  .trim()
  .max(90)
  .regex(/^(?:[\w][\w.-]*)?$/)
export const nonempty = z.string().trim().min(1)
export const task = z.object({ prompt: nonempty.max(10000), skipSpec: z.boolean().default(false) })
const bindings = z.array(nonempty.max(48)).max(24)
export const workspaceId = z.string().regex(/^[a-z][a-z0-9-]{0,47}$/)
export const connection = z.object({
  name: nonempty.max(60),
  endpoint: z.discriminatedUnion('type', [
    z.object({
      type: z.literal('http'),
      url: z
        .url()
        .max(2048)
        .refine((v) => {
          const u = new URL(v)
          return (
            !u.username &&
            !u.password &&
            !u.search &&
            !u.hash &&
            (u.protocol === 'https:' ||
              (u.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)))
          )
        }, 'Use HTTPS or a loopback HTTP URL without credentials, fragments or query strings.'),
    }),
    z.object({
      type: z.literal('stdio'),
      command: nonempty.startsWith('/').max(1024),
      args: z.array(z.string().max(1024)).max(32),
    }),
  ]),
  secretRef: z
    .string()
    .regex(/^FOUNDRY_MCP_[A-Z0-9_]+$/)
    .optional(),
})
const runDefaults = { maxConcurrentRuns: 2, holdForReview: false }
export function upgrade(c) {
  if (!c?.agents || !Array.isArray(c.agents)) return c
  const legacy = c.agents.length === 5 && c.agents.every((a) => a && !('stage' in Object(a)))
  return {
    ...runDefaults,
    ...c,
    skills: c.skills || [],
    tools: c.tools || [],
    mcp: c.mcp || [],
    agents: legacy
      ? c.agents.map((a, i) => ({ ...a, stage: stages[i], write: i === 2, optional: i === 1 }))
      : c.agents,
  }
}
export const primary = (c, skipSpec = false) => {
  const active = c.agents.filter((a) => enabled({ skipSpec }, a))
  return active.find((a) => a.write) || active[0]
}
export const enabled = (r, a) => a.enabled && !(r.skipSpec && a.optional)

export const widths = z.array(z.number().int().min(320).max(1920)).max(32)
export const visualCheck = z.object({
  path: z
    .string()
    .trim()
    .max(512)
    .regex(/^\/(?![\/\\])/, 'Use a local path starting with /')
    .default('/'),
  steps: z
    .string()
    .trim()
    .max(1500)
    .default('')
    .refine(
      (v) =>
        !v ||
        (v.split('\n').length <= 24 &&
          v
            .split('\n')
            .every((s) =>
              /^(?:(?:click|click-css|expect|exact|focused|focus|focus-css|disabled|enabled|visible|hidden) .+|press (?:Tab|Shift\+Tab|Enter|Space|Escape|ArrowUp|ArrowDown|ArrowLeft|ArrowRight)|(?:fill|value|select) .+ = .+|fail-next (?:PATCH|PUT|POST|DELETE) \/[a-zA-Z0-9_-][a-zA-Z0-9_./-]{0,140}|reload|fit)$/.test(
                s.trim(),
              ),
            )),
      'Use up to 24 lines of click, click-css, fill, select, expect, exact, press, focus, focus-css, focused, disabled, enabled, visible, hidden, value, fail-next, fit or reload.',
    )
    .refine((s) => {
      const lines = s.split('\n').map((l) => l.trim())
      return lines.every(
        (l, i) =>
          !l.startsWith('fail-next ') ||
          (/^(?:click|click-css|press|select) /.test(lines[i + 1] || '') &&
            lines
              .slice(i + 2)
              .some((t) => /^(?:value|visible|hidden|exact|expect|enabled|disabled) /.test(t))),
      )
    }, 'After fail-next, trigger the write with one action and assert the result.'),
  video: z.boolean().default(false),
  mobile: z.boolean().default(false),
  responsive: z.boolean().optional(),
  widths: widths.optional(),
})
const verificationEnvironment = z.enum(['runner', 'mola-core', 'mola-cloud']).optional()
const suitePolicy = z
  .array(
    z
      .object({
        id: z.uuid(),
        mode: z.enum(['required', 'advisory']),
      })
      .strict(),
  )
  .max(8)
const suite = z
  .object({
    id: z.uuid(),
    name: nonempty.max(60).regex(/^[^\r\n]+$/),
    commands: z
      .array(nonempty.max(512).regex(/^[^\r\n\0]+$/, 'Use one line per test command.'))
      .min(1)
      .max(6),
  })
  .strict()
export const config = z.preprocess(
  upgrade,
  z
    .object({
      maxConcurrentRuns: z.number().int().min(1).max(4),
      holdForReview: z.boolean(),
      stallMinutes: z.union([z.literal(0), z.number().int().min(1).max(25)]).optional(),
      verificationEnvironment,
      testSuites: z.array(suite).max(12).optional(),
      suitePolicy: suitePolicy.optional(),
      requireVideo: z.boolean().optional(),
      verification: z
        .object({
          command: nonempty.max(512),
          cycles: z.number().int().min(0).max(3).default(2),
          browser: z.boolean().default(false),
          responsive: z.boolean().optional(),
        })
        .optional(),
      preview: z
        .object({ command: nonempty.max(512).optional(), port: z.number().int().min(1024).max(65535) })
        .optional(),
      team: z.string().trim().max(60).default(''),
      skills: z
        .array(z.object({ name: nonempty.max(60), instructions: nonempty.max(6000), stages: bindings }))
        .max(12)
        .default([]),
      tools: z
        .array(
          z.object({
            name: z.enum(['checkout', 'changes', 'whitespace']),
            mode: z.enum(['before', 'agent']).optional(),
            stages: bindings,
          }),
        )
        .max(3)
        .default([]),
      mcp: z
        .array(
          z.object({
            serverId: z.uuid(),
            tool: nonempty.max(128),
            mode: z.enum(['before', 'agent']).optional(),
            args: z
              .string()
              .max(8192)
              .refine((v) => {
                try {
                  const a = JSON.parse(v)
                  return a !== null && typeof a === 'object' && !Array.isArray(a)
                } catch {
                  return false
                }
              }, 'Tool arguments must be a JSON object.')
              .default('{}'),
            stages: bindings,
          }),
        )
        .max(24)
        .default([]),
      agents: z
        .array(
          z.object({
            stage: nonempty.max(48),
            write: z.boolean().default(false),
            clarify: z.boolean().optional(),
            verificationEnvironment,
            suitePolicy: z.union([suitePolicy, z.literal('factory')]).optional(),
            visual: visualCheck.optional(),
            parallel: z.boolean().optional(),
            optional: z.boolean().default(false),
            name: nonempty.max(50),
            instructions: nonempty.max(8000),
            cli: cli.default('codex'),
            model,
            enabled: z.boolean(),
            gate: z.boolean(),
          }),
        )
        .min(1)
        .max(24),
      scorers: z
        .array(
          z.object({
            name: nonempty.max(60),
            rubric: nonempty.max(4000),
            threshold: z.number().int().min(1).max(100),
            enabled: z.boolean(),
            cli: cli.default('codex'),
            model,
          }),
        )
        .max(10),
      inputPrice: z.number().min(0).max(10000),
      cachedInputPrice: z.number().min(0).max(10000).optional(),
      outputPrice: z.number().min(0).max(10000),
      context: z.string().max(10000),
    })
    .superRefine((c, ctx) => {
      const suites = c.testSuites ?? []
      const ids = new Set(suites.map((s) => s.id))
      if (
        ids.size !== suites.length ||
        new Set(suites.map((s) => s.name.toLowerCase())).size !== suites.length
      )
        ctx.addIssue({ code: 'custom', message: 'Give each test suite a unique name and ID.' })
      for (const { suitePolicy: selected } of [c, ...c.agents]) {
        if (!Array.isArray(selected)) continue
        if (
          selected.some((s) => !ids.has(s.id)) ||
          new Set(selected.map((s) => s.id)).size !== selected.length
        )
          ctx.addIssue({
            code: 'custom',
            message: 'Choose existing suites only once per policy. Detach a suite before deleting it.',
          })
      }
      for (const items of [c.skills, c.tools]) {
        if (new Set(items.map((item) => item.name.toLowerCase())).size !== items.length)
          ctx.addIssue({ code: 'custom', message: 'Use unique skill and tool names.' })
      }
      if (!c.agents.some((a) => a.enabled && !a.optional))
        ctx.addIssue({ code: 'custom', message: 'Keep at least one required stage enabled.' })
      if (c.verification && !verificationSteps({ config: c }))
        ctx.addIssue({
          code: 'custom',
          message:
            'For required checks, follow the final editing group with a read-only review group before Ship.',
        })
      let width = 0
      for (const a of c.agents) {
        if (a.parallel && (!width || width >= 4))
          ctx.addIssue({
            code: 'custom',
            message: 'Start each group with a sequential stage and use up to four stages per group.',
          })
        width = a.parallel ? width + 1 : 1
      }
      const labels = c.agents.map((a) => a.stage)
      if (new Set(labels.map((s) => s.toLowerCase())).size !== labels.length)
        ctx.addIssue({ code: 'custom', message: 'Stage names must be unique.' })
      for (const item of [...c.skills, ...c.tools, ...c.mcp]) {
        if (item.stages.some((s) => !labels.includes(s)))
          ctx.addIssue({
            code: 'custom',
            message: 'Every skill and tool must reference an existing stage.',
          })
      }
      if (Buffer.byteLength(JSON.stringify(c)) > 450000)
        ctx.addIssue({ code: 'custom', message: 'Blueprint exceeds 450 KB.' })
      if (new Set(c.scorers.map((s) => s.name)).size !== c.scorers.length)
        ctx.addIssue({ code: 'custom', message: 'Scorer names must be unique.' })
    }),
)
const starter = config.parse(
  parse(readFileSync(new URL('./factory-loop.yaml', import.meta.url), 'utf8'), { maxAliasCount: 0 }),
)
export const builtins = [
  { id: 'loop', name: 'Factory loop' },
  { id: 'standard', name: 'Code change' },
  { id: 'minimal', name: 'Build your own' },
  ...blueprints.map(({ id, name }) => ({ id, name })),
]
export function defaults(cli = 'codex', template = 'loop') {
  const blueprint = blueprints.find((b) => b.id === template)
  if (blueprint) return { ...defaults(cli, 'minimal'), agents: configuredAgents(blueprint.agents, cli) }
  if (template === 'loop') {
    const c = structuredClone(starter)
    for (const a of c.agents) a.cli = cli
    return c
  }
  if (template === 'minimal') {
    const c = defaults(cli, 'standard')
    c.agents = [
      {
        ...c.agents[0],
        stage: 'Analyze',
        name: 'Pip',
        instructions:
          'Inspect the repository and answer the task with evidence from relevant files. Identify outstanding questions.',
      },
    ]
    c.scorers = []
    return c
  }
  return {
    ...runDefaults,
    team: '',
    skills: [],
    tools: [],
    mcp: [],
    agents: stages.map((s, i) => ({
      stage: s,
      write: i === 2,
      optional: i === 1,
      name: agentNames[i],
      instructions: instructions[i],
      cli,
      model: '',
      enabled: true,
      gate: i === 1 || i === 3,
    })),
    scorers: [
      {
        name: 'Code quality',
        rubric:
          'Assess correctness, simplicity, error handling and consistency with project conventions. Deduct for unnecessary churn or unhandled edge cases.',
        threshold: 80,
        enabled: true,
        cli,
        model: '',
      },
      {
        name: 'Test coverage',
        rubric:
          'Assess evidence of validation, test relevance and protection against regressions. Penalize redundant tests.',
        threshold: 75,
        enabled: false,
        cli,
        model: '',
      },
    ],
    inputPrice: 0,
    outputPrice: 0,
    context: '',
  }
}
const linearIds = z
  .array(z.uuid())
  .min(1)
  .max(50)
  .refine((ids) => new Set(ids).size === ids.length, 'Choose each item only once.')
  .optional()
export const automation = z.object({
  name: nonempty.max(60),
  kind: z.enum(['Webhook', 'Schedule', 'GitHub', 'Linear', 'Slack', 'Jira']),
  connected: z.boolean().optional(),
  updates: z.boolean().optional(),
  conversation: z.boolean().optional(),
  linearLabels: linearIds,
  linearReviewers: linearIds,
  teamCommands: z.boolean().optional(),
  condition: nonempty.max(160).optional(),
  startState: nonempty.max(160).optional(),
  reviewState: nonempty.max(160).optional(),
  notifyChannel: z
    .string()
    .regex(/^[CG][A-Z0-9]+$/)
    .optional(),
  mergeState: nonempty.max(160).optional(),
  scopeName: nonempty.max(200).optional(),
  conditionName: nonempty.max(200).optional(),
  githubLabels: z
    .array(nonempty.max(100).regex(/^[^\r\n]+$/))
    .min(1)
    .max(50)
    .optional(),
  pollMinutes: z.union([z.literal(1), z.literal(5), z.literal(15), z.literal(60)]).optional(),
  scope: z.string().trim().max(200).optional(),
  secretRef: z
    .string()
    .regex(/^FOUNDRY_HOOK_[A-Z0-9_]+$/)
    .optional(),
  prompt: z.string().max(8000),
  hours: z.number().int().min(1).max(720),
  enabled: z.boolean(),
})
export const benchmark = z.object({ runId: nonempty, model, cli: cli.optional() })
