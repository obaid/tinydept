import { randomBytes, randomUUID, createHash } from 'node:crypto'
import { pending } from './inbox.js'
import { group } from './stages.js'
import { beforeShip, issueDependencies, reviewProblem, needsVideo } from '../src/delivery.js'
import { matchingLabels } from './issue-labels.js'
import { event } from './github.js'

export const issueDigest = (issue) =>
  createHash('sha256')
    .update(JSON.stringify([issue.title, issue.body || '']))
    .digest('hex')
const id = () => randomBytes(4).toString('hex').toUpperCase()
const unsafe =
  /(?:-----BEGIN .*PRIVATE KEY|\b(?:gh[pousr]_|github_pat_|sk-|xox[baprs]-)[\w-]{10,}|\b(?:password|token|authorization|api[_-]?key|secret)\s*[:=]|(?:\/Users\/|\/home\/|\/private\/|\/var\/|\/tmp\/)|(?:localhost|127\.0\.0\.1):\d+)/i
// Keep tables, emphasis and inline code. Strip mentions, images, HTML, links,
// references and command-looking lines. Never forward prompts, tool output,
// private discussion turns, test logs or links from the model.
function excerpt(value, limit = 1100) {
  const text = String(value || '')
  if (unsafe.test(text)) return '[Private details withheld. Review locally.]'
  return (
    text
      .slice(0, limit)
      .replace(/https?:\/\/\S+/gi, '[link omitted]')
      .replace(/@/g, '＠')
      .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, ' ')
      .replace(
        /[<>\[\]#]/g,
        (c) => ({ '<': '&lt;', '>': '&gt;', '[': '&#91;', ']': '&#93;', '#': '&#35;' })[c],
      )
      .replace(/^(\s*)\/dept\b/gim, '$1／dept')
      .replace(/^`{3,}|^~{3,}/gm, '')
      .trim() + (text.length > limit ? '…' : '')
  )
}
function agents(r) {
  return group(r).map((i) => r.config.agents[i])
}
function state(r) {
  if (r.pr) return r.integrationMerged || r.pull?.mergedAt ? 'Merged' : 'PR opened'
  if (r.shipping) return 'Publishing draft'
  if (r.shipError) return 'Draft needs attention'
  if (r.paused) return r.status === 'Running' ? 'Pausing after this stage' : 'Paused'
  if (r.intake && r.status === 'Waiting') return 'Intake approval'
  if (r.asking) return 'Answering a follow-up · still paused'
  if (r.status === 'Waiting') return pending(r).length ? 'Needs answers' : 'Needs approval'
  return r.status
}
const heading = (r) => '**Tiny Dept. · Run ' + r.number + '**'
function summary(r) {
  const stage = r.intake
    ? 'Waiting for the first review'
    : agents(r)
        .map((a) => excerpt(a.name) + ' · ' + excerpt(a.stage))
        .join(' + ')
  const blocks = r.blockers?.map((b) => 'Run ' + b.run).join(', ')
  return [
    heading(r) + ' · **' + state(r) + '**',
    stage + (blocks ? ' · Waiting on ' + blocks : ''),
    r.pr ||
      (r.paused
        ? 'Resume with `/dept resume`.'
        : 'Use `/dept status` for progress. Only explicit commands can advance a run.'),
  ].join('\n\n')
}
const canDraft = (f, r) =>
  f.deliveryMode === 'draft' &&
  r.hasPatch &&
  !r.pr &&
  !r.shipping &&
  (beforeShip(r) || (r.status === 'Completed' && !r.shipError))
const needsDecision = (f, r) =>
  !r.paused &&
  !r.pr &&
  !r.shipping &&
  (r.status === 'Waiting' || canDraft(f, r) || r.status === 'Failed')
const signature = (f, r) =>
  JSON.stringify([
    r.updated,
    r.status,
    r.step,
    r.intake,
    r.previewTree,
    r.evidence?.at(-1)?.id,
    f.deliveryMode,
    r.paused,
  ])
function gateText(f, r, g) {
  const intro = heading(r) + ' · '
  const approve = '`/dept approve ' + g.ref + '`'
  if (r.intake) {
    const deps = issueDependencies(f, r).map((d) => '#' + d.issue.split('#').at(-1))
    for (const number of r.issueThread.dependencies || []) {
      const source = f.runs.find((item) => item.number === number)?.githubIssue
      if (source) deps.push('#' + source.split('#').at(-1))
    }
    return (
      intro +
      '**Review intake**\n\n' +
      (deps.length ? 'Wait for merged dependencies ' + deps.join(', ') + '. ' : '') +
      'Review the issue above. ' +
      approve +
      ' authorizes work in a new worktree. Publishing requires a separate approval.'
    )
  }
  if (r.status === 'Failed')
    return (
      intro +
      '**Stage failed**\n\nReview the run locally or retry with `/dept changes ' +
      g.ref +
      ' instructions`.'
    )
  const qs = pending(r)
  const names = agents(r)
    .map((a) => excerpt(a.name) + ' · ' + excerpt(a.stage))
    .join(' + ')
  const ask = 'Ask without resuming with `/dept ask ' + excerpt(agents(r)[0].name) + ' your question`.'
  if (qs.length)
    return (
      intro +
      '**Questions**\n\n' +
      qs
        .map((q, i) =>
          [
            '**' +
              excerpt(r.config.agents[q.step].name) +
              ' · ' +
              g.questions[i] +
              '** — ' +
              excerpt(q.question),
            q.options?.length ? 'Options · ' + q.options.map((x) => excerpt(x, 240)).join(' / ') : '',
            q.recommendation ? 'Recommendation · ' + excerpt(q.recommendation, 500) : '',
            '`/dept answer ' + g.questions[i] + ' your answer`',
          ]
            .filter(Boolean)
            .join('\n\n'),
        )
        .join('\n\n---\n\n') +
      '\n\n' +
      ask +
      ' All answers are required.'
    )
  const reports = group(r)
    .map((i) => {
      const report = r.history.findLast((h) => !h.user && !h.paused && h.step === i)
      return report ? '**' + excerpt(r.config.agents[i].name) + '** · ' + excerpt(report.text, 1450) : ''
    })
    .filter(Boolean)
  const problem = reviewProblem(r) || (needsVideo(r) ? 'Video evidence required.' : '')
  const checks = r.checks?.at(-1)
  const changes = '`/dept changes ' + g.ref + ' your feedback`'
  return [
    intro + '**' + names + '**',
    ...reports,
    r.previewTree && r.hasPatch
      ? 'Revision `' +
        r.previewTree.slice(0, 10) +
        '`' +
        (checks?.tree === r.previewTree ? ' · Required tests exited ' + checks.exit : '')
      : '',
    problem ||
      (g.patch
        ? approve +
          ' authorizes ' +
          (beforeShip(r) ? 'Ship and ' : '') +
          'a draft PR for this patch only. Only the connected operator can publish. No merge.'
        : approve + ' accepts this stage.'),
    r.status === 'Waiting' ? ask + ' Request revisions with ' + changes + '.' : '',
  ]
    .filter(Boolean)
    .join('\n\n')
}

export function conversations({ current, save, record, runAction, patchHash, client }) {
  const busy = new Set(),
    due = new WeakMap()
  function linked(f, a, r) {
    const t = r.originTicket
    return (
      current(f, a) &&
      a.updates &&
      a.conversation &&
      r.automationId === a.id &&
      Number.isSafeInteger(r.issueThread?.userId) &&
      t?.kind === 'GitHub' &&
      t.account === f.integrations?.GitHub?.id &&
      r.issueThread.userId === f.integrations.GitHub.userId &&
      f.github === a.scope &&
      t.repo === a.scope &&
      Number.isSafeInteger(t.number) &&
      r.githubIssue === a.scope.toLowerCase() + '#' + t.number
    )
  }
  async function syncThread(f, a, r, api, rows) {
    const t = r.originTicket,
      thread = r.issueThread
    const guard = () => {
      if (!linked(f, a, r)) throw Error('Connection changed.')
    }
    const matching = rows.filter(
      (c) =>
        c.issue_url?.toLowerCase() ===
        'https://api.github.com/repos/' + r.githubIssue.replace('#', '/issues/'),
    )
    const persist = () => save(f, r)
    // Reconcile an interrupted POST by its unique marker before retrying.
    async function post(text, edit) {
      guard()
      const marker = '<!-- tinydept:' + thread.outbox.key + ' -->'
      const prior = matching.find(
        (c) => c.body?.endsWith(marker) && c.user?.login === f.integrations.GitHub.name,
      )
      const sent = prior || (await api.comment(t, text + '\n\n' + marker, edit))
      guard()
      if (!Number.isSafeInteger(sent?.id)) throw Error('Invalid comment receipt.')
      return sent.id
    }
    async function flush() {
      if (!thread.outbox) return
      const { text, kind } = thread.outbox
      const received = await post(text, kind === 'summary' ? thread.summaryId : undefined)
      if (kind === 'summary') {
        thread.summaryId = received
        thread.summary = text
      }
      thread.sent = [...(thread.sent || []), received].slice(-80)
      delete thread.outbox
      record(f, a, 'GitHub · ' + kind, r)
      persist()
    }
    function queue(kind, text) {
      thread.outbox = { key: randomUUID(), kind, text }
      persist()
    }
    await flush()
    async function refresh() {
      const text = summary(r)
      if (text !== thread.summary) {
        queue('summary', text)
        await flush()
      }
    }
    await refresh()
    if (
      r.pr ||
      r.status === 'Cancelled' ||
      (r.status === 'Completed' && !r.shipping && !canDraft(f, r))
    ) {
      // Ship can complete during the GitHub write. Only retire a thread
      // after GitHub acknowledged the actual terminal state.
      if (thread.summary !== summary(r)) await refresh()
      thread.closed = thread.summary
      persist()
      return
    }
    const user = f.integrations.GitHub
    for (const c of matching) {
      if (
        !Number.isSafeInteger(c.id) ||
        c.id <= Math.max(thread.last || 0, thread.summaryId) ||
        thread.sent.includes(c.id) ||
        c.user?.type !== 'User' ||
        c.performed_via_github_app ||
        !c.body ||
        c.created_at !== c.updated_at ||
        !(Date.parse(c.created_at) >= (a.listenFrom || 0))
      )
        continue
      const owner = c.user.id === user.userId
      const permission =
        owner || (thread.team && a.teamCommands) ? await api.permission(a.scope, c.user.login) : null
      guard()
      if (
        !Number.isSafeInteger(c.user.id) ||
        permission?.user?.id !== c.user.id ||
        !['write', 'admin', 'maintain'].includes(permission.permission)
      ) {
        // A permission change must never revive a previously denied comment.
        thread.last = c.id
        persist()
        continue
      }
      const issue = await api.issue(t)
      guard()
      if (
        issue.state !== 'open' ||
        issue.pull_request ||
        issue.number !== t.number ||
        issue.repository_url?.toLowerCase() !==
          'https://api.github.com/repos/' + a.scope.toLowerCase() ||
        (a.githubLabels && !matchingLabels(a.githubLabels, issue.labels).length)
      ) {
        thread.last = c.id
        persist()
        continue
      }
      const actor = { name: 'GitHub · ' + c.user.login, owner, role: 'operator', github: true }
      const match = c.body.trim().match(/^\/dept[ \t]+([a-z]+)(?:\s+([\s\S]+))?$/i)
      if (!match) {
        thread.last = c.id
        if (!/^\/dept\b/i.test(c.body.trim())) {
          thread.notes = [
            ...thread.notes,
            { by: c.user.login, text: c.body.slice(0, 1200), id: c.id },
          ].slice(-20)
          event(r, 'GitHub comment · ' + c.body.slice(0, 500), actor.name)
        }
        persist()
        continue
      }
      const verb = match[1].toLowerCase(),
        arg = match[2]?.trim() || ''
      const gate = thread.gate
      const live = () => gate && gate.signature === signature(f, r) && needsDecision(f, r)
      const stale = 'That decision is no longer available. Check the latest Tiny Dept. comment.'
      const apply = async (data) => {
        guard()
        const previous = thread.last
        thread.last = c.id
        try {
          const denied = await runAction(f, r, actor, { expected: r.updated, ...data }, guard)
          if (denied) throw Error('Permission denied')
        } catch (e) {
          thread.last = previous
          throw e
        }
      }
      async function handle() {
        if (verb === 'status' && !arg) return summary(r)
        if (r.asking) return 'A follow-up is in progress. Wait for the reply and send a new comment.'
        if (verb === 'ask' && live() && r.status === 'Waiting' && !r.intake) {
          const candidates = group(r).filter((i) =>
            arg.toLowerCase().startsWith(r.config.agents[i].name.toLowerCase() + ' '),
          )
          if (candidates.length !== 1) return 'Choose an agent in the waiting stage.'
          const step = candidates[0]
          await apply({
            action: 'ask',
            step,
            question: arg.slice(r.config.agents[step].name.length).trim(),
            turn: r.discussion?.length || 0,
          })
          return
        }
        if (['pause', 'resume'].includes(verb) && !arg) {
          if (verb === 'resume' && !r.paused) return 'This run is not paused by a command.'
          await apply({ action: verb })
          return
        }
        if (verb === 'depends' && /^#[1-9]\d*$/.test(arg)) {
          const parent = f.runs.find((item) => item.githubIssue === a.scope.toLowerCase() + arg)
          if (!parent || parent === r || parent.intake || parent.status === 'Cancelled')
            return 'No eligible run for that dependency.'
          if (r.intake) {
            if (thread.dependencies?.length >= 12) return 'Limit each run to 12 dependencies.'
            thread.dependencies = [...new Set([...(thread.dependencies || []), parent.number])]
            r.updated = Math.max(Date.now(), r.updated + 1)
            return 'Added ' + arg + ' as a merge prerequisite. Review the new intake decision.'
          }
          await apply({
            action: 'block',
            blockers: [{ run: parent.number, until: 'merged', reason: 'GitHub dependency ' + arg }],
          })
          return
        }
        if (!live()) return stale
        const [, ref, body] = arg.match(/^(\S+)(?:\s+([\s\S]+))?$/) || []
        if (verb === 'answer' && body && body.length <= 2000 && gate.questions.includes(ref)) {
          const i = gate.questions.indexOf(ref)
          if (gate.answers[i]) return 'That question already has an answer.'
          const answers = { ...gate.answers, [i]: body }
          if (Object.keys(answers).length === gate.questions.length)
            await apply({ action: 'answer', answers: gate.questions.map((_, i) => answers[i]) })
          else {
            gate.answers = answers
            event(r, 'Answered ' + ref, actor.name)
            return (
              'Answer recorded. Still waiting for ' +
              gate.questions.filter((_, i) => !answers[i]).join(', ') +
              '.'
            )
          }
          return 'Answers accepted. Resuming the stage.'
        }
        if (ref !== gate.ref || gate.questions.length) return stale
        if (verb === 'changes' && body && !r.intake && ['Waiting', 'Failed'].includes(r.status)) {
          await apply({ action: 'retry', feedback: body })
          return
        }
        if (verb !== 'approve' || body || r.status === 'Failed') return stale
        if (r.intake) {
          if (thread.digest !== issueDigest(issue))
            return 'The issue changed after intake. Review the original request in the Inbox before approving.'
          const deps = issueDependencies(f, r)
          if (deps.some((d) => !d.run))
            return 'A dependency is unresolved. Review the prerequisite first.'
          const runs = new Set([...deps.map((d) => d.run), ...(thread.dependencies || [])])
          await apply({
            action: 'approve',
            blockers: [...runs].map((run) => ({
              run,
              until: 'merged',
              reason: 'GitHub issue dependency',
            })),
          })
        } else if (gate.patch) {
          if (!owner || (await api.localUser()).id !== user.userId)
            return 'Draft publishing requires the verified operator and matching local GitHub CLI sign-in.'
          if (!live()) return stale
          await apply({
            action: r.status === 'Completed' ? 'publish' : 'approve',
            shipDraft: true,
            patch: gate.patch,
            evidenceId: gate.evidence,
          })
        } else await apply({ action: 'approve' })
      }
      let reply
      try {
        reply = await handle()
      } catch {
        guard()
        reply =
          'Command could not be applied. Check the current decision, dependencies, verification and permissions before retrying.'
      }
      thread.last = c.id
      record(f, a, 'GitHub · /dept ' + verb.slice(0, 24) + ' · ' + c.user.login, r)
      if (reply && verb !== 'status') queue('reply', heading(r) + ' · ' + reply)
      else if (reply) queue('status', reply)
      persist()
      await flush()
    }
    for (const turn of r.discussion || []) {
      if (!turn.github || !turn.finished || turn.posted) continue
      const name = excerpt(r.config.agents[turn.step].name)
      turn.posted = true
      queue(
        'follow-up',
        heading(r) +
          ' · **' +
          name +
          '**\n\n' +
          (turn.error ? 'Follow-up interrupted. Please ask again.' : excerpt(turn.reply, 2600)) +
          '\n\nThis reply does not authorize any action.',
      )
      await flush()
    }
    if (needsDecision(f, r) && thread.gate?.signature !== signature(f, r)) {
      const version = signature(f, r)
      const patch = canDraft(f, r) ? await patchHash(r) : null
      guard()
      if (signature(f, r) !== version) return
      const qs = pending(r)
      const gate = (thread.gate = {
        signature: version,
        patch,
        evidence: r.evidence?.at(-1)?.id || null,
        ref: (r.intake ? 'I' : patch ? 'P' : 'A') + id(),
        questions: qs.map(() => 'Q' + id()),
        answers: {},
      })
      queue('decision', gateText(f, r, gate))
      await flush()
    }
    await refresh()
  }
  async function sync(f, a) {
    const threads = f.runs.filter(
      (r) =>
        linked(f, a, r) &&
        (!r.issueThread.closed ||
          r.issueThread.closed !== r.issueThread.summary ||
          r.issueThread.summary !== summary(r)),
    )
    if (!threads.length || busy.has(f)) return
    busy.add(f)
    const check = Date.now()
    due.set(a, check + 15000)
    try {
      const api = await client(f, 'GitHub', true)
      const since = Math.max(
        a.listenFrom || 0,
        (a.commentsChecked || Math.min(...threads.map((r) => r.created))) - 120000,
      )
      const rows = []
      for (let page = 1; ; page++) {
        const batch = await api.comments(a.scope, since, page)
        rows.push(...batch)
        if (batch.length < 100) break
        if (!current(f, a)) return
      }
      rows.sort((l, r) => l.id - r.id)
      let failed = false
      for (const r of threads) {
        if (!linked(f, a, r)) return
        try {
          await syncThread(f, a, r, api, rows)
        } catch {
          // A locked or deleted ticket must not block the rest of the team.
          // Keep the cursor in place so the next poll can replay missed replies.
          if (!current(f, a)) return
          failed = true
          record(f, a, 'GitHub · Could not sync issue #' + r.originTicket.number, r, true)
        }
      }
      if (!current(f, a)) return
      if (failed) {
        a.conversationError =
          'Check issue access in automation history. Other conversations are still active.'
        save(f)
        return
      }
      a.commentsChecked = check
      delete a.conversationError
      save(f)
    } catch {
      if (current(f, a)) {
        due.set(a, Date.now() + 60000)
        a.conversationError =
          'Issue sync failed. Check the GitHub account and Issues write access. Retrying in a minute.'
        record(f, a, a.conversationError, null, true)
        save(f)
      }
    } finally {
      busy.delete(f)
    }
  }
  return {
    sync,
    busy: (f) => busy.has(f),
    tick(f, a) {
      if (!(due.get(a) > Date.now())) void sync(f, a)
    },
  }
}
