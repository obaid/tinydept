import { issueDigest } from './conversations.js'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { matchingLabels, sameFilter } from './issue-labels.js'

const exec = promisify(execFile)
const minute = 60_000
const validScope = (scope) => /^[\w.-]+\/[\w.-]+$/.test(scope)

export const polling = (a) => a?.kind === 'GitHub' && !!a.pollMinutes

export function pollSettings(f, a, previous, project, now = Date.now()) {
  if (!project) throw Error('GitHub polling is available in local project mode only.')
  if (!validScope(f.github) || a.scope !== f.github)
    throw Error(
      'Choose this project’s GitHub repository. Check the origin remote and restart the factory.',
    )
  if (f.automations.some((other) => other !== previous && polling(other)))
    throw Error('This project already has a GitHub poller. Edit the existing automation.')
  const keep =
    polling(previous) &&
    previous.scope === a.scope &&
    previous.enabled === a.enabled &&
    sameFilter(previous.githubLabels, a.githubLabels)
  return {
    // A new filter starts now, so broadening it can't import previously skipped issues.
    pollFrom: keep ? previous.pollFrom : now,
    checked: keep ? previous.checked : undefined,
    pollError: keep ? previous.pollError : undefined,
    next: now,
  }
}

async function readPage(scope, since, page, signal, token) {
  const query = new URLSearchParams({
    state: 'open',
    sort: 'created',
    direction: 'asc',
    per_page: '50',
    page: String(page),
    since: new Date(since).toISOString().replace(/\.\d+Z$/, 'Z'),
  })
  return githubPage(scope, 'issues?' + query, signal, token)
}

async function githubPage(scope, path, signal, token) {
  const { stdout } = await exec(
    'gh',
    ['api', '--hostname', 'github.com', 'repos/' + scope + '/' + path],
    {
      signal,
      timeout: 30000,
      maxBuffer: 12 * 1024 * 1024,
      env: { ...process.env, ...(token ? { GH_TOKEN: token } : {}), GH_PROMPT_DISABLED: '1' },
    },
  )
  const rows = JSON.parse(stdout)
  if (!Array.isArray(rows)) throw Error('Invalid GitHub response')
  return rows
}

export async function repositoryLabels(scope, token) {
  if (!validScope(scope)) throw Error('Check the GitHub origin remote.')
  const names = []
  const signal = AbortSignal.timeout(15000)
  try {
    for (let page = 1; ; page++) {
      const labels = await githubPage(scope, 'labels?per_page=100&page=' + page, signal, token)
      names.push(...labels.map((label) => label.name))
      if (labels.length < 100) return names
    }
  } catch {
    throw Error('Could not load repository labels. Check GitHub CLI access.')
  }
}

// For older issues, an updated timestamp alone could just mean someone commented.
// Only fetch history for an open, currently matching issue without an intake.
async function recentlyLabeled(scope, number, names, since, signal, token) {
  for (let page = 1; ; page++) {
    const events = await githubPage(
      scope,
      'issues/' + number + '/events?per_page=100&page=' + page,
      signal,
      token,
    )
    if (
      events.some(
        (e) =>
          e.event === 'labeled' &&
          Date.parse(e.created_at) >= since &&
          matchingLabels(names, [e.label]).length,
      )
    )
      return true
    if (events.length < 100) return false
  }
}

export async function previewIssues(a, token) {
  if (!validScope(a.scope)) throw Error('Check GitHub repository.')
  const issues = await githubPage(
    a.scope,
    'issues?state=open&per_page=50',
    AbortSignal.timeout(15000),
    token,
  )
  return issues
    .filter(
      (i) => !i.pull_request && (!a.githubLabels || matchingLabels(a.githubLabels, i.labels).length),
    )
    .map((i) => ({ title: '#' + i.number + ' · ' + i.title }))
}

