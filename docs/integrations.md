# Connect your tools

In a local project running version 0.2.0 or later, open **Settings → Integrations** as the factory owner. A connection gives the project access to a service. An automation decides which events become tasks. Start with read access and test the filter before enabling it.

1. Start `npx https://tinydept.dev/v0.3.0.tgz` in your project. Keep it running. You can close the browser tab.
2. Connect a service below. Reopen its row and choose **Test connection** to verify the account. Confirm that the account can see the repository, team, project or channel you intend to use.
3. Open **Automations → New automation**. Name the rule, choose its trigger and narrow the source. **Test automation** reads matching items or checks channel access. It creates no runs and sends no comments. It does not test write permissions.
4. Select **Enabled → Save changes**. Every new request from these services waits in **Inbox → Approvals**. Check the original ticket and review the instructions before approving. Treat incoming text as untrusted. Approval starts the current project pipeline in a worktree.
5. Review **Automation history** below the rules. Select a run number to see what happened. Test with disposable work and choose **Cancel run** to avoid starting an agent.

Already running a factory? Existing GitHub polling, signed webhooks, prompt webhooks and schedules keep their settings. You can still [set up a webhook or schedule](automations.md). Avoid watching the same queue with multiple integrations.

## Connect GitHub

1. From the checkout, run `git remote get-url origin` and confirm the GitHub.com repository. Install GitHub CLI and run `gh auth login` and `gh auth status`. If you already use issue polling, it continues with your current CLI account.
2. Open **Settings → Integrations → GitHub**. Keep **GitHub CLI** selected. Alternatively, choose **Fine-grained token** and enter a token limited to this repository with Issues read access. Add Issues write access only if posting comments. Both modes require the `gh` executable. A saved token applies to integrated issue access. Shipping still uses the existing Git and CLI sign-ins.
3. Choose **Verify and connect**. Check the account. Open **Automations** and edit your existing GitHub poller, or choose **New automation → GitHub issues · Local polling**. One poller watches the project origin.
4. Choose a check interval. Select **All issues** for new open issues, or **Specific labels** to require any selected label. To triage manually, create a label such as `factory` on GitHub and select it here.
5. Choose **Test automation**. The sample filters the first 50 open items, skipping pull requests. Existing matches shown in the preview will not be imported on activation. Save.
6. Add a selected label to an open issue or create a new matching issue. Select **Check now** and confirm one Inbox request. Repeating the check does not duplicate it.

## Connect Linear

1. In Linear, go to **Settings → Account → Security & Access**. Create a personal API key, restrict access to the required team and grant Read. Ask your Linear admin if key creation is unavailable. For optional updates, add Create comments and, for transitions, Create and update issues.
2. Open **Settings → Integrations → Linear**. Paste the key in **Linear API key**, select **Verify and connect** and check the workspace and user.
3. In **Automations → New automation**, choose **Linear · Issue status**. Select **Team** and **When status becomes**, for example *Ready for development*. Choose a check interval.
4. Select **Test automation**. Verify the current matches. Leave outbound updates off for the first test. Save.
5. Move a different ticket into the selected status. Choose **Check now**, then verify the ticket in **Inbox → Approvals**.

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
4. Save and approve a new test request. Factory posts short status updates and PR links on the source ticket or Slack thread. It keeps task text and agent output local to this workflow. Requests cancelled before intake approval receive no updates. Look for **Sent** or an error in history. Check the destination before manually repeating a failed write.
5. Disable the update switch to stop future writes. New mappings apply to new requests. Existing intake approvals and Ship permissions remain in force.

## Pause or troubleshoot

- **No new tickets** — Linear and Jira record the tickets already matching when you enable, resume or change the filter. Move a different ticket into the selected status and leave it there until the next check. Only changes visible between successful checks can be detected. An imported ticket does not create another request if it re-enters that status.
- **Missing options** — Select **Test connection** and confirm the active account, team access, CLI installation and bot channel membership. Reconnect after granting permissions. If the Inbox is full, clear pending requests before checking again.
- **History** — The most recent 100 events include checks, received requests and delivery errors. Test results are previews. They do not move the polling checkpoint.
- **Storage** — Factory stores new integration tokens in the operating system credential store under a project-specific entry. Unlock the keychain or desktop secret service if needed. There is no plaintext fallback. CLI sign-ins remain with their CLI. Keep credentials out of prompts, source control and screenshots.
- **Disconnect** — In **Settings → Integrations**, select the service and **Disconnect**. This removes the saved project credential and pauses its connected rules. It leaves provider-side tokens, CLI sessions, signed webhooks and previous runs intact. Revoke compromised tokens with the provider. After reconnecting, review and re-enable rules individually.
