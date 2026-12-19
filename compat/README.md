# Tiny Dept.

`dev-factory` is the compatibility launcher for [tinydept](https://tinydept.dev). The previous `npx @obaidahmed/foundry` command also works. All three commands open the same project dashboard.

```sh
npx https://tinydept.dev/v0.3.0.tgz
```

Existing scripts using `npx dev-factory`, including `npx dev-factory mcp`, still work. Keep your project’s `.factory/` directory. The new launcher reuses your configuration, run history and local connections.

For a new Claude Code or Codex MCP connection, run the dashboard in your project and configure the client to execute `npx --yes https://tinydept.dev/v0.3.0.tgz mcp` in that directory. Keep the existing server name `factory`. Open **Documentation → Set up a project** in the dashboard for detailed instructions.
