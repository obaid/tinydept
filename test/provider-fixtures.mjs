// Preload only in the disposable browser test. No real provider requests.
import { existsSync } from 'node:fs'
const matches = () => existsSync('after')
const original = globalThis.fetch
globalThis.fetch = async (url, init) => {
  const key = String(url)
  if (key.startsWith('http://127.0.0.1:')) return original(url, init)
  if (key.includes('linear.app/')) {
    const { query: q, variables } = JSON.parse(init.body)
    if (q.includes('comments(')) {
      return Response.json({
        data: {
          issue: {
            id: 'LIN',
            title: 'Fix test',
            team: { id: 'triage' },
            state: { id: 'ready' },
            labelIds: ['2234a7d1-190e-4c4b-9fcd-be2568191a11'],
          },
          comments: { nodes: [], pageInfo: {} },
        },
      })
    }
    if (q.includes('commentCreate(')) {
      const { id, issueId, body } = variables.input
      if (issueId !== 'LIN' || !body.includes('Review intake')) throw Error('Unexpected Linear post')
      return Response.json({
        data: {
          commentCreate: {
            success: true,
            comment: { id, issueId, createdAt: new Date().toISOString() },
          },
        },
      })
    }
    const data = q.includes('viewer')
      ? { viewer: { id: 'me', name: 'Owner', organization: { id: 'org', name: 'Example' } } }
      : q.includes('issueLabels(')
        ? {
            issueLabels: {
              nodes: [{ id: '2234a7d1-190e-4c4b-9fcd-be2568191a11', name: 'Build' }],
              pageInfo: {},
            },
          }
        : q.includes('members(')
          ? {
              team: {
                members: {
                  nodes: [
                    { id: 'me', name: 'Owner', active: true },
                    { id: '7ae05741-2f78-4104-a7c5-a00734452237', name: 'Sam', active: true },
                  ],
                  pageInfo: {},
                },
              },
            }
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
