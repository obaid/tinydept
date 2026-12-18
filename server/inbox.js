import { z } from 'zod'
import { group } from './stages.js'

const short = z.string().trim().min(1).max(500)
const batch = z
  .array(
    z.object({
      question: short,
      recommendation: z.string().trim().max(1000).optional(),
      evidence: z.string().trim().max(1000).optional(),
      options: z.array(short).max(5).default([]),
    }),
  )
  .min(1)
  .max(6)

export const inboxPrompt = `
If a material decision requires human input to continue safely, pause before editing. Ask all blocking questions together (1–6). Respond with a single JSON object of this form, without Markdown:
{"factoryQuestions":[{"question":"What should change?","recommendation":"Explain your recommendation","evidence":"Relevant fact or file and line","options":["First option","Second option"]}]}
Only question is required. Options are short suggested answers (up to 5). Never ask for credentials. Check earlier human answers first. This pauses and reruns the current stage group from its input. Do not use this format for routine approvals or nonblocking findings. Otherwise finish the assigned work normally.`

export function parseQuestions(text, step) {
  const raw = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
  if (!/"factoryQuestions"\s*:/.test(raw)) return []
  try {
    const prompts = batch.parse(JSON.parse(raw).factoryQuestions)
    return prompts.map((q) => ({ ...q, step }))
  } catch {
    throw Error(
      'Could not read the agent’s questions. Retry the stage with a valid factoryQuestions response.',
    )
  }
}

// For reports written before the inbox protocol, only recognize explicitly
// labeled sections with numbered, bold questions at a pending approval gate.
export function pending(r) {
  if (r.status !== 'Waiting' || r.intake) return []
  if (r.questions) return r.questions
  if (r.inboxVersion) return []
  const questions = []
  for (const step of group(r)) {
    const report = r.history.findLast((h) => !h.user && h.step === step)?.text
    const section = report
      ?.split(/^#{1,5} /m)
      .find((part) => /^(?:Decisions needed|Open questions|Questions for you)/i.test(part))
    if (!section) continue
    for (const [, question, detail] of section.matchAll(/^\d+\.\s+\*\*([^\n]{1,499}\?)\*\*([^\n]*)/gm)) {
      questions.push({ step, question, evidence: detail.trim().slice(0, 1000), options: [] })
      if (questions.length >= 6) return questions
    }
  }
  return questions
}

export function answer(r, body, author) {
  const questions = pending(r)
  if (!questions.length || body.expected !== r.updated)
    throw Error('Questions changed. Reopen the run before answering.')
  const answers = z
    .array(z.string().trim().min(1).max(2000))
    .length(questions.length)
    .parse(body.answers)
  const decisions = questions.map((q, i) => ({ ...q, answer: answers[i] }))
  const text = decisions.map((d) => d.question + '\n' + d.answer).join('\n\n')
  const at = Date.now()
  r.history.push({ user: true, step: r.step, at, author, decisions, text })
  ;(r.activity ??= []).push({
    kind: 'answer',
    at,
    step: r.step,
    by: author,
    text: author + ' answered ' + questions.length + ' question' + (questions.length === 1 ? '' : 's'),
  })
  r.inboxVersion = 1
  delete r.questions
  r.status = 'Queued'
  r.scores = []
}
