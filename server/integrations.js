import { verificationHold } from '../src/delivery.js'
import { provider, providers, vault } from './providers.js'
import { polling, previewIssues } from './issue-polling.js'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { installation } from './github-app.js'
import { conversations, issueDigest } from './conversations.js'
import { readPull } from './github.js'

export const linked = (a) => !!a?.connected || polling(a)
export function record(f, a, message, run, error = false) {
  const log = (f.automationHistory ??= [])
  // Keep only the latest quiet check for each rule so successful deliveries stay visible.
  if (message === 'Checked · 0 new') {
    f.automationHistory = log.filter(
      (x) => x.message !== message || (x.rule ? x.rule !== a.id : x.name !== a.name),
    )
  }
  f.automationHistory.unshift({
    at: Date.now(),
    rule: a.id,
    name: a.name,
    message,
    error,
    run: run?.number,
    id: run?.id,
  })

  if (f.automationHistory.length > 100) f.automationHistory.length = 100
}
export function attribute(f, a, r, target) {
  r.automationId = a.id
  if (target && a.updates)
    r.originTicket = {
      ...target,
      notifyChannel: a.notifyChannel,
      slackAccount: a.notifyChannel ? f.integrations.Slack.id : undefined,
      startState: a.startState,
      reviewState: a.reviewState,
      mergeState: a.mergeState,
      account: f.integrations?.[a.kind]?.id,
      kind: a.kind,
      scope: a.scope,
    }
  if (r.originTicket && polling(a) && a.conversation) {
    r.issueThread = { notes: [], team: !!a.teamCommands, userId: f.integrations.GitHub.userId }
  }
  if (r.originTicket && a.connected && a.kind === 'Linear' && a.conversation) {
    r.issueThread = {
      notes: [],
      userId: f.integrations.Linear.userId,
      labels: a.linearLabels,
      reviewers: a.linearReviewers,
      publisher: a.publisher,
      repo: f.github,
    }
  }
  record(f, a, r.intake ? 'Waiting for intake approval' : 'Queued', r)
}
const authError = 'Connection changed. Check Settings → Integrations.'
const full = (f) =>
  f.runs.filter((r) => r.intake && r.status === 'Waiting').length >= 50 ||
  f.runs.filter((r) => ['Queued', 'Blocked'].includes(r.status)).length >= 50
