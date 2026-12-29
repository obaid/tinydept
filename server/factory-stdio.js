import pkg from '../package.json' with { type: 'json' }
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'

export async function serveProject(request, instance, factory) {
  const name = pkg.private ? 'tinydept' : pkg.name
  const server = new Server({ name, version: pkg.version }, { capabilities: { tools: {} } })
  const send = (body) => request('project/mcp', { instance, factory, ...body })
  server.setRequestHandler(ListToolsRequestSchema, () => send({ list: true }))
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    try {
      const result = await send({ name: params.name, args: params.arguments })
      return { content: [{ type: 'text', text: JSON.stringify(result) }] }
    } catch (e) {
      return { isError: true, content: [{ type: 'text', text: e.message }] }
    }
  })
  await server.connect(new StdioServerTransport())
}
