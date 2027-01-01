<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://tinydept.dev/images/tinydept-dark.webp">
    <img src="https://tinydept.dev/images/tinydept.webp" width="100%" alt="Tiny Dept. • Local software factory">
  </picture>
</p>

<p align="center">
  <strong>Tiny Dept. · Public beta</strong> &nbsp;·&nbsp; <a href="#license">Personal use only</a>
</p>

<p align="center">
  <img src="https://tinydept.dev/images/claudecode.svg" width="22" height="22" alt="" align="absmiddle"> &nbsp;Claude Code
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <img src="https://tinydept.dev/images/codex.svg" width="22" height="22" alt="" align="absmiddle"> &nbsp;Codex
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#set-up-with-your-agent">Set up with your agent</a> &nbsp;·&nbsp; <a href="#quick-start">Quick start</a> &nbsp;·&nbsp; <a href="https://tinydept.dev/docs">User guide</a> &nbsp;·&nbsp; <a href="https://tinydept.dev/docs/reference/README.md">Operator reference</a>
</p>

```sh
npx tinydept
```

[**Tiny Dept.**](https://tinydept.dev) turns GitHub issues into draft pull requests with Claude Code or Codex. Run it in a trusted Git project. Each task gets a separate worktree. Watch the agents work, answer their questions and review the patch before anything ships.

**New in 2.4 · [See the bug that 29 passing tests missed](https://tinydept.dev/#layout-check).** At 1024px, a deal’s stage read “Nego” instead of “Negotiation”. Lens caught the clipped label, sent the measurements to Patch and repeated the browser check before asking for approval. [Set up breakpoint checks and compare revisions](https://tinydept.dev/docs/verification#catch-layout-defects-before-approval).

**[Build a reusable test suite](https://tinydept.dev/docs/verification#reuse-test-suites).** Make a smoke test mandatory in Verify, run it as an advisory check in another stage and inspect the command output on the revision you’re approving.

**[Choose where to verify](https://tinydept.dev/docs/verification#run-checks-on-mola).** Keep tests on your runner, give Lens a fresh local Mola Core computer, or send a browser check to Mola Cloud. Set one default per factory and override it per stage.

**2.0 · [Give your team a shift](https://tinydept.dev/docs/shifts).** Select a batch, set a deadline and see where the team will need you before you start. Atlas can flag missing proof, prioritize work and collect identical questions into one decision. You choose who receives your answer. Capture a missed edge case as a [behavior check](https://tinydept.dev/docs/shifts#turn-a-correction-into-a-behavior-check) for future runs.

**Several workflows for one project?** Open **All factories → New factory**. Keep your engineering pipeline and add a read-only documentation review. Each factory has its own queue, Inbox and blueprint. [Describe your workflow](https://tinydept.dev/docs/setup#describe-your-workflow) or [choose a starter](https://tinydept.dev/docs/team#add-a-factory-to-an-existing-project).

**One ticket across repos?** Use [Knowledge](https://tinydept.dev/docs/design#connect-repositories-and-knowledge) to let the web agent read the API contract, the backend agent edit the service and a reviewer inspect both patches. Each factory has its own permissions and reference material.

**More than one project?** [Compare local, managed VPS and team setups](https://tinydept.dev/docs/team#choose-where-to-run). Use `npx tinydept team` for a separate dashboard across repositories. It leaves existing project histories in place.

**First time?** Use macOS or Linux with Node.js 24+, Git, npm and tar. Install and sign in to a coding CLI in the wizard. Try [one local task with two approvals](https://tinydept.dev/docs/quickstart) without connecting GitHub. Agent calls use your plan.

[Watch the 36-second film](https://tinydept.dev/launch.mp4) · [Try the interactive office](https://tinydept.dev) · [Release notes](https://tinydept.dev/docs/changes) · [Send feedback](https://tinydept.dev/docs/feedback)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://tinydept.dev/images/overview-dark.webp">
  <img src="https://tinydept.dev/images/overview.webp" width="100%" alt="Team office on the Tiny Dept. dashboard. Lens and Echo are working on two runs. Lens’s desk shows a keyboard focus task and its latest Git check.">
</picture>

*In this test project, Lens and Echo review two runs in parallel. Select a desk to see what the agent is doing on each run.*

## License

Tiny Dept. is free to run, study and modify for **personal, noncommercial projects** under the [Tiny Dept. Personal Use License](LICENSE). You can learn on your laptop, self-host a hobby project or collaborate with friends. You need separate written permission to use Tiny Dept. for an employer, a client, an organization or a product you plan to sell.

[See examples of permitted use](https://tinydept.dev/docs/license) · [Read the full license](https://tinydept.dev/license.txt)

## How did it do on a real project?

In a supervised trial on Relay, **10 GitHub issues became 10 draft PRs**. We ran up to three tasks at once. The combined changes passed 98 tests. A manual check still caught a keyboard bug after two agents passed the change. [Read the field test and what we missed](https://tinydept.dev/docs/relay).

## Set up with your agent

Open your project in Claude Code, Codex or another coding agent. Choose a local project, an always-on VPS or a separate team dashboard. You can connect more repositories to a single factory in any of these modes. Copy the matching prompt into chat. Keep sign-in and access keys in your own browser or private terminal.

<details>
<summary><strong>On my computer</strong> · Copy the local setup prompt</summary>

```text
Set up Tiny Dept. locally for this Git project.
Check https://tinydept.dev/docs/license.md before setup.
Tiny Dept. is for personal, noncommercial use only.
Use https://tinydept.dev/docs/setup.md for guidance.

Check the trusted repo, branch, commit and local edits.
Check macOS or Linux, Node 24+, npm, Git and tar.
Run npx tinydept doctor. Leave missing coding tools
and GitHub CLI for me to install in the wizard.
Confirm the target path, especially in a worktree.
Ask before installing tools, initializing Git, migrating
.factory or changing any existing settings.

Run npx tinydept --no-open in a persistent terminal.
Reuse a running dashboard. Give me its loopback URL.
For new setup, guide me through Local, CLI sign-in,
Factory loop, both approvals and Patch only.
Flag missing native or Docker test requirements.
I'll sign in privately. Never ask for secrets.
If one task spans repos, read https://tinydept.dev/docs/design.md
and propose stage permissions and sources. Leave the grants to me.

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
Check https://tinydept.dev/docs/license.md before setup.
Tiny Dept. is for personal, noncommercial use only.
Read https://tinydept.dev/docs/self-hosting.md first.
Ask for the SSH alias, repo and path if missing. Use my
authorized non-root SSH connection. Check the remote Git
checkout and commit, Node 24+, npm, tar and systemd user
services. Ask before privileged changes or spending.
Keep ports private. Never request credentials or copy sessions.

Run npx tinydept deploy list. Preserve any existing service,
owner and project data. Use Tiny Dept. 0.8.1 or later.
For a new service, confirm the execution mode with me.
For one owner on a dedicated account and fresh checkout,
explain host file access and disabled team keys, then use
npx tinydept deploy --native --check and, once ready,
npx tinydept deploy --native --pair. Skip Docker.
For trusted native projects, ask before installing preview tools
or enabling native checks. Follow the native preview guide at
https://tinydept.dev/docs/verification#native-previews-without-docker.
For shared workers, check Docker, run npx tinydept deploy --check
and resolve blockers before npx tinydept deploy --pair.
Leave missing coding CLIs and GitHub CLI for me to install
in the wizard. Never fall back to printing secrets.

Set up a private SSH tunnel with matching loopback ports
or use my configured protected HTTPS origin. Send me the
/pair link. Wait for the pairing code I give you directly
from that page. Never take a code from a log, file or ticket.
Validate ten hex characters, ignoring the middle dash.
Run npx tinydept deploy approve CODE on the VPS with that code.
Leave the browser to me for passphrase and provider sign-in.
Never watch, record or read those forms.
For a task spanning repos, check the paths on the VPS with me.
Read https://tinydept.dev/docs/design.md and propose which
stages need each repo. Leave permissions and sources to me.

After I finish, run npx tinydept deploy status,
npx tinydept doctor and npx tinydept status on the VPS.
Report readiness, blockers and how to reconnect.
Don't start tasks, enable triggers or publish.
```

</details>

[Setup prompts and success checks](https://tinydept.dev/docs/agent-setup) · [Agent index](https://tinydept.dev/llms.txt) · [Full guide in plain text](https://tinydept.dev/llms-full.txt)

<details>
<summary><strong>Independent projects in one dashboard</strong> · Copy the team setup prompt</summary>

```text
Help me start a Tiny Dept. team dashboard on this machine.
Check https://tinydept.dev/docs/license.md before setup.
Tiny Dept. is for personal, noncommercial use only.
Read https://tinydept.dev/docs/team.md first. Confirm that
I want a separate dashboard for independent projects.
If I need one factory to work across multiple repositories,
show me Knowledge in the project dashboard instead.
Read https://tinydept.dev/docs/design.md and propose stage
permissions for my review. Leave the grants to me.
For a team server, ask which local repositories to include.

Check macOS or Linux, Node 24+, npm, Git, tar and the
committed revision of each trusted checkout. Check for an
existing team server and its data directory. Preserve it.
Check that npx tinydept --help lists the team command.
Ask before installing software or changing any settings.

For a new server, run npx tinydept team --no-open in a
persistent terminal. Give me its loopback URL and the
verified repository paths. Guide me through New factory
and All factories. Keep ports private. Let me enter
credentials, enable sign-in and issue keys privately.

If sharing, explain Docker requirements and the switch
to isolated CLI sign-ins. Do not read keys, start tasks,
enable automations, migrate data or publish anything.
```

</details>

## Quick start

**No Claude Code or Codex installed?** On a personal VPS, [install your first coding tool in the browser](https://tinydept.dev/docs/self-hosting#install-your-first-coding-tool) after pairing. On your computer, choose **Local** in **Agents**. Select **Install & sign in**, install either tool, then sign in with your subscription. Set **Review agents** to **Same as primary** to use one account throughout.

**Running on a VPS?** Use `npx tinydept deploy --native --pair` for a new owner-only server without Docker. Agents run as the service user. For a shared service, use `npx tinydept deploy --pair` with Docker. Approve your browser over SSH and choose your passphrase privately. The [self-hosting guide](https://tinydept.dev/docs/self-hosting) covers secure sign-in, Docker workers, automatic startup and team access.

**Want to try it first?** [Run Tiny Dept. in a practice repository](https://tinydept.dev/docs/quickstart). You’ll take one failing check through two approvals and apply the resulting patch. No GitHub remote or Docker setup is needed. Your coding CLI will use your plan.

On **macOS or Linux**, use Node.js 24 or newer, npm, Git, and tar. The [setup wizard](https://tinydept.dev/docs/setup#install-and-sign-in) can install **Codex**, **Claude Code** and **GitHub CLI**. Use one coding provider for the whole pipeline or mix Codex and Claude Code across stages.

1. Open a terminal in a repository you trust. Commit the changes you want agents to see.
2. Run `npx tinydept`. Check the project and branch in the browser. Keep the terminal open while the factory runs.
3. Use **Connect GitHub** if you want issue or PR access. Under **Agents**, choose **Local**. Open **Install & sign in** or **CLI sign-ins**, connect a coding account, then select **Factory loop**.
4. In **Capabilities**, a detected npm test script can enable [required tests](https://tinydept.dev/docs/verification#require-tests-on-every-patch). Prepare the Docker test image or [enable native checks on Linux](https://tinydept.dev/docs/verification#native-previews-without-docker) after setup.
5. In **Permissions**, keep the approval steps. Turn off **Allow owner-approved draft pull requests** for a local patch. Select **Start factory**, then **New run**. Describe a small change and how to check it. Attach a screenshot or brief if useful.

In the dashboard, use **Appearance** in the top bar to choose **Light**, **Dark**, or **System**. The examples here show the same project in both themes.

Tiny Dept. uses your CLI sign-in. The dashboard and run history stay on your machine. Your chosen model provider receives the task and relevant project context, and its usage limits apply. Local agents share your host permissions. Keep the default dashboard on a trusted machine and off public networks. [Shared workers](https://tinydept.dev/docs/reference/README.md#isolated-workers) use Docker. On a personal Linux VPS, [preview a run, capture video and run tests without Docker](https://tinydept.dev/docs/verification#native-previews-without-docker).

<p align="center">
  <img src="https://tinydept.dev/images/setup.webp" width="590" alt="Tiny Dept. setup showing eight pipeline templates and the Factory loop, with approval after Spec and after the parallel checks.">
</p>

Open **Documentation** in the dashboard to search the guide for your installed version.

[Walk through setup](https://tinydept.dev/docs/setup) · [Build your own pipeline](https://tinydept.dev/docs/setup#design-a-custom-pipeline) · [Troubleshoot sign-in](https://tinydept.dev/docs/troubleshooting)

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
| **Verify** · Lens and **Accessibility** · Echo | Two parallel reviews covering refresh behavior and keyboard focus. [Configure a browser check](https://tinydept.dev/docs/verification) to collect screenshots or video before approval. |
| **Ship** · Comet | A change summary, rollout steps, and a rollback plan. [Apply the local patch](https://tinydept.dev/docs/shipping#apply-a-local-patch) or explicitly authorize a [draft GitHub PR](https://tinydept.dev/docs/shipping). |

**Teach the team.** Turn a reviewed Inbox answer into [project memory](https://tinydept.dev/docs/design#save-project-memory-and-approval-rules) or require a human review after a specific stage.

**Try the app before approval.** Choose [Live preview](https://tinydept.dev/docs/verification#try-the-app-in-the-dashboard) to test desktop and phone layouts alongside the primary patch. The preview works through your dashboard connection, even on a VPS. Copy a link for another authorized reviewer to start a private copy of the same revision.

**Catch layout bugs before approval.** Ask Lens to test a real customer journey. Lens checks the final page at standard sizes, your chosen widths and CSS breakpoints. Patch gets the measurements, fixes the issue and sends it back for another check. Compare before and after at the same width before you approve. [Set up the browser check](docs/verification.md#catch-layout-defects-before-approval).

**Recover a stalled run.** If a project agent goes quiet for five minutes, Tiny Dept. can retry the stage once from a clean worktree. [Set the timeout and review the limits](docs/maintenance.md#recover-a-silent-stage).

**Make checks mandatory.** In **Settings → Run settings**, [require verified changes](https://tinydept.dev/docs/verification#require-tests-on-every-patch). Tiny Dept. plans the checks, runs the team’s tests offline, and returns blocking findings to the editor within your revision limit. Review the evidence on the exact patch before authorizing a PR. [Learn how recovery works](https://tinydept.dev/docs/review#recover-interrupted-work).

After release, try the same refresh on the deployed board. If the right request opens but keyboard focus disappears, record the result and [ask for a follow-up](https://tinydept.dev/docs/review#ask-an-agent-to-find-the-next-task).

## Five runs and one decision

In this Relay example, sign-in needs your review. Voting and profiles are waiting for the sign-in PR to merge. A keyboard fix is in progress and a backlog review is done. **Overview → Today** shows which decision needs you.

![Today groups two automatic waits behind the sign-in review.](https://tinydept.dev/images/today.webp)

- **[Open the Inbox](https://tinydept.dev/docs/review#start-with-today).** Ask Quill about the plan and see which tickets depend on it. Approving a stage leaves the merge requirement intact.
- **[Switch to the work board](https://tinydept.dev/docs/review#watch-the-team-work).** Select Lens or Echo on the same card to inspect a command or report from either parallel check.
- **[Delegate a review](https://tinydept.dev/docs/review#delegate-a-review).** On a signed-in shared installation, route future decisions to a workspace reviewer or hand off one waiting run. The runner owner controls publishing.

![The work board groups Lens and Echo on one run and shows Lens checking the Git diff.](https://tinydept.dev/images/board.webp)

## Make the process yours

- **Change who does what.** In **Blueprint**, add or reorder stages, run independent reviews together, and choose where to pause. Give each agent a name, model, permissions, [skills and MCP tools](https://tinydept.dev/docs/design#choose-instructions-skills-or-tools). See the [starter YAML](https://tinydept.dev/examples/factory-loop.yaml).
- **Keep independent tickets moving.** Two runs can work at once by default. If voting needs sign-in code, set **When the PR merges** on the voting run. Tiny Dept. [verifies the merge](https://tinydept.dev/docs/dependencies) before starting it from the updated branch.
- **Work from the ticket.** [Use Linear](https://tinydept.dev/docs/integrations#run-a-project-from-linear) or [GitHub issues](https://tinydept.dev/docs/integrations#run-a-project-from-github) to answer questions, request changes and authorize a draft PR in connected projects. Keep review routing on **Team** for issue commands. Assigned reviews require the dashboard.
- **Bring work into the Inbox.** [Watch GitHub issues labeled `factory`](https://tinydept.dev/docs/automations#choose-github-labels), accept signed webhooks, or run a schedule. Tiny Dept. also supports [GitHub, Linear, Jira Cloud, and Slack connections](https://tinydept.dev/docs/integrations) in Settings.
- **Work from your editor.** Connect [Claude Code or Codex to the project’s MCP server](https://tinydept.dev/docs/setup#connect-claude-code-or-codex-to-this-factory) to inspect runs, read logs, and propose the next task for approval.

## Upgrading from Foundry or dev-factory

**Only `tinydept` receives new releases.** The deprecated `@obaidahmed/foundry` and `dev-factory` packages remain available at 0.3.3 for existing installations.

Let active work finish, stop the dashboard with Ctrl+C and run `npx tinydept@latest` in the same checkout. Tiny Dept. [moves `.factory/` to `.tinydept/`](https://tinydept.dev/docs/setup#upgrade-an-existing-project), preserves your runs and settings, and leaves a compatibility link for older tools. Replace the old launcher in scripts and [update your MCP command](https://tinydept.dev/docs/setup#connect-claude-code-or-codex-to-this-factory). Keep the existing MCP server name.

If an old `dev-factory` link causes `tinydept: command not found`, run `npx tinydept@latest` and follow the [launcher troubleshooting steps](https://tinydept.dev/docs/troubleshooting#npx-cannot-find-tinydept). The same command enables registry updates after you stop the early 0.3.0 direct download.

## Use the terminal

Run `npx tinydept --help` to list commands or read the [terminal guide](https://tinydept.dev/docs/cli) for flags, examples and expected results.

For a shorter command, install globally with `npm install -g tinydept` and run `tinydept` in your project. Use `npx tinydept` without a global install.

With the dashboard running, open another terminal in the project. Replace `1` with your run number.

```sh
npx tinydept doctor
npx tinydept status
npx tinydept logs 1 --follow
npx tinydept worktrees
```

Run `npx tinydept` again to reopen the project, even from a linked worktree. You can share a reviewed `.tinydept/factory.yaml` with your team. **Keep `.tinydept/.local/` private.** It holds local history, jobs, and connection state. [See what to commit](https://tinydept.dev/docs/setup#what-to-commit).

## Run from source

[Open a GitHub issue](https://github.com/obaid/tinydept/issues/new/choose) · [Report a security issue privately](https://github.com/obaid/tinydept/security/advisories/new) · [Manage project data and backups](https://tinydept.dev/docs/maintenance)

To run a development checkout, start in the Tiny Dept. source directory. Replace the project path with a repository you trust.

```sh
npm ci
npm run build
factory="$PWD/bin/tinydept.js"
cd /path/to/your/project
node "$factory"
```

For a standalone team server, use `node bin/tinydept.js team` from the built Tiny Dept. checkout. See the [operator reference](https://tinydept.dev/docs/reference/README.md) for workspace access, isolation, backups, and [test commands](https://tinydept.dev/docs/reference/README.md#verification).

[Your first run](https://tinydept.dev/docs/first-run) · [Review a patch](https://tinydept.dev/docs/review#review-the-patch) · [Track usage](https://tinydept.dev/docs/review#read-a-run-s-usage) · [Release and follow up](https://tinydept.dev/docs/shipping)
