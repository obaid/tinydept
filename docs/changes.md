# What changed in Tiny Dept.

Tiny Dept. is in public beta. Check the sidebar for the running version. To try the latest release, finish active runs, back up [local project data](maintenance.md) and use the dashboard update action when available. For a single local project, stop the existing process and run `npx tinydept@latest` in the project. For a [team server](team.md#return-to-the-same-dashboard), restart with `npx tinydept@latest team` using the same data directory. For a [managed VPS](self-hosting.md#update-or-stop-the-service), use the service upgrade steps.

## 2.4.2

- The [Community License](license.md) lets you share original and modified copies of Tiny Dept. for noncommercial purposes. Keep the license and notices with your copies.
- Want to help? [See how to contribute](license.md#contribute-a-change), from reporting a confusing step to sharing a fix.

## 2.4.1

- This was the first npm release to include a `LICENSE` file. See [License and contributions](license.md) for current terms.

## 2.4.0

- [Check your CSS breakpoints](verification.md#catch-layout-defects-before-approval) and add custom widths in Blueprint. Review a screenshot at each tested size and compare corrected widths before approving.
- [Simulate a failed save](verification.md#test-a-failed-save) in the browser. Test recovery with an assertion and a reload.
- Find incomplete reviews in **Inbox → Evidence**. The review connects browser results to the tested revision and checks for missing media before approval.
- [Stalled agent recovery](maintenance.md#recover-a-silent-stage) watches each CLI separately. Eligible project stages get one clean retry after five quiet minutes. Change the timeout or disable it in Run settings.
- See who requested a revision and why. Lens sends blocking defects back to Patch within the configured limit. Browser setup failures wait for inspection. Human approval gates still apply.

## 2.2.0

- Owners can [create reusable test suites](verification.md#reuse-test-suites) in **Settings → Test suites**. Choose required or advisory checks for the factory, then customize each stage in **Blueprint**.
- Inspect the command, environment, duration, output and revision for each check in Runs and Inbox. Recheck a blocked revision or request changes. Existing runs keep the policy they started with.

## 2.1.0

- [Choose a verification environment](verification.md#run-checks-on-mola) in **Settings → Run settings**. Use Runner, Mola Core or Mola Cloud. In **Blueprint**, override one stage or follow the factory default.
- Review where tests and browser checks ran beside the evidence. Live preview and handoff stay on the runner. Existing factories keep their current behavior.

## 2.0.0

- [Plan a shift](shifts.md) from **Manager**. Preview a fixed batch before committing, choose Observe or Coordinate, set a deadline and limit work. Use built-in rules or request recommendations through Codex or Claude Code.
- Open the [handoff](shifts.md#review-the-handoff) from Today. Review evidence, answer an identical question for selected runs, or take over one task. Existing approvals and dependency checks still apply.
- [Teach agents a behavior check](shifts.md#turn-a-correction-into-a-behavior-check) in **Knowledge**. Review suggestions from corrections and repeated findings. Owners decide what becomes a reusable instruction, rule or task.

## 0.15.1

- [Review an agent’s reply and send it back for changes](review.md#send-feedback-back-to-an-agent) directly from an approval thread. Edit an existing reply or write your own instructions. The run stays paused until you send them.
- When an agent asks about a previous review, choose **Use earlier feedback** to include a reply in your answer.

## 0.15.0

- [Live preview](verification.md#try-the-app-in-the-dashboard) now opens inside the dashboard for local projects, team servers and managed VPS installations. Test desktop and phone layouts over your existing connection.
- View the primary patch alongside the app. Copy a link to the same revision for another authorized reviewer to try in a fresh browser.
- Find the original loopback link and optional SSH command under **Advanced · Direct access**.

## 0.14.0

- [Connect multiple repositories](design.md#connect-repositories-and-knowledge) to a factory. Owners can give each stage **No access**, **Read** or **Write** for each checkout.
- Assign written notes and committed reference files to selected agents. Each run records the source material, grants and revisions it used.
- Review and download separate patches for linked changes. Checks and previews cover the primary repo. Publish linked changes manually.

## 0.13.0

- [Add and manage factories](team.md#add-a-factory-to-an-existing-project) in one local or managed project. Each has a separate pipeline, queue, review history and automations. Existing projects keep their original factory.
- [Describe a workflow](setup.md#describe-your-workflow) with text or a locally transcribed voice note. Check the proposed agents, permissions and approval gates before saving.
- [Select a factory](cli.md#run-several-factories) for CLI and MCP clients with `--factory`. Existing commands keep their original target.

## 0.12.1

- [Preview and test changes without Docker](verification.md#native-previews-without-docker) on a trusted, single-owner Linux project. Enable native checks in **Settings → Previews** after preparing Bubblewrap and the browser tools.
- Start a detected web app or use a custom command, install dependencies in a temporary copy and provide test variables. Inspect the result in a live browser and capture screenshots or video. Shared workers still use Docker.

## 0.12.0

- Open [multiple factories](team.md) with `npx tinydept team`. View queues and decisions across your authorized workspaces. Team mode keeps a separate database. Existing project dashboards keep their own history.
- [Delegate reviews](review.md#delegate-a-review) to an operator or administrator. Choose a factory default or reassign a waiting run. Assigned decisions require the dashboard. If a key is revoked, the runner owner takes over.

## 0.11.0

- [Save project memory and approval rules](design.md#save-project-memory-and-approval-rules) by stage and task source. Review an answer before making it reusable.
- Inspect the rule history, archive or restore a rule, and see which version applied to each run. Rule changes apply to future runs.

## 0.10.0

- Switch between the [office floor and work board](review.md#watch-the-team-work). Each run gets one card, including when several agents work on it.
- Select an assignment for the latest command, report or browser check. On a self-hosted Docker service, authorized operators can [join a live browser check](verification.md#watch-a-browser-check) from the agent screen.

## 0.9.0

- [Today and the decision Inbox](review.md#start-with-today) group dependent runs behind the decision that can move them forward. The notification bell uses the same count.
- Inspect the current revision, evidence, previous attempts and affected runs before deciding. All existing release conditions still apply.

## 0.8.1

- [Install and sign in](setup.md#install-and-sign-in) to Codex, Claude Code and GitHub CLI in setup. Check versions and follow progress without restarting the dashboard.
- Connect GitHub on the Project screen. The wizard verifies the account after device approval. GitHub remains optional for local patches.
- With Docker running, install the bundled worker from the Agents screen. Managed Docker deployments already include both coding tools.
- Use [native agents](self-hosting.md#native-agents-for-one-owner) on a dedicated VPS with `npx tinydept deploy --native --pair`. Team keys are disabled in this mode.

## 0.8.0

- Start two projects at the same time. The first local dashboard can use port 4173 and the next gets a free port. Each terminal prints its own URL. An explicit port stays fixed.
- See the new [36-second film](https://tinydept.dev/launch.mp4) or try the simulated office on [tinydept.dev](https://tinydept.dev). The demo leaves your repository untouched.
- Read the [Relay trial](relay.md), including the keyboard bug that needed human review. The same guide is bundled in the dashboard and available to agents.
- Find [beta feedback and private security reporting](feedback.md) in the guide. Shared links now include a preview card and the chapter title.

## Earlier releases

- **0.7.3** added a model picker and custom model IDs for individual stages. [Design a pipeline](design.md).
- **0.7.2** added private passphrase setup in the browser. **0.7.1** added [copyable setup prompts](agent-setup.md).
- **0.7.0** introduced [live browser walkthroughs](verification.md). Watch Lens, take control, then hand the browser back.
- **0.6.0** introduced [self-hosting](self-hosting.md) on Linux.
- **0.5.0** brought [Linear conversations](integrations.md#run-a-project-from-linear) to the issue workflow introduced for [GitHub](integrations.md#run-a-project-from-github) in **0.4.0**.
- **0.3.x** introduced Tiny Dept., the live office and the move to `.tinydept/`. See [project files](setup.md#what-to-commit) before moving or sharing an older project.