export function integrations({
  save,
  enqueue,
  runAction,
  patchHash,
  make = provider,
  store = vault,
  Socket = WebSocket,
  read = readPull,
}) {
  const active = new WeakMap(),
    sockets = new Map(),
    writing = new WeakSet(),
    locks = new Set()
  let stopped = false
  const current = (f, a) => !stopped && !f.factoryState && f.automations.includes(a) && a.enabled
  const settings = (f, kind) => f.integrations?.[kind]
  async function credentials(f, kind) {
    const link = settings(f, kind)
    if (link?.off || (!link && kind !== 'GitHub')) throw Error('Connect ' + kind + ' in Settings first.')
    if (!link?.key) return {}
    const keys = await store(f, kind).read()
    if (kind === 'GitHub' && link.app) return installation(f, keys)
    if (!keys.token) throw Error('Reconnect ' + kind + ' in Settings.')
    return keys
  }
  async function client(f, kind, verify = false) {
    const link = settings(f, kind)
    const api = make(kind, await credentials(f, kind))
    if (verify && link?.id) {
      const user = await api.identify(f)
      if (user.id !== link.id || (link.userId && user.userId !== link.userId)) throw Error(authError)
    }
    if (settings(f, kind) !== link) throw Error(authError)
    return api
  }
  async function connect(f, kind, data) {
    if (!providers.includes(kind)) throw Error('Unknown service.')
    const key = f.id + kind
    if (locks.has(key)) throw Error('Connection update in progress.')
    locks.add(key)
    try {
      const existing = settings(f, kind)
      const action = data.action
      if (action === 'test') {
        const api = await client(f, kind)
        const result = await api.identify(f)
        if (existing?.id && existing.id !== result.id) throw Error(authError)
        return result
      }
      const login = kind === 'Jira' && action === 'login'
      if (login) {
        try {
          await promisify(execFile)('acli', ['jira', 'auth', 'login', '--web'], { timeout: 180000 })
        } catch {
          throw Error(
            'Finish sign-in in your terminal with acli jira auth login --web and select Verify and connect.',
          )
        }
      }
      const disconnect = action === 'disconnect'
      if (!disconnect && !login && action !== 'connect') throw Error('Unknown connection action.')
      const clean = (x) => (typeof x === 'string' && x.length <= 4096 ? x.trim() : '')
      const token = clean(data.token),
        appToken = clean(data.appToken)
      const keys = kind === 'Slack' ? { token, appToken } : kind === 'Jira' ? {} : { token }
      if (
        !disconnect &&
        kind === 'Slack' &&
        (!token.startsWith('xoxb-') || !appToken.startsWith('xapp-'))
      )
        throw Error('Use a Slack bot token and an app-level token.')
      if (kind === 'GitHub' && data.token && !token) throw Error('Enter a valid GitHub token.')
      const app = kind === 'GitHub' && !disconnect && data.appId !== undefined
      if (app) {
        if (!/^[a-zA-Z0-9_-]{1,80}$/.test(data.appId) || !clean(data.pem) || token)
          throw Error('Enter an App ID and PEM key.')
        Object.assign(keys, { appId: data.appId, pem: clean(data.pem) })
      }
      const account = disconnect
        ? null
        : await make(kind, app ? await installation({ ...f, integrations: {} }, keys) : keys).identify(f)
      if (!disconnect && !account?.id) throw Error('Could not verify account.')
      if (!disconnect && existing?.id && account.id !== existing.id)
        throw Error('Disconnect the previous account before switching accounts.')
      if (!disconnect && (keys.token || app)) await store(f, kind).put(keys)
      else if (existing?.key) await store(f, kind).remove()
      const links = (f.integrations ??= {})
      links[kind] = disconnect
        ? { off: true }
        : { ...account, key: !!keys.token || app, app, checked: Date.now() }
      if (kind === 'Slack') closeSocket(f)
      f.automations = f.automations.map((a) => {
        if (disconnect && kind === 'Slack' && a.notifyChannel) return { ...a, notifyChannel: undefined }
        if (a.kind !== kind || !linked(a)) return a
        if (disconnect)
          return {
            ...a,
            enabled: false,
            updates: false,
            conversation: false,
            teamCommands: false,
            linearReviewers: undefined,
            notifyChannel: undefined,
            reviewState: undefined,
            startState: undefined,
            mergeState: undefined,
          }
        return { ...a, next: Date.now() }
      })
      save(f)
      return links[kind]
    } finally {
      locks.delete(key)
    }
  }
  async function options(f, kind, scope, field) {
    if (!['Linear', 'Slack', 'Jira'].includes(kind)) throw Error('Unknown source.')
    return (await client(f, kind, kind === 'Jira')).options(scope, field)
  }
  async function inspect(f, a) {
    if (polling(a)) {
      if (!f.github || f.github !== a.scope) throw Error('Check the project repository.')
      return previewIssues(a, (await credentials(f, 'GitHub')).token)
    }
    if (!a.scope) throw Error('Select a source first.')
    const api = await client(f, a.kind, true)
    if (a.kind === 'Slack') {
      const channel = (await api.options()).find((c) => c.id === a.scope)
      if (!channel) throw Error('Invite the Slack app to this channel first.')
      return [{ id: channel.id, title: 'Connected to ' + channel.name }]
    }
    if (!a.condition) throw Error('Select a status first.')
    return api.issues(a)
  }
  async function prepare(f, a, previous) {
    if (polling(a) && a.conversation && !settings(f, 'GitHub')?.userId)
      throw Error('Reconnect GitHub to verify the numeric account ID before accepting commands.')
    if (a.updates && !settings(f, a.kind)?.id)
      throw Error('Connect and verify this account in Settings before allowing writes.')
    if (
      a.enabled &&
      a.notifyChannel &&
      !(await options(f, 'Slack')).some((c) => c.id === a.notifyChannel)
    )
      throw Error('Select a Slack channel the app has joined.')
    if (!a.connected) {
      if (polling(a) && a.enabled && settings(f, 'GitHub')?.off) throw Error('Reconnect GitHub first.')
      return {}
    }
    if (
      !['Linear', 'Jira', 'Slack'].includes(a.kind) ||
      !a.scope ||
      a.secretRef ||
      (a.kind !== 'Slack' && (!a.condition || !a.pollMinutes)) ||
      (a.kind === 'Slack' && a.pollMinutes)
    )
      throw Error('Check the integration, source and status.')
    if (!a.enabled) return {}
    if (
      f.automations.some(
        (t) =>
          t !== previous &&
          t.connected &&
          t.enabled &&
          t.kind === a.kind &&
          t.scope === a.scope &&
          t.condition === a.condition,
      )
    )
      throw Error('An enabled rule already watches this source and condition.')
    const keep =
      previous?.enabled &&
      previous.connected &&
      previous.kind === a.kind &&
      previous.scope === a.scope &&
      previous.condition === a.condition &&
      JSON.stringify(previous.linearLabels) === JSON.stringify(a.linearLabels)
    const before = settings(f, a.kind)
    let publisher
    if (a.kind === 'Linear' && (a.conversation || a.linearLabels)) {
      const api = await client(f, 'Linear', true)
      if (a.linearLabels) {
        const available = await api.options(a.scope, 'labels')
        if (a.linearLabels.some((id) => !available.some((l) => l.id === id)))
          throw Error('Choose labels available to this team.')
      }
      if (a.conversation) {
        if (!before.userId) throw Error('Reconnect Linear to verify your user ID.')
        const ids = [before.userId, ...(a.linearReviewers || [])]
        const available = await api.members(a.scope, ids)
        if (ids.some((id) => !available.some((u) => u.id === id)))
          throw Error('Only active members of this Linear team can send commands.')
        if (f.github && f.deliveryMode === 'draft') {
          const account = await client(f, 'GitHub', true)
          publisher = (await account.localUser()).id
          if (
            !Number.isSafeInteger(publisher) ||
            (settings(f, 'GitHub')?.userId && settings(f, 'GitHub').userId !== publisher)
          )
            throw Error('Check the local GitHub CLI account before allowing draft PRs.')
        }
      }
    }
    const baseline = keep ? previous.baseline : (await inspect(f, a)).map((i) => i.id)
    if (before !== settings(f, a.kind)) throw Error(authError)
    return { baseline, publisher, checked: keep ? previous.checked : Date.now(), next: Date.now() }
  }
  function receive(f, a, item, target) {
    const id = [a.kind, settings(f, a.kind)?.id, item.id].join('/')
    const eventId = a.kind === 'Jira' ? undefined : [a.kind, a.scope, item.id].join('/')
    if (f.runs.some((r) => r.integrationIssue === id || (eventId && eventId === r.sourceEvent)))
      return false
    if (full(f)) throw Error('Inbox or queue full.')
    const prompt = [item.title, a.prompt, item.body].filter(Boolean).join('\n').slice(0, 10000)
    const r = enqueue(f, { prompt }, a.kind)
    r.integrationIssue = id
    if (eventId) r.sourceEvent = eventId
    r.intake = true
    r.status = 'Waiting'
    attribute(f, a, r, target)
    if (r.issueThread && a.kind === 'Linear') r.issueThread.digest = issueDigest(item.original)
    save(f, r)
    return true
  }
  async function check(f, a) {
    let received = 0
    try {
      const issues = await inspect(f, a)
      if (!current(f, a)) return { received, stopped: true }
      const previous = new Set(a.baseline)
      for (const item of issues)
        if (
          !previous.has(item.id) &&
          receive(f, a, item, {
            id: item.id,
            ...(a.kind === 'Linear' && a.conversation
              ? { identifier: item.identifier, url: item.url }
              : {}),
          })
        )
          received++
      a.baseline = issues.map((i) => i.id)
      a.checked = Date.now()
      delete a.pollError
      record(f, a, 'Checked · ' + received + ' new')
    } catch {
      if (!current(f, a)) return { received, stopped: true }
      a.pollError = full(f)
        ? 'Inbox or queue full.'
        : 'Check failed. Test the connection in Settings and verify the filter.'
      record(f, a, a.pollError, null, true)
    }
    a.next = Date.now() + a.pollMinutes * 60000
    save(f)
    return { received, error: a.pollError }
  }
  function poll(f, a) {
    if (!current(f, a) || a.kind === 'Slack') throw Error('Enable this polling automation first.')
    if (!active.has(a))
      active.set(
        a,
        check(f, a).finally(() => active.delete(a)),
      )
    return active.get(a)
  }

  function closeSocket(f) {
    const slot = sockets.get(f)
    sockets.delete(f)
    slot?.ws?.close()
    clearTimeout(slot?.timer)
  }
  const listeners = (f) => f.automations.filter((a) => a.connected && a.kind === 'Slack' && a.enabled)
  async function listen(f) {
    const slot = {}
    sockets.set(f, slot)
    const valid = () => sockets.get(f) === slot && !stopped
    function state(error) {
      if (!valid()) return
      for (const a of listeners(f)) {
        a.pollError = error
        if (!error) a.checked = Date.now()
        record(f, a, error || 'Socket connected', null, !!error)
      }
      save(f)
    }
    function retry() {
      if (!valid()) return
      state('Socket disconnected. Retrying in 30 seconds.')
      closeSocket(f)
      sockets.set(f, { timer: setTimeout(() => sockets.delete(f), 30000) })
    }
    try {
      const api = await client(f, 'Slack')
      const url = new URL(await api.socket())
      if (!valid()) return
      if (url.protocol !== 'wss:' || !url.hostname.endsWith('.slack.com')) throw Error()
      const ws = (slot.ws = new Socket(url.href))
      slot.timer = setTimeout(retry, 20000)
      ws.onopen = () => {
        clearTimeout(slot.timer)
        state()
      }
      ws.onclose = retry
      ws.onerror = retry
      ws.onmessage = ({ data }) => {
        if (!valid()) return
        try {
          const msg = JSON.parse(data)
          if (msg.type === 'disconnect') return retry()
          if (!msg.envelope_id) return
          const b = msg.payload,
            e = b?.event
          const [team, user] = settings(f, 'Slack').id.split('/')
          if (
            b?.team_id === team &&
            e?.type === 'app_mention' &&
            !e.bot_id &&
            e.user !== user &&
            b.event_id &&
            e.text?.includes('<@' + user + '>')
          ) {
            for (const a of listeners(f))
              if (a.scope === e.channel) {
                const title = e.text.replace('<@' + user + '>', '').trim()
                if (title)
                  receive(
                    f,
                    a,
                    { id: b.event_id, title },
                    { channel: e.channel, thread: e.thread_ts || e.ts },
                  )
              }
          }
          ws.send(JSON.stringify({ envelope_id: msg.envelope_id }))
        } catch {
          state('Slack event failed. Check Inbox capacity and retry the mention.')
        }
      }
    } catch {
      retry()
    }
  }
  // Post only fixed status text and a verified PR URL. Never send a task, model output or credentials.
  async function send(f, a, r) {
    const target = r.originTicket
    const valid = () =>
      current(f, a) &&
      a.updates &&
      settings(f, a.kind)?.id === target.account &&
      target.scope === a.scope &&
      target.kind === a.kind
    if (!valid() || writing.has(r) || r.intake) return
    writing.add(r)
    try {
      if (
        r.pr &&
        !r.integrationMerged &&
        !r.pull?.mergedAt &&
        Date.now() > (r.nextIntegrationCheck || 0)
      ) {
        r.nextIntegrationCheck = Date.now() + 60000
        const pull = await read(f, r)
        if (!valid()) return
        if (pull.matches && pull.state === 'MERGED') {
          r.integrationMerged = true
          save(f, r)
        }
      }
      const phase =
        r.integrationMerged || (r.pull?.matches && r.pull.state === 'MERGED')
          ? 'Merged'
          : r.pr
            ? 'Pull request opened'
            : r.status === 'Waiting'
              ? r.questions?.length
                ? 'Needs answers'
                : verificationHold(r) || 'Needs approval'
              : r.status === 'Running'
                ? 'Started'
                : r.status
      if (phase === 'Queued') return
      const key = phase + '-' + (phase.startsWith('Needs') ? r.step : '')
      if (r.reportedPhase === key || (phase === 'Started' && r.integrationStarted)) return
      const field = {
        Started: 'startState',
        'Pull request opened': 'reviewState',
        Merged: 'mergeState',
      }[phase]
      const state = field && target[field] === a[field] ? a[field] : undefined
      const threaded = r.issueThread && a.conversation && a.kind === 'Linear'
      if (threaded && !state && phase !== 'Merged') return
      const api = await client(f, a.kind, true)
      if (threaded) await api.checkTeam(target)
      if (!valid() || (phase === 'Started' && r.status !== 'Running')) return
      // Reserve the attempt before sending. A crash or ambiguous response must not duplicate a public comment.
      if (phase === 'Started') r.integrationStarted = true
      r.reportedPhase = key
      save(f, r)
      const url = r.pr && r.pr.startsWith('https://github.com/' + f.github + '/pull/') ? r.pr : ''
      const text =
        r.issueThread && a.conversation
          ? '**Tiny Dept. · Run ' + r.number + '** · ' + phase + (url ? ' · ' + url : '')
          : 'Factory run #' + r.number + ' · ' + phase + (url ? ' · ' + url : '')
      if (state) await api.update(target, text, state)
      if (valid() && !threaded) await api.update(target, text)
      if (
        phase === 'Merged' &&
        valid() &&
        target.notifyChannel &&
        target.notifyChannel === a.notifyChannel &&
        settings(f, 'Slack')?.id === target.slackAccount
      ) {
        const slack = await client(f, 'Slack', true)
        if (valid()) await slack.update({ channel: target.notifyChannel }, text)
      }
      if (!valid()) return
      record(f, a, 'Sent · ' + phase, r)
      save(f, r)
    } catch {
      if (valid()) {
        r.updateRetry = Date.now() + 120000
        record(f, a, 'Could not sync status. Check permissions and the source ticket.', r, true)
        save(f, r)
      }
    } finally {
      writing.delete(r)
    }
  }
  const threads = conversations({ current, save, record, runAction, patchHash, client })
  function tick(f) {
    if (listeners(f).length) {
      if (!sockets.has(f)) void listen(f)
    } else if (sockets.has(f)) closeSocket(f)
    for (const a of f.automations) {
      if (a.connected && a.enabled && a.kind !== 'Slack' && a.next <= Date.now()) void poll(f, a)
      if (
        a.enabled &&
        a.updates &&
        a.conversation &&
        (polling(a) || (a.connected && a.kind === 'Linear'))
      )
        threads.tick(f, a)
      if (a.enabled && a.updates)
        for (const r of f.runs)
          if (
            r.automationId === a.id &&
            r.originTicket &&
            (!r.issueThread ||
              !a.conversation ||
              r.pr ||
              (a.kind === 'Linear' &&
                r.status === 'Running' &&
                a.startState &&
                !r.integrationStarted)) &&
            !(r.updateRetry > Date.now())
          )
            void send(f, a, r)
    }
  }
  return {
    tick,
    pause: closeSocket,
    busy: (f) =>
      threads.busy(f) || f.automations.some((a) => active.has(a)) || f.runs.some((r) => writing.has(r)),
    connect,
    options,
    inspect,
    prepare,
    poll,
    credentials,
    send,
    stop() {
      stopped = true
      for (const f of sockets.keys()) closeSocket(f)
    },
  }
}
