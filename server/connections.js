import { stdioWorker, dispose } from './isolation.js'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { join } from 'node:path'
import { mkdir } from 'node:fs/promises'

export function serverFor(db, workspace, id) {
  const row = db.resources.get(id)
  if (row?.type !== 'server' || row.workspace !== workspace || !row.approved)
    throw Error('MCP server unavailable in this workspace.')
  return { ...row, isolated: workspace !== 'default' || !!db.resources.get(workspace)?.isolated }
}

// The operator approves an immutable endpoint. Pipelines only reference its ID.
// No connection strings, request headers or tool output go to the event log.
export async function connectMcp(home, row, call, signal, full = false) {
  const { endpoint, secretRef } = row
  const secret = secretRef && process.env[secretRef]
  if (secretRef && !secret) throw Error('Missing MCP credential on this runner.')
  const client = new Client({ name: 'tinydept', version: '1.0.0' })
  const deadline = AbortSignal.timeout(20000)
  const aborted = signal ? AbortSignal.any([signal, deadline]) : deadline
  const opts = { signal: aborted, timeout: 20000 }
  let transport, worker
  try {
    if (endpoint.type === 'stdio' && row.isolated) {
      worker = stdioWorker(endpoint, secret)
      transport = new StdioClientTransport({ ...worker, stderr: 'ignore', maxBufferSize: 1024 * 1024 })
    } else if (endpoint.type === 'stdio') {
      const cwd = join(home, 'workspaces', row.workspace, 'servers', row.id)
      await mkdir(cwd, { recursive: true, mode: 0o700 })
      transport = new StdioClientTransport({
        command: endpoint.command,
        args: endpoint.args,
        cwd,
        stderr: 'ignore',
        env: { HOME: cwd, TMPDIR: cwd, ...(secret ? { MCP_TOKEN: secret } : {}) },
        maxBufferSize: 1024 * 1024,
      })
    } else {
      const url = new URL(endpoint.url)
      transport = new StreamableHTTPClientTransport(url, {
        requestInit: { redirect: 'error', headers: secret ? { Authorization: 'Bearer ' + secret } : {} },
        fetch: (input, init) => {
          const target = new URL(input.url || input)
          if (target.origin !== url.origin) throw Error('Unexpected MCP origin')
          return fetch(input, {
            ...init,
            redirect: 'error',
            signal: init?.signal ? AbortSignal.any([aborted, init.signal]) : aborted,
          })
        },
        reconnectionOptions: {
          maxRetries: 0,
          initialReconnectionDelay: 100,
          maxReconnectionDelay: 200,
          reconnectionDelayGrowFactor: 1,
        },
      })
    }
    await client.connect(transport, opts)
    if (!call) {
      const tools = []
      let cursor
      do {
        const result = await client.listTools({ cursor }, opts)
        for (const t of result.tools)
          tools.push({
            name: t.name,
            description: t.description?.slice(0, 300),
            ...(full
              ? { inputSchema: t.inputSchema }
              : { schema: JSON.stringify(t.inputSchema).slice(0, 3000) }),
          })
        cursor = result.nextCursor
      } while (cursor && tools.length < 150)
      return tools.slice(0, 150)
    }
    const result = await client.callTool(
      { name: call.tool, arguments: JSON.parse(call.args) },
      undefined,
      opts,
    )
    if (result.isError) throw Error('Tool call failed')
    const text =
      result.content
        ?.filter((c) => c.type === 'text')
        .map((c) => c.text)
        .join('\n') || JSON.stringify(result.structuredContent)
    if (!text) throw Error('No text result')
    return (secret ? text.replaceAll(secret, '[redacted]') : text).slice(0, 12000)
  } catch {
    throw Error(
      aborted.aborted
        ? 'MCP connection cancelled or timed out.'
        : 'MCP request failed. Check the approved server, credentials, tool name and arguments.',
    )
  } finally {
    if (transport instanceof StreamableHTTPClientTransport && transport.sessionId && !aborted.aborted)
      await transport.terminateSession().catch(() => {})
    await client.close().catch(() => {})
    if (worker) await dispose(worker.name)
  }
}
