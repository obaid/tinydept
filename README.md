<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/npm/@obaidahmed/foundry@0.2.2/docs/images/foundry-dark.webp">
    <img src="https://cdn.jsdelivr.net/npm/@obaidahmed/foundry@0.2.2/docs/images/foundry.webp" width="100%" alt="Foundry • Local software factory">
  </picture>
</p>

<p align="center">
  <strong>Give a task to a team of coding agents. Review the work before it ships.</strong>
</p>

<p align="center">
  <img src="https://cdn.jsdelivr.net/npm/@obaidahmed/foundry@0.2.2/docs/images/claudecode.svg" width="22" height="22" alt="" align="absmiddle"> &nbsp;Claude Code
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <img src="https://cdn.jsdelivr.net/npm/@obaidahmed/foundry@0.2.2/docs/images/codex.svg" width="22" height="22" alt="" align="absmiddle"> &nbsp;Codex
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#quick-start">Quick start</a> &nbsp;·&nbsp; <a href="docs/README.md">User guide</a> &nbsp;·&nbsp; <a href="docs/reference/README.md">Operator reference</a>
</p>

```sh
npx @obaidahmed/foundry
```

**Foundry** opens a dashboard for the Git project you’re in. Define how your team turns a ticket into a patch, then reuse that process on every run. Each run gets its own Git worktree, conversation, and record of what the agents checked.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/npm/@obaidahmed/foundry@0.2.2/docs/images/overview-dark.webp">
  <img src="https://cdn.jsdelivr.net/npm/@obaidahmed/foundry@0.2.2/docs/images/overview.webp" width="100%" alt="Foundry dashboard for the sample Relay project. Scout needs an answer, Lens and Echo are checking keyboard shortcuts in parallel, and Quill has a spec ready for review.">
</picture>

*In this example, one task is waiting for an answer while two agents check another. You can review either run without switching branches.*

## Quick start

**Want to try it first?** [Run Foundry in a practice repository](docs/quickstart.md). You’ll take one failing check through two approvals and apply the resulting patch. No GitHub remote or Docker setup is needed. Your coding CLI will use your plan.

On **macOS or Linux**, use Node.js 24 or newer, npm, Git, and tar. Install **Claude Code** or **Codex**. You can use either one for the whole pipeline or choose a different provider for each stage.

