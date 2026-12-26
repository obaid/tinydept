# Reporting a security issue

If you suspect unauthorized access, exposure of credentials, an approval bypass or code execution outside the expected workspace, keep the details private. Avoid testing against another person's project or accounts.

## Contact the maintainers

1. Open the [Tiny Dept. security tab](https://github.com/obaid/tinydept/security) and choose **Report a vulnerability** if available. Follow [GitHub’s private reporting steps](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/report-privately).
2. You can always contact the maintainer directly at [obaidahmed@gmail.com](mailto:obaidahmed@gmail.com?subject=Tiny%20Dept.%20private%20security%20report). Use the subject “Tiny Dept. private security report”. Keep details out of public issues.
3. In the private report, include the Tiny Dept. version, operating system, execution mode, expected permissions, observed impact and a minimal reproduction with synthetic data. Indicate whether the problem also occurs on the latest release if you can check safely.

Never include live credentials, repository contents, original logs, private screenshots or a copy of `.tinydept/.local/` or `.factory/.local/`. Do not publish a proof of concept, issue or pull request containing vulnerability details while the report is being assessed.

## Operate a local project safely

- Run Tiny Dept. on a machine and repository you trust. The default loopback dashboard gives local access to administrator actions. Keep it off shared networks and public tunnels. For a VPS, follow the [self-hosting guide](docs/self-hosting.md). Protect the server account, Docker engine, setup codes, team keys and the entire service directory under `~/.local/share/tinydept/servers/`.
- A worktree separates changes. Local agents still have access under your operating system account. Review project instructions, blueprints, tools, skills and incoming tasks before approving them. A connected MCP tool can act on other systems using its own permissions.
- Use dedicated, limited credentials. Keep secrets out of prompts, attachments and committed configuration. Selected providers can receive project content. Protect [backups and local history](docs/maintenance.md) as private data.
- Use [isolated workers](docs/reference/README.md#isolated-workers) when appropriate. Keep external actions gated and review the actual diff before delivery. Treat all projects on one runner as part of the same trust domain.

If a token may have leaked, revoke it at its provider, disable affected triggers, stop affected runs and review recent activity. Preserve relevant evidence privately. Removing a secret from a file alone cannot invalidate it.
