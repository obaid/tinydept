// Preload only in the disposable browser test. No real provider requests.
import { existsSync } from 'node:fs'
const matches = () => existsSync('after')
const original = globalThis.fetch
globalThis.fetch = async (url, init) => {
  const key = String(url)
  if (key.startsWith('http://127.0.0.1:')) return original(url, init)
  if (key.includes('linear.app/')) {
    const q = JSON.parse(init.body).query
    const data = q.includes('viewer')
      ? { viewer: { id: 'me', name: 'Owner', organization: { id: 'org', name: 'Example' } } }
      : q.includes('workflowStates')
        ? { workflowStates: { nodes: [{ id: 'ready', name: 'Ready' }], pageInfo: {} } }
        : q.includes('teams(')
          ? { teams: { nodes: [{ id: 'triage', name: 'Frontend' }], pageInfo: {} } }
          : {
              issues: {
                nodes: matches() ? [{ id: 'LIN', identifier: 'LIN-1', title: 'Fix test' }] : [],
                pageInfo: {},
              },
            }
    return Response.json({ data })
  }
  if (key.startsWith('https://slack.com/api/'))
    return Response.json({
      ok: true,
      user_id: 'BOT',
      team_id: 'T',
      user: 'bot',
      team: 'Sample',
      url: 'wss://test.slack.com/mock',
      channels: [{ id: 'C123', name: 'test-room', is_member: true }],
    })
  throw Error('External request denied in fixture')
}
globalThis.WebSocket = class {
  constructor() {
    this.open = setTimeout(() => this.onopen(), 10)
    this.timer = setInterval(() => {
      if (!matches()) return
      clearInterval(this.timer)
      this.onmessage({
        data: JSON.stringify({
          envelope_id: 'one',
          payload: {
            team_id: 'T',
            event_id: 'event',
            event: {
              channel: 'C123',
              user: 'person',
              type: 'app_mention',
              text: '<@BOT> please test',
              ts: '1',
            },
          },
        }),
      })
    }, 200)
  }
  send() {}
  close() {
    clearInterval(this.timer)
    clearTimeout(this.open)
  }
}
