# Foundry

`dev-factory` is the compatibility launcher for [@obaidahmed/foundry](https://www.npmjs.com/package/@obaidahmed/foundry). Both commands open the same project dashboard.

```sh
npx @obaidahmed/foundry
```

Existing scripts using `npx dev-factory`, including `npx dev-factory mcp`, still work. Keep your project’s `.factory/` directory. The new launcher reuses your configuration, run history and local connections.

For a new Claude Code or Codex MCP connection, run the dashboard in your project and configure the client to execute `npx --yes @obaidahmed/foundry@0.2.2 mcp` in that directory. Keep the existing server name `factory`. Open **Documentation → Set up a project** in the dashboard for detailed instructions.
