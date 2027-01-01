# Send feedback or report a problem

[Open a GitHub issue](https://github.com/obaid/tinydept/issues/new/choose) to report a bug, suggest a feature or flag a confusing step in the docs. Issues are public. If the problem could expose data or bypass a permission or approval, [report it privately](#report-a-security-issue-privately).

## Create a ticket

1. [Search existing issues](https://github.com/obaid/tinydept/issues). If someone already reported the same problem, add your reproduction steps to that ticket.
2. Sign in to GitHub, select **New issue** and choose **Report a bug** or **Suggest an improvement**.
3. Give the issue a specific title. For example, “The Inbox loses my filter when I return from a run” tells us where to start.
4. For a bug, describe the smallest steps we can repeat in a disposable project, what you expected and what happened. For an idea, tell us what you were trying to do. For a docs change, include the chapter link.
5. Remove private details and submit the issue. Follow the conversation on GitHub.

For bugs, include the dashboard version from the sidebar and the launcher version from `npx tinydept --version`. They can differ if an older server is running. Include your operating system, Node version, coding CLI and how you run Tiny Dept. [Troubleshooting](troubleshooting.md) covers common setup problems.

## Already have a fix?

[Contribute a change](license.md#contribute-a-change) or [read the contribution guide](https://github.com/obaid/tinydept/blob/main/CONTRIBUTING.md). A clearer sentence, a small test or a reproducible example can help the next person.

## Report a security issue privately

[Report a vulnerability privately on GitHub](https://github.com/obaid/tinydept/security/advisories/new). Include the affected version, expected permissions, observed impact and a minimal example using synthetic data. Keep vulnerability details out of public issues and social posts.

Leave out passwords, tokens, setup links, private repository names, raw logs, browser recordings, screenshots with personal details and the contents of `.tinydept/` or `.factory/`. If a credential was exposed, revoke it at the provider.
