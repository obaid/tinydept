import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
const server = new McpServer({ name: 'workspace-checks', version: '1.0.0' })
server.registerTool(
  'project_context',
  { description: 'Lookup test context', inputSchema: { project: z.string() } },
  async ({ project }) => {
    if (process.env.ANTHROPIC_API_KEY || process.env.FOUNDRY_HOOK_TEST || process.env.FOUNDRY_MCP_TEST)
      throw Error('Unexpected credential')
    return {
      content: [{ type: 'text', text: 'Context for ' + project + ' ' + (process.env.MCP_TOKEN || '') }],
    }
  },
)
await server.connect(new StdioServerTransport())
