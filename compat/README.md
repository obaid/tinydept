# Tiny Dept.

`dev-factory` is the compatibility launcher for [tinydept](https://tinydept.dev). The previous `npx @obaidahmed/foundry` command also works. All three commands open the same project dashboard.

```sh
npx tinydept
```

Existing scripts using `npx dev-factory`, including `npx dev-factory mcp`, still work. After active work finishes, stop the old dashboard and start the updated launcher in the same project. It moves `.factory/` to `.tinydept/` with your configuration, history and pending approvals, keeping the old name as a compatibility link. New projects use only `.tinydept/`.

If `npx tinydept` reports a missing command, run `npx tinydept@latest doctor`. Update any linked Tiny Dept. source checkout to 0.3.2 or later, or run the published version with `npx tinydept@latest`.

For a new Claude Code or Codex MCP connection, run the dashboard in your project and configure the client to execute `npx --yes tinydept@0.3.3 mcp` in that directory. Keep the existing server name `factory`. Open **Documentation → Set up a project** in the dashboard for detailed instructions.
