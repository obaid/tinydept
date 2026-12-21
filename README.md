<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://tinydept.dev/images/tinydept-dark.webp">
    <img src="https://tinydept.dev/images/tinydept.webp" width="100%" alt="Tiny Dept. • Local software factory">
  </picture>
</p>

<p align="center">
  <strong>Your own engineering department, running on your laptop.</strong>
</p>

<p align="center">
  <img src="https://tinydept.dev/images/claudecode.svg" width="22" height="22" alt="" align="absmiddle"> &nbsp;Claude Code
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <img src="https://tinydept.dev/images/codex.svg" width="22" height="22" alt="" align="absmiddle"> &nbsp;Codex
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#set-up-with-your-agent">Set up with your agent</a> &nbsp;·&nbsp; <a href="#quick-start">Quick start</a> &nbsp;·&nbsp; <a href="docs/README.md">User guide</a> &nbsp;·&nbsp; <a href="docs/reference/README.md">Operator reference</a>
</p>

```sh
npx tinydept
```

[**Tiny Dept.**](https://tinydept.dev) opens a dashboard for the Git project you’re in. Define how your team turns a ticket into a patch, then reuse that process on every run. Each run gets its own Git worktree, conversation, and record of what the agents checked.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://tinydept.dev/images/overview-dark.webp">
  <img src="https://tinydept.dev/images/overview.webp" width="100%" alt="Team office on the Tiny Dept. dashboard. Lens and Echo are working on two runs. Lens’s desk shows a keyboard focus task and its latest Git check.">
</picture>

*In this test project, Lens and Echo review two runs in parallel. Select a desk to see what the agent is doing on each run.*

## Set up with your agent

Open your project in Claude Code, Codex or another coding agent. Copy one prompt into chat. Keep sign-in and access keys in your own browser or private terminal.

<details>
<summary><strong>On my computer</strong> · Copy the local setup prompt</summary>

```text
Set up Tiny Dept. locally for this Git project.
Use https://tinydept.dev/docs/setup.md for guidance.

Check the trusted repo, branch, commit and local edits.
Check macOS or Linux, Node 24+, npm, Git and tar.
Find Claude Code or Codex. Run npx tinydept doctor.
Confirm the target path, especially in a worktree.
Ask before installing tools, initializing Git, migrating
.factory or changing any existing settings.

Run npx tinydept --no-open in a persistent terminal.
Reuse a running dashboard. Give me its loopback URL.
For new setup, guide me through Local, CLI sign-in,
Factory loop, both approvals and Patch only.
Flag missing Docker test requirements.
I'll sign in privately. Never ask for secrets.

After I finish, run npx tinydept status and
npx tinydept doctor in the same project.
Report the URL, branch, provider readiness, blockers
and how to reopen it. Don't commit, start tasks,
enable triggers or publish.
```

</details>

<details>
<summary><strong>On my Linux VPS</strong> · Copy the server setup prompt</summary>

```text
Install Tiny Dept. on my existing Linux VPS for this project.
Read https://tinydept.dev/docs/self-hosting.md first.
Ask for the SSH alias, repo and path if missing. Use my
authorized non-root SSH connection. Check the remote Git
checkout and commit, Node 24+, npm, tar, Docker and systemd
user services. Ask before privileged changes or spending.
Keep ports private. Never request credentials or copy sessions.

Run npx tinydept deploy list. Preserve any existing service,
owner and project data. For a new service, in the VPS repo run
npx tinydept deploy --check and resolve blockers. Then run
npx tinydept deploy --pair yourself. Use Tiny Dept. 0.7.2
or later. Never fall back to an install that prints secrets.

Set up a private SSH tunnel with matching loopback ports
or use my configured protected HTTPS origin. Send me the
/pair link. Wait for the pairing code I give you directly
from that page. Never take a code from a log, file or ticket.
Validate ten hex characters, ignoring the middle dash.
Run npx tinydept deploy approve CODE on the VPS with that code.
Leave the browser to me for passphrase and provider sign-in.
Never watch, record or read those forms.

After I finish, run npx tinydept deploy status,
npx tinydept doctor and npx tinydept status on the VPS.
Report readiness, blockers and how to reconnect.
Don't start tasks, enable triggers or publish.
```

</details>

[Setup prompts and success checks](https://tinydept.dev/docs/agent-setup) · [Agent index](https://tinydept.dev/llms.txt) · [Full guide in plain text](https://tinydept.dev/llms-full.txt)

## Quick start

**Running on a VPS?** Have your agent run `npx tinydept deploy --pair` in a trusted checkout on the server. Approve your browser over SSH and choose your passphrase privately. The [self-hosting guide](docs/self-hosting.md) covers secure sign-in, Docker workers, automatic startup and team access.

**Want to try it first?** [Run Tiny Dept. in a practice repository](docs/quickstart.md). You’ll take one failing check through two approvals and apply the resulting patch. No GitHub remote or Docker setup is needed. Your coding CLI will use your plan.

On **macOS or Linux**, use Node.js 24 or newer, npm, Git, and tar. Install **Claude Code** or **Codex**. You can use either one for the whole pipeline or choose a different provider for each stage.

1. Open a terminal in a repository you trust. Commit the changes you want agents to see.
2. Run `npx tinydept`. Check the project and branch in the browser. Keep the terminal open while the factory runs.
3. Choose **Local**, check **CLI sign-ins**, and select **Factory loop**.
4. In **Capabilities**, a detected npm test script can enable [required Docker tests](docs/verification.md#require-tests-on-every-patch). Prepare the test image or turn this off and run the checks yourself.
5. In **Permissions**, keep the approval steps. Turn off **Allow owner-approved draft pull requests** for a local patch. Select **Start factory**, then **New run**. Describe a small change and how to check it. Attach a screenshot or brief if useful.

In the dashboard, use **Appearance** in the top bar to choose **Light**, **Dark**, or **System**. The examples here show the same project in both themes.

Tiny Dept. uses your CLI sign-in. The dashboard and run history stay on your machine. Your chosen model provider receives the task and relevant project context, and its usage limits apply. Local agents share your host permissions. Keep the default dashboard on a trusted machine and off public networks. [Docker workers](docs/reference/README.md#isolated-workers) and [browser previews](docs/verification.md) require Docker.

<p align="center">
  <img src="https://tinydept.dev/images/setup.webp" width="590" alt="Tiny Dept. setup showing eight pipeline templates and the Factory loop, with approval after Spec and after the parallel checks.">
</p>

Open **Documentation** in the dashboard to search the guide for your installed version.

[Walk through setup](docs/setup.md) · [Build your own pipeline](docs/setup.md#design-a-custom-pipeline) · [Troubleshoot sign-in](docs/troubleshooting.md)

## Follow one bug through the factory

Imagine a feedback board that forgets which request you were reading. Give the factory the same steps you’d give a teammate.

> Open the second feedback request and refresh the page. The board jumps back to the first request. Keep the selected request open after refresh. If someone deleted it, return to the list. Check both cases on desktop and mobile.

**Scout asks what “remember” means.** Should a teammate opening the same link see your selection? In the Inbox, choose a scope or use **Ask Scout** to explore the trade-offs. The run stays paused until you send your answer.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://tinydept.dev/images/question-dark.webp">
    <img src="https://tinydept.dev/images/question.webp" width="660" alt="Scout offers this device only, a shareable link, or cross-device sync. The local-only answer is selected but has not been sent.">
  </picture>
</p>

| Stage | What you’ll review |
| --- | --- |
| **Spec** · Quill | A plan for restoring the selection on this device, including the deleted-request case. Approve the scope or ask for changes. |
| **Implement** · Patch | The code and regression tests in the run’s worktree. Follow commands and tool calls in **Activity**. |
| **Verify** · Lens and **Accessibility** · Echo | Two parallel reviews covering refresh behavior and keyboard focus. [Configure a browser check](docs/verification.md) to collect screenshots or video before approval. |
| **Ship** · Comet | A change summary, rollout steps, and a rollback plan. [Apply the local patch](docs/shipping.md#apply-a-local-patch) or explicitly authorize a [draft GitHub PR](docs/shipping.md). |

**See who’s working.** Open **Overview → Team office** and select a teammate. If Lens is reviewing two runs, select a run number to see its commands and checks. **Open run** takes you straight to the reports and decisions. [Follow live activity](docs/review.md#watch-the-team-work).

**Make checks mandatory.** In **Settings → Run settings**, [require verified changes](docs/verification.md#require-tests-on-every-patch). Tiny Dept. plans the checks, runs the team’s tests in offline Docker, and returns blocking findings to the editor within your revision limit. Review the evidence on the exact patch before authorizing a PR. [Learn how recovery works](docs/review.md#recover-interrupted-work).

After release, try the same refresh on the deployed board. If the right request opens but keyboard focus disappears, record the result and [ask for a follow-up](docs/review.md#ask-an-agent-to-find-the-next-task).

## Make the process yours

- **Change who does what.** In **Blueprint**, add or reorder stages, run independent reviews together, and choose where to pause. Give each agent a name, model, permissions, [skills and MCP tools](docs/design.md#choose-instructions-skills-or-tools). See the [starter YAML](server/factory-loop.yaml).
- **Keep independent tickets moving.** Two runs can work at once by default. If voting needs sign-in code, set **When the PR merges** on the voting run. Tiny Dept. [verifies the merge](docs/dependencies.md) before starting it from the updated branch.
- **[Run a project from GitHub](docs/integrations.md#run-a-project-from-github).** Ask Scout a follow-up, answer questions, request changes and authorize a draft PR from the original issue.
- **Work from the ticket.** [Use Linear](docs/integrations.md#run-a-project-from-linear) or [GitHub issues](docs/integrations.md#run-a-project-from-github) to answer questions, request changes and authorize a draft PR without reopening the dashboard.
- **Bring work into the Inbox.** [Watch GitHub issues labeled `factory`](docs/automations.md#choose-github-labels), accept signed webhooks, or run a schedule. Tiny Dept. also supports [GitHub, Linear, Jira Cloud, and Slack connections](docs/integrations.md) in Settings.
- **Work from your editor.** Connect [Claude Code or Codex to the project’s MCP server](docs/setup.md#connect-claude-code-or-codex-to-this-factory) to inspect runs, read logs, and propose the next task for approval.

## Upgrading from Foundry or dev-factory

**Only `tinydept` receives new releases.** The deprecated `@obaidahmed/foundry` and `dev-factory` packages remain available at 0.3.3 for existing installations.

Let active work finish, stop the dashboard with Ctrl+C and run `npx tinydept@latest` in the same checkout. Tiny Dept. [moves `.factory/` to `.tinydept/`](docs/setup.md#upgrade-an-existing-project), preserves your runs and settings, and leaves a compatibility link for older tools. Replace the old launcher in scripts and [update your MCP command](docs/setup.md#connect-claude-code-or-codex-to-this-factory). Keep the existing MCP server name.

If an old `dev-factory` link causes `tinydept: command not found`, run `npx tinydept@latest` and follow the [launcher troubleshooting steps](docs/troubleshooting.md#npx-cannot-find-tinydept). The same command enables registry updates after you stop the early 0.3.0 direct download.

## Use the terminal

Run `npx tinydept --help` to list commands or read the [terminal guide](docs/cli.md) for flags, examples and expected results.

For a shorter command, install globally with `npm install -g tinydept` and run `tinydept` in your project. Use `npx tinydept` without a global install.

With the dashboard running, open another terminal in the project. Replace `1` with your run number.

```sh
npx tinydept doctor
npx tinydept status
npx tinydept logs 1 --follow
npx tinydept worktrees
```

Run `npx tinydept` again to reopen the project, even from a linked worktree. You can share a reviewed `.tinydept/factory.yaml` with your team. **Keep `.tinydept/.local/` private.** It holds local history, jobs, and connection state. [See what to commit](docs/setup.md#what-to-commit).

## Run from source

[Contribute a fix](CONTRIBUTING.md) · [Report a security issue privately](SECURITY.md) · [Manage project data and backups](docs/maintenance.md)

To run a development checkout, start in the Tiny Dept. source directory. Replace the project path with a repository you trust.

```sh
npm ci
npm run build
factory="$PWD/bin/tinydept.js"
cd /path/to/your/project
node "$factory"
```

For a standalone team server, use `npm start` from the built Tiny Dept. checkout. See the [operator reference](docs/reference/README.md) for workspace access, isolation, backups, and [test commands](docs/reference/README.md#verification).

[Your first run](docs/first-run.md) · [Review a patch](docs/review.md#review-the-patch) · [Track usage](docs/review.md#read-a-runs-usage) · [Release and follow up](docs/shipping.md)
