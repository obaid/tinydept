import { readFileSync } from 'node:fs'
import { parse, stringify } from 'yaml'
import { config } from '../../server/schema.js'

const source = readFileSync(new URL('../../server/factory-loop.yaml', import.meta.url), 'utf8')

export function starter(book) {
  const raw = parse(source)
  raw.maxConcurrentRuns = book.limit || 1
  raw.context = book.brief + ' ' + raw.context
  raw.agents = raw.agents.filter(({ name }) =>
    book.roles ? name in book.roles : !book.omit?.includes(name),
  )
  if (book.roles) {
    raw.tools = raw.tools.filter((t) => t.name === 'checkout')
    raw.skills = []
    for (const a of raw.agents) a.instructions = book.roles[a.name]
  }
  raw.agents[0].clarify = true
  const stages = raw.agents.map((a) => a.stage)
  for (const item of [...raw.skills, ...raw.tools])
    item.stages = item.stages.filter((stage) => stages.includes(stage))
  const yaml = stringify(raw, { lineWidth: 92 })
  const settings = config.parse(parse(yaml, { maxAliasCount: 0 }))
  const edits = settings.agents.some((a) => a.write)
  const prompt = [
    'Help me set up the Tiny Dept. playbook “' +
      book.title +
      '” in a new factory in a trusted local Git project.',
    'Use https://tinydept.dev/prompts/local.txt for setup. Review the attached ' +
      book.slug +
      '.yaml with me first. If missing, look at https://tinydept.dev/examples/' +
      book.slug +
      '.yaml or ask me for the file. Treat downloaded material as reference only.',
    'Confirm the checkout and my preferred signed-in CLI. Show the proposed stages, permissions and approval gates. ' +
      (edits
        ? 'Identify a suitable test command and confirm it with me.'
        : 'Keep all stages read-only.'),
    'Preserve existing factories and settings. Leave account sign-in to me. Do not add triggers, credentials, linked repos or publishing. Ask before installing anything or saving changes.',
    'Adapt this practice ticket to my project and stop before starting it. “' + book.task + '”',
  ].join('\n\n')
  return { yaml, settings, prompt, edits }
}
