# Connect your tools

In your project, open **Settings → Integrations** as the factory owner. A connection gives the project access to a service. An automation decides which events become tasks. Start with read access and test the filter before enabling it.

1. Start `npx tinydept` locally or [deploy on a VPS](self-hosting.md). Keep the service running. You can close the browser tab.
2. Connect a service below. Reopen its row and choose **Test connection** to verify the account. Confirm that the account can see the repository, team, project or channel you intend to use.
3. Open **Automations → New automation**. Name the rule, choose its trigger and narrow the source. **Test automation** reads matching items or checks channel access. It creates no runs and sends no comments. It does not test write permissions.
4. Select **Enabled → Save changes**. Every new request from these services waits in **Inbox → Approvals**. Check the original ticket and review the instructions before approving. Treat incoming text as untrusted. Approval starts the current project pipeline in a worktree.
5. Review **Automation history** below the rules. Select a run number to see what happened. Test with disposable work and choose **Cancel run** to avoid starting an agent.

**Where can I approve?** For a connected project with issue conversations enabled, leave review routing on **Team** to use eligible issue commands. If the owner assigns a reviewer or chooses **Runner owner only**, use the dashboard for decisions. Only `/dept status` and `/dept ask` remain available as commands on the assigned ticket. [Review routing](review.md#delegate-a-review) is independent of the issue author’s access.

**Using the team launcher?** Account connections and polling here belong to single-project mode. On the standalone [team server](team.md), use the available [webhooks or schedules](automations.md).

Already running a factory? Existing GitHub polling, signed webhooks, prompt webhooks and schedules keep their settings. You can still [set up a webhook or schedule](automations.md). Avoid watching the same queue with multiple integrations.

## Connect GitHub

1. From the checkout, run `git remote get-url origin` and confirm the GitHub.com repository. Use [Connect GitHub](setup.md#install-and-sign-in) in setup or **CLI sign-ins** on the dashboard to install GitHub CLI and verify your account. If you already use issue polling, it continues with your current CLI account.
2. Open **Settings → Integrations → GitHub**. Keep **GitHub CLI** selected. Alternatively, choose **Fine-grained token** and enter a token limited to this repository with Issues read access. Add Issues write access only if posting comments. Both modes require the `gh` executable. A saved token applies to integrated issue access. Shipping still uses the existing Git and CLI sign-ins.
3. Choose **Verify and connect**. Check the account. Open **Automations** and edit your existing GitHub poller, or choose **New automation → GitHub issues · Local polling**. One poller watches the project origin.
4. Choose a check interval and optional issue labels. Select **All issues** for new open issues, or **Specific labels** to require any selected label. To triage manually, create a label such as `factory` on GitHub and select it here.
5. Choose **Test automation**. The sample filters the first 50 open items, skipping pull requests. Existing matches shown in the preview will not be imported on activation. Save.
6. Add a selected label to an open issue or create a new matching issue. Select **Check now** and confirm one Inbox request. Repeating the check does not duplicate it.

## Run a project from GitHub

The command examples below assume **Team** review routing. For an assigned run, [decide in the dashboard](review.md#delegate-a-review).

In Tiny Dept. 0.4.0 and later, a GitHub issue can be the place you review work. A teammate opens an issue, Scout asks for missing details, and you decide whether to let the agents build and publish a draft. You can do the whole review from GitHub on your phone. Use the dashboard for setup, local evidence and troubleshooting.

### Set up the connection once

1. In a trusted checkout of the repository, sign in to GitHub CLI, confirm Git can push a new branch and sign in to the coding CLIs your blueprint uses. Run `npx tinydept doctor` to check the project. On a managed VPS, run project checks as the service user and confirm `npx tinydept deploy status` shows the existing service running. Polling uses outbound connections. Keep the local server on loopback.
2. Open **Settings → Integrations → GitHub**. Choose **GitHub CLI**, then **Verify and connect**. Reconnect once if you verified before 0.4.0. The operator needs repository write access. If you choose a fine-grained token, give it Issues read and write access for this repository. Use the same GitHub identity for the issue connection and local CLI to authorize publishing.
3. For a distinct bot identity, choose **GitHub App** instead. Register an app in GitHub developer settings, turn off webhooks, give it repository Issues read and write access, install it on the project and generate a private key. Enter the App ID or client ID and PEM key in Settings, then select **Verify and connect**. For local installations, unlock the operating system credential store first. The app posts comments under its own name. The locally signed-in GitHub CLI user is still the operator for decisions and Ship. See [GitHub App installation tokens](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-an-installation-access-token-for-a-github-app).
4. Set delivery to draft PRs in Settings. In Blueprint, choose your agents and review gates. A useful starting point is approval after Spec and after Verify, followed by one read-only Ship stage without a gate. Configure required tests before enabling external work.
5. Edit **Automations → GitHub issues · Local polling** or [create a poller](automations.md#poll-github-issues). Choose **Specific labels** and select a label such as `factory`. Enable **Post status updates on the issue** and **Manage runs from GitHub comments**. Save changes. This applies to new intakes. Signed webhooks and other integrations keep their existing behavior.
6. By default only the verified operator can issue commands. To let teammates use your runner, also enable **Also accept commands from repository writers** before creating the issue. This lets people with write, maintain or admin access start work, use your subscriptions and approve stages. Only the verified operator can authorize a draft PR.

**Check visibility first.** All issue readers can see the questions, recommendations, review excerpts and responses posted there. Agent output can reveal project details. Use a private repository for sensitive work. Keep secrets out of issues, prompts and agent replies. For short milestones and PR links only, leave conversations off. No agent receives credentials for posting comments.

### Take one ticket through review

1. Open a new issue with your chosen label. Describe the user problem, expected behavior and how to check it. Add `Depends on #38` in the body if another ticket must merge first. Keep the issue open and labeled.
2. Wait for the poller. Tiny Dept. edits a single progress comment and adds a separate request when a decision is needed. Read the issue and copy the intake command into a **new comment**. Each command must be the entire comment. Leave off Markdown quotes and code fences. Use the actual IDs in your thread.
3. When Scout asks a question, try `/dept ask Scout What would you recommend?`. The reply keeps the run paused. Send one `/dept answer` per question. After all answers arrive, the current stage group runs again.
4. Review the spec. Approve its current reference or send a specific revision request. After implementation, review the verification findings. If required checks fail, resolve them before approving.
5. Read the draft authorization request carefully. The operator can copy its `/dept approve P…` command to authorize the reviewed patch. Ship opens a draft and posts its link on the same issue. Review the actual diff and CI on GitHub. Mark ready and merge through your normal GitHub process. There is no merge command.

| Example comment | Effect |
| --- | --- |
| `/dept status` | Reports the current stage, agents and blockers without using an agent turn. |
| `/dept approve I1234ABCD` | Approves intake and waits for identified merge dependencies. |
| `/dept depends #38` | Adds a linked issue as a merge prerequisite before work starts. |
| `/dept ask Scout What happens if the item was deleted?` | Asks a named agent in the waiting stage a read-only follow-up. |
| `/dept answer Q1234ABCD Keep deleted items visible.` | Records an answer to this question. |
| `/dept approve A1234ABCD` | Approves the current review stage. |
| `/dept changes A1234ABCD Cover the empty list too.` | Requests revisions at a review gate. Use the reference shown for that decision. |
| `/dept pause` and `/dept resume` | Holds queued work or pauses after a running stage group, then resumes. Cannot interrupt the final stage. |
| `/dept approve P1234ABCD` | Authorizes a draft PR for the current revision. |

Ordinary comments from authorized participants are context for later stages. They never grant permission. The first valid decision from the issue or Inbox wins. Send a fresh comment if a reference expires. Edited comments, bot replies, unrelated tickets and PR conversations cannot authorize work. If the issue description changes before approval, check the frozen intake in the Inbox. Removing a label or closing an issue does not cancel work already authorized.

**No response?** Wait one issue polling interval for intake. Active threads normally check every 15 seconds. Check **Automations → Automation history** for connection errors. Confirm the issue is still open, the label matches, the account can write and the local process is running. A GitHub follow-up is limited to agents in the current waiting stage. Once a PR opens, continue review on the PR.

## Connect Linear

1. In Linear, go to **Settings → Account → Security & Access**. Create a personal API key, restrict access to the required team and grant Read. Ask your Linear admin if key creation is unavailable. For optional updates, add Create comments and, for transitions, Create and update issues.
2. Open **Settings → Integrations → Linear**. Paste the key in **Linear API key**, select **Verify and connect** and check the workspace and user.
3. In **Automations → New automation**, choose **Linear · Issue status**. Select **Team** and **When status becomes**, for example *Ready for development*. Choose a check interval and optional issue labels. For approvals in Linear, follow [Run a project from Linear](#run-a-project-from-linear).
4. Select **Test automation**. Verify the current matches. Leave outbound updates off for the first test. Save.
5. Move a different ticket into the selected status. Choose **Check now**, then verify the ticket in **Inbox → Approvals**.

## Run a project from Linear

These commands assume **Team** review routing. An additional Linear reviewer cannot approve a [dashboard assignment](review.md#delegate-a-review) by comment.

With Tiny Dept. 0.5.0, you can review a ticket, answer an agent and authorize a draft GitHub PR in the same Linear issue. The runner must be online. After setup you can close the dashboard. Existing rules stay in their current mode until you opt in.

### Set up once

1. In the project checkout, check `git remote get-url origin` and the username in **CLI sign-ins**. Verify that this is the GitHub repository you want to change. The local CLI account must be able to push branches and create PRs. Sign in to your coding CLI and enable draft PR delivery. Choose the stages that should wait for review in **Blueprint**. For a first trial, gate Spec and Verify.
2. [Connect Linear](#connect-linear) with a personal key limited to the team. Grant **Read** and **Create comments**. Add **Create and update issues** only for workflow changes. If you connected before 0.5.0, verify and reconnect the same account once to save your Linear user ID.
3. In **Automations**, create or edit a **Linear · Issue status** rule. Pick the team and starting status. Under **Issue labels**, select one or more labels to match any of them, or leave the field empty to include unlabeled issues too. Try a dedicated label such as `factory` and a one-minute interval. Use one rule for this team and status.
4. Turn on **Post status updates on the issue** and **Manage runs from Linear comments**. The personal key posts under your name. Everyone who can read the issue can see questions, agent replies, report excerpts and the PR link. Check who has access to both projects before enabling this. Keep secrets out of tickets and answers.
5. Leave **Additional reviewers** empty for operator-only control. You can explicitly allow active team members to start work, request changes, answer questions and approve stages using your runner. New reviewers apply to new runs. Only the connected Linear operator with the matching local GitHub CLI sign-in can authorize publishing.
6. Optionally map **Status on start** to *In Progress*, **Status when PR opens** to *In Review* and **Status after PR merge** to *Done*. Use statuses that exist on your team. Leave fields blank to skip these changes. A status change alone never approves work.
7. Choose **Test automation** to inspect matches, then **Save changes**. The test does not post anything. Existing matches are skipped. Create a fresh issue or move a different issue into the filter after saving.

### Review a change on the issue

For example, file “Confirm when a request is saved.” Explain what is unclear and ask Scout to clarify whether to change the button label or display a separate message. Keep the issue in the selected status until intake is approved. After that Tiny Dept. follows its ID across status changes.

Post **one plain command per new comment**. Copy the actual reference from the latest Tiny Dept. comment. The IDs here are examples.

| Step | Comment | What happens |
| --- | --- | --- |
| 1 | `/dept depends ENG-38` | Optional. Wait for an existing linked run’s PR to merge. Use the refreshed intake reference. |
| 2 | `/dept approve I1234ABCD` | Allow a new worktree and the first stage. |
| 3 | `/dept ask Scout What happens if storage fails?` | Read the reply without advancing the stage. |
| 4 | `/dept answer Q1234ABCD Keep the label and show a separate confirmation.` | Give one answer per question. The stage resumes after the last answer. |
| 5 | `/dept changes A1234ABCD Cover failed writes too.` | Request a revision. The previous approval expires. |
| 6 | `/dept approve A5678EFAB` | Accept the revised stage after reading the new report. |
| 7 | `/dept approve P1234ABCD` | Authorize a draft for the reviewed patch after checks pass. Follow the link back to GitHub for diff review, CI and merge. |

Use `/dept status` for progress. `/dept pause` and `/dept resume` control a manual hold. A follow-up requires a named agent in the waiting stage. Normal comments from authorized people provide context. They cannot approve work. A decision in the Inbox closes the same gate.

**If a reply is missing**, allow one polling interval for intake. Active threads usually check every 15 seconds and slow down with more work or after an error. Check **Automations → Automation history**. Confirm that the issue is open, still belongs to the same team and keeps a matching label. Post a fresh comment without formatting. Edits, quoted commands, bots and inactive accounts cannot authorize work. If the description changed before approval, review the original request in the Inbox. Disabling the rule stops command processing. It does not cancel work already approved.

## Connect Jira Cloud

1. Install Atlassian CLI (`acli`) on the machine running Factory. On macOS run `brew tap atlassian/homebrew-acli` then `brew install acli`. Restart Factory if the CLI was just added to your PATH.
2. Open **Settings → Integrations → Jira**. On a local owner session, choose **Sign in with Atlassian** and finish the browser sign-in for your Jira Cloud site. If you already use the CLI or need to choose a site interactively, run `acli jira auth login --web`, check `acli jira auth status`, then choose **Verify and connect**. Confirm the site name. Factory uses the CLI’s active account.
3. Confirm you can browse the project and its work items. For optional updates, ask for permission to add comments and transition work items. The Jira workflow must allow the requested transitions.
4. In **Automations → New automation**, choose **Jira · Work item status**. Select **Project**. Under **When status becomes**, select a suggested status or type its exact name. Suggestions come from existing work items, so an empty status may be missing.
5. Set an interval, choose **Test automation**, check the project keys in the results and save. Move a test work item into that status, choose **Check now** and review the Inbox.

## Connect Slack

1. In Slack’s app management site, create a dedicated app for this project and workspace. Use separate apps for independent local factories. Changing an existing app to Socket Mode changes how it receives events.
2. Under **OAuth & Permissions → Bot Token Scopes**, add `app_mentions:read`, `channels:read` and `groups:read`. Add `chat:write` only if you want replies or merge notifications. Install or reinstall the app and copy its bot token (`xoxb-`).
3. Turn on **Socket Mode**. Under **Basic Information → App-Level Tokens**, generate a token with `connections:write` and copy it (`xapp-`).
4. Turn on **Event Subscriptions** and subscribe to the bot event `app_mention`. Save changes. Reinstall if prompted. Invite the app to a test channel.
5. Open **Settings → Integrations → Slack**. Enter both tokens from the same app and choose **Verify and connect**. Check the workspace.
6. In **Automations → New automation**, choose **Slack · App mention**. Pick a channel the bot has joined. **Test automation** verifies channel access. Enable and save. Wait for **Socket connected** in history.
7. From a human account, mention the app with a short task in that channel. Check **Inbox → Approvals**. No public URL is needed. Mentions sent while Factory is offline may be missed.

## Send updates back

1. Make sure the account has write permissions. For GitHub, explicitly verify the connection in Settings first. Edit a connected automation and enable **Post status updates**. Leave this off for read-only operation.
2. For Linear or Jira, optionally map the start, PR opening and verified PR merge to workflow statuses. Leave a field blank for no transition. For example, map them to *In progress*, *In review* and *Done*. Local completion alone does not mean merged.
3. For a non-Slack rule, you can also select **Notify Slack after merge** if Slack is connected. Only choose a channel whose members may see the PR link.
4. Save and approve a new test request. Factory posts short status updates and PR links on the source ticket or Slack thread. With conversations off, agent output stays local. Requests cancelled before intake approval receive no updates. Look for **Sent** or an error in history. Check the destination before manually repeating a failed write.
5. Disable the update switch to stop future writes. New mappings apply to new requests. Existing intake approvals and Ship permissions remain in force.

## Pause or troubleshoot

- **No new tickets** — Linear and Jira record the tickets already matching when you enable, resume or change the filter. Move a different ticket into the selected status and leave it there until the next check. Only changes visible between successful checks can be detected. An imported ticket does not create another request if it re-enters that status.
- **Missing options** — Select **Test connection** and confirm the active account, team access, CLI installation and bot channel membership. Reconnect after granting permissions. If the Inbox is full, clear pending requests before checking again.
- **History** — The most recent 100 events include checks, received requests and delivery errors. Test results are previews. They do not move the polling checkpoint.
- **Storage** — Self-hosted deployments encrypt integration tokens in a private directory on the server. Local installations use the operating system credential store under a project-specific entry. Unlock the keychain or desktop secret service if needed. There is no plaintext fallback. CLI sign-ins remain with their CLI. Keep credentials out of prompts, source control and screenshots.
- **Disconnect** — In **Settings → Integrations**, select the service and **Disconnect**. This removes the saved project credential and pauses its connected rules. It leaves provider-side tokens, CLI sessions, signed webhooks and previous runs intact. Revoke compromised tokens with the provider. After reconnecting, review and re-enable rules individually.
