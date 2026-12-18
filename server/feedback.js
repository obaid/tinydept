import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { parse } from 'parse5'
import { z } from 'zod'

// Only a runner-owned file supplies the destinations. Never fetch a PR, model or form URL.
const plan = z.object({
  run: z.string().uuid().optional(),
  checks: z
    .array(
      z.object({
        url: z
          .string()
          .url()
          .refine((s) => {
            const u = new URL(s)
            return u.protocol === 'https:' && !u.username && !u.password && !u.hash && !u.search
          }),
        name: z.string().trim().min(1).max(100),
        tag: z.string().regex(/^[a-z][a-z0-9-]*$/),
        attributes: z.record(z.string(), z.string()).refine((a) => Object.keys(a).length > 0),
        count: z.number().int().positive().default(1),
      }),
    )
    .min(1)
    .max(12),
})
export async function feedbackPlan(home, f, r) {
  if (!r.pr) return
  try {
    const raw = await readFile(join(home, 'checks', f.id + '.json'), 'utf8')
    const data = plan.parse(JSON.parse(raw))
    if (!data.run || data.run === r.id) return data.checks
  } catch (e) {
    if (e.code !== 'ENOENT') throw Error('Invalid production checks file for this factory.')
  }
}
async function page(url) {
  const reply = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
    headers: { 'cache-control': 'no-cache' },
  })
  if (!reply.ok || !reply.headers.get('content-type')?.includes('text/html'))
    throw Error('Production page unavailable. Check the URL and response.')
  const parts = []
  let length = 0
  for await (const part of reply.body) {
    length += part.length
    if (length > 2_000_000) throw Error('Production page exceeds 2 MB.')
    parts.push(part)
  }
  return Buffer.concat(parts).toString()
}
function countMatches(doc, { tag, attributes }) {
  const todo = [doc]
  let count = 0
  while (todo.length) {
    const n = todo.pop()
    if (
      n.tagName === tag &&
      Object.entries(attributes).every(([key, value]) =>
        n.attrs.some((a) => a.name === key && a.value === value),
      )
    )
      count++
    if (n.childNodes) for (const el of n.childNodes) todo.push(el)
  }
  return count
}
export async function measure(r, checks, by, read = page) {
  if (!checks || !r.pull?.matches) throw Error('Production checks are unavailable for this revision.')
  const hash = createHash('sha256').update(JSON.stringify(checks)).digest('hex')
  if (r.baseline && hash !== r.baseline.hash)
    throw Error('Production checks changed. Restore the original checks before comparing.')
  const released = r.release && r.pull.state === 'MERGED' && r.release.commit === r.pull.merge
  if (!released && (r.pull.state !== 'OPEN' || r.baseline))
    throw Error('Confirm the production deployment before running the comparison.')
  const pages = new Map()
  for (const { url } of checks) if (!pages.has(url)) pages.set(url, parse(await read(url)))
  const results = checks.map((c) => {
    const found = countMatches(pages.get(c.url), c)
    return { name: c.name, url: c.url, expected: c.count, found, passed: found === c.count }
  })
  const at = Date.now(),
    passed = results.filter((c) => c.passed).length
  const sample = { at, hash, results, passed }
  const before = r.baseline
  const score = passed + '/' + results.length
  const label = released ? 'Production check' : 'Production baseline'
  const note =
    label +
    ' · ' +
    (released && before ? before.passed + '/' + results.length + ' → ' : '') +
    score +
    ' matched. ' +
    results.map((c) => c.name + ' (' + c.found + '/' + c.expected + ')').join(', ')
  if (!released) r.baseline = sample
  else r.production = sample
  const result = !released
    ? label
    : !before
      ? label
      : passed === before.passed
        ? 'No improvement'
        : passed > before.passed
          ? 'Improved after release'
          : 'Regression'
  ;(r.activity ??= []).push({
    by,
    at,
    step: r.step,
    kind: released ? 'outcome' : 'github',
    result,
    note,
    text: released ? result + ' · ' + note : note,
    release: released ? r.release.commit : undefined,
    sample,
  })
}