1. Open a terminal in a repository you trust. Commit the changes you want agents to see.
2. Run `npx @obaidahmed/foundry`. Check the project and branch in the browser. Keep the terminal open while the factory runs.
3. Choose **Local**, check **CLI sign-ins**, and select **Factory loop**.
4. In **Capabilities**, a detected npm test script can enable [required Docker tests](docs/verification.md#require-tests-on-every-patch). Prepare the test image or turn this off and run the checks yourself.
5. In **Permissions**, keep the approval steps. Turn off **Allow owner-approved draft pull requests** for a local patch. Select **Start factory**, then **New run**. Describe a small change and how to check it. Attach a screenshot or brief if useful.

In the dashboard, use **Appearance** in the top bar to choose **Light**, **Dark**, or **System**. The examples here show the same project in both themes.

Foundry uses your CLI sign-in. The dashboard and run history stay on your machine. Your chosen model provider receives the task and relevant project context, and its usage limits apply. Local agents share your host permissions. Keep the default dashboard on a trusted machine and off public networks. [Docker workers](docs/reference/README.md#isolated-workers) and [browser previews](docs/verification.md) require Docker.

<p align="center">
  <img src="https://cdn.jsdelivr.net/npm/@obaidahmed/foundry@0.2.2/docs/images/setup.webp" width="590" alt="Foundry setup showing eight pipeline templates and the Factory loop, with approval after Spec and after the parallel checks.">
</p>

Open **Documentation** in the dashboard to search the guide for your installed version.

[Walk through setup](docs/setup.md) · [Build your own pipeline](docs/setup.md#design-a-custom-pipeline) · [Troubleshoot sign-in](docs/troubleshooting.md)

## Follow one bug through the factory

Imagine a feedback board that forgets which request you were reading. Give the factory the same steps you’d give a teammate.

> Open the second feedback request and refresh the page. The board jumps back to the first request. Keep the selected request open after refresh. If someone deleted it, return to the list. Check both cases on desktop and mobile.

**Scout asks what “remember” means.** Should a teammate opening the same link see your selection? In the Inbox, choose a scope or use **Ask Scout** to explore the trade-offs. The run stays paused until you send your answer.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://cdn.jsdelivr.net/npm/@obaidahmed/foundry@0.2.2/docs/images/question-dark.webp">
    <img src="https://cdn.jsdelivr.net/npm/@obaidahmed/foundry@0.2.2/docs/images/question.webp" width="660" alt="Scout offers this device only, a shareable link, or cross-device sync. The local-only answer is selected but has not been sent.">
  </picture>
</p>

| Stage | What you’ll review |
| --- | --- |
| **Spec** · Quill | A plan for restoring the selection on this device, including the deleted-request case. Approve the scope or ask for changes. |
| **Implement** · Patch | The code and regression tests in the run’s worktree. Follow commands and tool calls in **Activity**. |
| **Verify** · Lens and **Accessibility** · Echo | Two parallel reviews covering refresh behavior and keyboard focus. [Configure a browser check](docs/verification.md) to collect screenshots or video before approval. |
| **Ship** · Comet | A change summary, rollout steps, and a rollback plan. [Apply the local patch](docs/shipping.md#apply-a-local-patch) or explicitly authorize a [draft GitHub PR](docs/shipping.md). |

**Make checks mandatory.** In **Settings → Run settings**, [require verified changes](docs/verification.md#require-tests-on-every-patch). Foundry plans the checks, runs the team’s tests in offline Docker, and returns blocking findings to the editor within your revision limit. Review the evidence on the exact patch before authorizing a PR. [Learn how recovery works](docs/review.md#recover-interrupted-work).

After release, try the same refresh on the deployed board. If the right request opens but keyboard focus disappears, record the result and [ask for a follow-up](docs/review.md#ask-an-agent-to-find-the-next-task).

## Make the process yours

- **Change who does what.** In **Blueprint**, add or reorder stages, run independent reviews together, and choose where to pause. Give each agent a name, model, permissions, [skills and MCP tools](docs/design.md#choose-instructions-skills-or-tools). See the [starter YAML](server/factory-loop.yaml).
- **Keep independent tickets moving.** Two runs can work at once by default. If voting needs sign-in code, set **When the PR merges** on the voting run. Foundry [verifies the merge](docs/dependencies.md) before starting it from the updated branch.
- **Bring work into the Inbox.** [Watch GitHub issues labeled `factory`](docs/automations.md#choose-github-labels), accept signed webhooks, or run a schedule. Foundry also supports [GitHub, Linear, Jira Cloud, and Slack connections](docs/integrations.md) in Settings.
- **Work from your editor.** Connect [Claude Code or Codex to the project’s MCP server](docs/setup.md#connect-claude-code-or-codex-to-this-factory) to inspect runs, read logs, and propose the next task for approval.

## Upgrading from dev-factory

Existing projects need no migration. `npx dev-factory` remains available as a compatibility launcher. Both commands use the same `.factory/` folder and running dashboard. If you’re on 0.2.4 or earlier, wait for active work to finish, stop the dashboard with Ctrl+C and run `npx @obaidahmed/foundry@0.2.8` in the same project. Keep your existing MCP server name and [update its command](docs/setup.md#connect-claude-code-or-codex-to-this-factory).

For future updates, select **Update available → Update and restart** in the local dashboard. Keep the terminal open. Foundry [checks the download](docs/setup.md#check-for-updates) and reloads the same page when the new version is ready.

## Use the terminal

Run `npx @obaidahmed/foundry --help` to list commands or read the [terminal guide](docs/cli.md) for flags, examples and expected results.

For a shorter command, install globally with `npm install -g @obaidahmed/foundry` and run `foundry` in your project. Use the scoped name with npx. The unscoped npm package named `foundry` belongs to another project.

With the dashboard running, open another terminal in the project. Replace `1` with your run number.

```sh
npx @obaidahmed/foundry doctor
npx @obaidahmed/foundry status
npx @obaidahmed/foundry logs 1 --follow
npx @obaidahmed/foundry worktrees
```

Run `npx @obaidahmed/foundry` again to reopen the project, even from a linked worktree. You can share a reviewed `.factory/factory.yaml` with your team. **Keep `.factory/.local/` private.** It holds local history, jobs, and connection state. [See what to commit](docs/setup.md#what-to-commit).

## Run from source

[Contribute a fix](CONTRIBUTING.md) · [Report a security issue privately](SECURITY.md) · [Manage project data and backups](docs/maintenance.md)

To run a development checkout, start in the Foundry source directory. Replace the project path with a repository you trust.

```sh
npm ci
npm run build
factory="$PWD/bin/foundry.js"
cd /path/to/your/project
node "$factory"
```

For a standalone team server, use `npm start` from the built Foundry checkout. See the [operator reference](docs/reference/README.md) for workspace access, isolation, backups, and [test commands](docs/reference/README.md#verification).

[Your first run](docs/first-run.md) · [Review a patch](docs/review.md#review-the-patch) · [Track usage](docs/review.md#read-a-runs-usage) · [Release and follow up](docs/shipping.md)