export function issuePoller({
  enqueue,
  save,
  credentials,
  attribute,
  record,
  fetchPage = readPage,
  labelAdded = recentlyLabeled,
}) {
  const active = new Map()
  const controller = new AbortController()
  const current = (f, a) =>
    !controller.signal.aborted && !f.factoryState && f.automations.includes(a) && polling(a) && a.enabled

  async function check(f, a) {
    const start = Date.now()
    let received = 0
    let error
    try {
      if (!f.github || f.github !== a.scope) {
        error = 'Repository changed. Check your Git remote and edit this automation.'
      } else {
        // GitHub filters on updated_at. Overlap checks for delayed indexing and
        // deduplicate by issue identity, even after edits, retries or a restart.
        const token = credentials ? (await credentials(f, 'GitHub')).token : undefined
        const since = Math.max(a.pollFrom, (a.checked || 0) - 2 * minute)
        pages: for (let page = 1; ; page++) {
          const issues = await fetchPage(a.scope, since, page, controller.signal, token)
          if (!current(f, a)) return { received, stopped: true }
          for (const issue of issues) {
            if (
              issue.pull_request ||
              issue.state !== 'open' ||
              !Number.isFinite(Date.parse(issue.created_at)) ||
              !Number.isSafeInteger(issue.number) ||
              issue.number < 1 ||
              issue.repository_url?.toLowerCase() !==
                'https://api.github.com/repos/' + a.scope.toLowerCase()
            )
              continue
            const id = a.scope.toLowerCase() + '#' + issue.number
            if (f.runs.some((r) => r.githubIssue === id)) continue
            const matches = matchingLabels(a.githubLabels, issue.labels)
            if (a.githubLabels && !matches.length) continue
            if (Date.parse(issue.created_at) < a.pollFrom) {
              if (!matches.length) continue
              const added = await labelAdded(
                a.scope,
                issue.number,
                matches,
                since,
                controller.signal,
                token,
              )
              if (!current(f, a)) return { received, stopped: true }
              if (!added || f.runs.some((r) => r.githubIssue === id)) continue
            }
            if (
              f.runs.filter((r) => r.intake && r.status === 'Waiting').length >= 50 ||
              f.runs.filter((r) => ['Queued', 'Blocked'].includes(r.status)).length >= 50
            ) {
              error = 'Inbox or queue full. Review pending requests before checking again.'
              break pages
            }
            const title = 'GitHub #' + issue.number + ' · ' + issue.title
            const link = 'https://github.com/' + a.scope + '/issues/' + issue.number
            const header = [title, link, a.prompt].filter(Boolean).join('\n') + '\n\n'
            const body = issue.body || ''
            const prompt =
              header +
              (header.length + body.length > 10000
                ? body.slice(0, 9960 - header.length) + '\n[See GitHub for the full issue.]'
                : body)
            const run = enqueue(f, { prompt }, 'GitHub')
            run.githubIssue = id
            run.intake = true
            run.status = 'Waiting'
            attribute?.(f, a, run, { repo: a.scope, number: issue.number })
            if (run.issueThread) run.issueThread.digest = issueDigest(issue)
            save(f, run)
            received++
          }
          if (issues.length < 50) break
        }
      }
    } catch (e) {
      if (!current(f, a)) return { received, stopped: true }
      error =
        e.code === 'ENOENT'
          ? 'Open CLI sign-ins as the owner to install GitHub CLI.'
          : 'Check GitHub in CLI sign-ins, repository access and your connection.'
    }
    if (!error) a.checked = start
    record?.(f, a, error || 'Checked · ' + received + ' new', null, !!error)
    a.pollError = error
    a.next = Date.now() + a.pollMinutes * minute
    save(f)
    return { received, error }
  }
  function poll(f, a) {
    if (!current(f, a)) throw Error('Enable this GitHub poller before checking.')
    if (!active.has(a.id))
      active.set(
        a.id,
        check(f, a).finally(() => active.delete(a.id)),
      )
    return active.get(a.id)
  }
  return {
    poll,
    busy: () => active.size > 0,
    tick(f, a) {
      if (current(f, a) && a.next <= Date.now()) void poll(f, a)
    },
    stop() {
      controller.abort()
    },
  }
}
