import { createInterface } from 'node:readline'
import { existsSync } from 'node:fs'
if (
  process.getuid() !== 1000 ||
  process.env.HOME !== '/home/node' ||
  existsSync('/var/run/docker.sock') ||
  existsSync('/work/.git') ||
  process.env.FOUNDRY_MCP_TEST
)
  process.exit(11)
for await (const line of createInterface({ input: process.stdin })) {
  const q = JSON.parse(line)
  if (q.id == null) continue
  const result =
    q.method === 'initialize'
      ? {
          protocolVersion: q.params.protocolVersion,
          capabilities: { tools: {} },
          serverInfo: { name: 'test', version: '1' },
        }
      : q.method === 'tools/list'
        ? {
            tools: [
              {
                name: 'project_context',
                inputSchema: { type: 'object', properties: { project: { type: 'string' } } },
              },
            ],
          }
        : {
            content: [
              {
                type: 'text',
                text: 'Context for ' + q.params.arguments.project + ' ' + process.env.MCP_TOKEN,
              },
            ],
          }
  console.log(JSON.stringify({ jsonrpc: '2.0', id: q.id, result }))
}
