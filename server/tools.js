import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'

// An explicit local MCP connection keeps both CLI clients in restricted mode.
// No config files, executables or tool arguments come from the project.
export async function projectTool(name, git, base, live = false) {
  const server = new McpServer({ name: 'tinydept-git', version: '1.0.0' })
  const client = new Client({ name: 'tinydept', version: '1.0.0' })
  const [a, b] = InMemoryTransport.createLinkedPair()
  const scope = live ? [] : ['--cached']
  const tools = {
    checkout: async () => 'Base commit ' + (await git('rev-parse', 'HEAD')),
    changes: async () =>
      (await git('diff', ...scope, '--no-ext-diff', '--no-textconv', '--numstat', base)).slice(
        0,
        2400,
      ) || (live ? 'No tracked changes' : 'No staged changes'),
    whitespace: async () => {
      try {
        await git('diff', ...scope, '--no-ext-diff', '--no-textconv', '--check', base)
        return 'Whitespace check passed'
      } catch (err) {
        if (!(err.code & 2) || !err.stdout) throw err
        return 'Whitespace errors found. Check the diff.'
      }
    },
  }
  for (const [key, read] of Object.entries(tools)) {
    server.registerTool(key, { annotations: { readOnlyHint: true } }, async () => ({
      content: [{ type: 'text', text: await read() }],
    }))
  }
  try {
    await server.connect(a)
    await client.connect(b)
    const res = await client.callTool({ name, arguments: {} })
    if (res.isError || res.content?.[0]?.type !== 'text')
      throw Error('Git MCP tool failed. Check the checkout and retry.')
    return res.content[0].text
  } finally {
    await Promise.allSettled([client.close(), server.close()])
  }
}
