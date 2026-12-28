# Set up automations

An automation turns an event into a task for your existing pipeline. Start with GitHub polling if you work locally and want to review requests before agents start. Use a prompt webhook for a trusted script that should queue work immediately.

For local account setup, status updates and private Slack delivery, follow [Connect your tools](integrations.md). Existing signed webhooks remain available as separate triggers.

**Before enabling a trigger**, check [project rules](design.md#save-project-memory-and-approval-rules). Choose **Automations and agent runs** to scope a memory or require a human review at a particular stage for incoming work. An intake approval accepts the request. It leaves stage approvals and publication permissions in force.

Project polling uses the account connections of a single-project dashboard. For a [standalone team server](team.md), use schedules or supported webhook triggers. Keep the dashboard private.

## Choose a trigger

| Trigger | Use it for | First stop |
| --- | --- | --- |
| [GitHub issues · Local polling](#poll-github-issues) | New open issues or issues you label for the factory | Inbox |
| [Linear · Issue status](integrations.md#run-a-project-from-linear) | Team status and optional labels | Inbox or Linear issue |
| [Jira · Work item status](integrations.md) | Work items entering a project status | Inbox |
| [Slack · App mention](integrations.md) | Live mentions in a channel over Socket Mode | Inbox |
| [Webhook](#send-a-task-from-a-script) | A trusted script sending a JSON prompt | Runs |
| [Schedule](#schedule-a-recurring-task) | Repeating a saved task every few hours | Runs |
| [GitHub · Signed webhook](#receive-a-signed-github-webhook) | Immediate delivery when an issue opens or receives a selected label | Inbox |
| [Linear · Signed webhook](#connect-linear) | Issues created for one team | Inbox |
| [Slack · Signed webhook](#connect-slack) | A person mentioning your app in one channel | Inbox |

**Inbox** means a person must approve intake before any agent starts. **Runs** means the task joins the queue immediately and can use your subscription. Your pipeline’s later approval gates still apply to both.

1. [Set up the project](setup.md) and try [one manual run](first-run.md). Check the project name and CLI sign-ins.
2. Open **Automations** in the sidebar. Review existing triggers before adding another. Select a row to edit it.
3. Choose **New automation**. Give it a name that describes what it does, then follow the steps for your trigger below. On a team server, an admin manages automations.
4. In local mode, use **Test automation** to preview an integrated source or **Test configuration** for a webhook or schedule. The configuration check validates settings only. After saving, verify delivery with the steps below.
5. Leave the factory process running. You can close the dashboard tab. Local checks and schedules stop when the server stops.

## Poll GitHub issues

To answer agents, approve work and authorize a draft without leaving the ticket, [set up GitHub conversations](integrations.md#run-a-project-from-github).

The steps below use a signed-in GitHub CLI on the machine running the project. You can instead [connect a fine-grained token](integrations.md#connect-github) for issue access and skip the CLI sign-in check. Both options require `gh` and permission to read issues on the GitHub.com repository. No public URL, webhook secret or extra launcher is required.

1. From the project folder, check the Git origin and the account that will read issues. In setup, use [Connect GitHub](setup.md#install-and-sign-in). For an existing project, check your account under **CLI sign-ins**.

   ```sh
   git remote get-url origin
   ```

2. Start `npx tinydept` in that folder. If an older instance is still running, stop it first. Polling requires 0.1.7 or newer. Stop any previous polling script before switching.
3. In **Automations → New automation**, name it **New GitHub issues**. Select **GitHub issues · Local polling** under **Trigger**. To convert an existing issue automation, edit its row and change **Trigger** instead.
4. Check the detected owner and repository. Tiny Dept. reads the project’s origin. If the repository is wrong, correct the remote and restart the factory before continuing.
5. Under **Check for issues**, choose an interval of 1, 5, 15 or 60 minutes. For a first test, choose **Every minute**. Optionally add instructions such as “Ask for reproduction steps before proposing a fix.”
6. Under **Issues to pick up**, leave **All issues** selected or choose **Specific labels**. [Choose labels](#choose-github-labels) if you want to triage issues on GitHub first.
7. Leave **Enabled** on and select **Save changes**. Wait for **Connected** and a last-check time. Each project supports one local poller.
8. Open a **new** issue on the connected repository. Use a title such as “Test intake — no code changes” and leave it open. If you set a filter, add one of your chosen labels. Choose **Check now** or wait one interval.
9. In **Inbox → Approvals**, open the matching **Intake approval** and select **Review**. Check the issue number, link and request. Select **Approve** to start work. For a [dependent issue](dependencies.md), check its proposed merge blocker and choose **Approve and wait**. For a test, choose **Cancel run** and close the test issue on GitHub yourself.

**What gets picked up?** With **All issues**, only new issues still open at check time. Pull requests are skipped. A restart catches up on open issues since the previous check. Turning **Enabled** off and back on skips issues opened and labels applied during the pause.

## Choose GitHub labels

Use a label such as `factory` to decide which issues to send to agents. This works with both GitHub triggers in version 0.1.9 and later. Existing automations keep **All issues** until you change them.

1. Open **Automations** and select your GitHub automation. If you use multiple triggers for the same repository, check each one. An unfiltered trigger can still send every new issue.
2. Under **Issues to pick up**, select **Specific labels**. Choose a suggested repository label or type the full name and press **Add**. Local projects load suggestions from the connected repository. You can enter names manually for other repositories. Create any new label in GitHub first.
3. Add more labels if needed. An issue needs **any one** of the selected labels. Names match exactly, ignoring capitalization. For example, `bug` matches `Bug` and skips `debug`. Select the × on a label to remove it.
4. Select **Save changes**. Confirm the selected labels on the automation row. Changing the filter starts a new polling window. It leaves existing runs alone and skips the backlog.
5. To test, open an issue without a matching label. With polling, choose **Check now**. The issue should stay out of the Inbox. Add a selected label to the open issue and check again. For a signed webhook, wait for delivery after each change.
6. Open **Inbox → Approvals**. Expect one request, even if you add a second matching label. Cancel the test run and close the test issue when finished.

You can also add a selected label to an older open issue to send it to the Inbox. Editing the title or commenting on an old issue does not send it. For polling, leave the matching label on the issue until the check. Removing a label after intake does not cancel the run. To stop filtering, select **All issues** and save.

## Send a task from a script

Use **Webhook** only for callers you trust to start agents. Anyone who can reach this endpoint and has its bearer token can queue work.

1. Select **Automations → New automation**. Enter **Trusted task webhook** and choose **Webhook**.
2. Optionally fill **Instructions before incoming prompt**. Tiny Dept. puts that text before each incoming task. Leave it blank to pass the prompt through unchanged.
3. Enable the trigger and select **Save changes**. In the saved automation, choose **Copy authenticated curl request**. You can reopen the row to copy it again.
4. The copied command contains a secret. Keep it out of chat, source control, logs and shared terminal history. For an integration, store the token in its secret manager. To follow the terminal examples, open the copied request in a private scratch buffer. In Bash or Zsh, run this block. At the first prompt, paste just the URL after `POST`. At the second, paste only the characters after `Bearer `, without the surrounding quotes. Clear the buffer and clipboard afterward.

   ```sh
   {
     printf 'Webhook URL: '
     read -r HOOK_URL
     printf 'Bearer token: '
     read -rs HOOK_TOKEN
     printf '\n'
   }
   ```
5. To check authentication without starting work, send an empty JSON object with the same headers. The example below expects the copied endpoint in `HOOK_URL` and the token alone in `HOOK_TOKEN`. Use the dashboard’s actual port.

   ```sh
   curl -i -X POST "$HOOK_URL" \
     -H "Authorization: Bearer $HOOK_TOKEN" \
     -H 'Content-Type: application/json' \
     -d '{}'
   ```

   Expect **204** and no new run. A missing or incorrect token returns **403**.

6. To queue real work, send a nonempty `prompt`. Give each logical task its own `Idempotency-Key`. Reuse that key when retrying the same request.

   ```sh
   curl -i -X POST "$HOOK_URL" \
     -H "Authorization: Bearer $HOOK_TOKEN" \
     -H 'Content-Type: application/json' \
     -H 'Idempotency-Key: checkout-test-001' \
     -d '{"prompt":"Add a regression test for empty checkout carts."}'
   ```

7. Expect **200** and an `id`. Open **Runs** and look for your prompt. Repeating the same key on this trigger returns the same run ID. Without a key, each request can start another run. When finished, run `unset HOOK_URL HOOK_TOKEN`.

A loopback address such as `127.0.0.1` works from the factory machine. A remote caller needs a route to the endpoint. Never expose the entire dashboard to make a webhook reachable.

## Schedule a recurring task

1. Select **Automations → New automation**. Enter **Daily test review** and choose **Schedule**.
2. Set **Every (hours)** to a whole number from 1 to 720. Use **24** for a daily interval measured from when you save.
3. In **Task**, enter a complete request. For example, “Review recent changes for missing tests and add a focused regression test for the highest-risk gap.” Choose work that fits your pipeline. An editing stage may require a patch.
4. Turn on **Enabled** and select **Save changes**. Verify **Next** on the row. Saving an edit resets the next scheduled time.
5. Check **Runs** after that time. Each occurrence queues work without intake approval. If the factory was offline, it queues one catch-up run when it can. To try the task sooner, submit it through **New run**. That is a separate run and leaves the schedule intact.

## Prepare signed webhooks

Follow this section for GitHub push delivery, Linear and Slack. Skip it for polling, schedules and trusted prompt webhooks.

1. Plan a stable public HTTPS address for each trigger. For example, route `https://hooks.example.com/issues` to the single local path Tiny Dept. gives you in step 4. Each provider must be able to reach its own endpoint.
2. Choose a separate signing secret for each provider. For GitHub, generate a random secret and save it in a password manager. For Slack, use the app’s **Signing Secret**. For Linear, see the [Linear setup](#connect-linear) below if you need to create the webhook first.
3. Load the value into the factory server’s environment **before** starting it. Use a name beginning with `FOUNDRY_HOOK_`, such as `FOUNDRY_HOOK_GITHUB`. If the dashboard is running, wait for active work to finish and restart it with the variable set. In Bash or Zsh, this example hides input while you paste the secret. Replace the variable name throughout for another provider.

   ```sh
   (
     printf 'Paste signing secret and press Return: '
     read -rs FOUNDRY_HOOK_GITHUB
     printf '\n'
     export FOUNDRY_HOOK_GITHUB
     npx tinydept
   )
   ```

   Keep the same value available on future starts. On a team server, configure the service environment. Workspace admins use the owner-provided workspace prefix.
4. Create the automation using the provider steps below. In **Signing secret environment variable**, enter only the variable **name**. Save and reopen the automation to find its exact `/api/hooks/…` path.
5. Configure your HTTPS proxy to forward only POST requests for the chosen public URL to that path. Use the actual local port, preserve the raw JSON body and signature headers, and send the upstream Host expected by the factory. For a local instance on port 4173 that is `127.0.0.1:4173`. Keep every other route private.
6. Use your public URL in the provider settings. Leave **Enabled** on while testing. Signed requests wait for intake approval. Treat issue text and messages as untrusted input.

## Receive a signed GitHub webhook

Choose this when you have an HTTPS endpoint and want GitHub to send events immediately. Use one delivery method per repository to keep setup simple.

1. Complete [signed webhook preparation](#prepare-signed-webhooks) with `FOUNDRY_HOOK_GITHUB`. In Tiny Dept., create **GitHub issue intake**, choose **GitHub · Signed webhook**, enter the exact **Repository (owner/name)** and the variable name. Choose **All issues** or [select labels](#choose-github-labels). Save and route the endpoint.
2. As a repository admin, open the repository’s **Settings → Webhooks → Add webhook**. Set **Payload URL** to the public URL, **Content type** to `application/json` and **Secret** to the matching secret value. Keep SSL verification enabled.
3. Select individual events and choose **Issues**. Keep **Active** checked and save. The initial ping checks delivery and creates no task.
4. Open a new issue and apply a selected label if filtering. Check **Recent Deliveries** in GitHub, then **Inbox → Approvals** in Tiny Dept. With **All issues**, only opening an issue triggers intake. With **Specific labels**, opening a matching issue or adding a selected label to an open issue triggers intake. Editing or closing the issue does not approve or cancel the run.

See [GitHub’s webhook setup](https://docs.github.com/en/webhooks/using-webhooks/creating-webhooks) and [delivery signatures](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries).

## Connect Linear

1. As a Linear workspace admin, open **Settings → Administration → API → Webhooks**. Choose the team and **Issues** resource. Use a dedicated HTTPS URL you control.
2. Record the team’s internal UUID. If you need to look it up, use an authenticated Linear GraphQL client and run `query { teams { nodes { id name } } }`. Match the team name and copy its `id`. The issue prefix such as `ENG` will not match.
3. Create the webhook and get its **Signing secret** from the webhook details. If you need the destination before Tiny Dept. has generated its path, reserve a URL on your proxy first. Keep delivery disabled during setup if available.
4. Follow [signed webhook preparation](#prepare-signed-webhooks) with `FOUNDRY_HOOK_LINEAR`. In Tiny Dept., name the automation **Linear issues**, choose **Linear · Signed webhook**, enter the **Team ID** and variable name, enable it and save. Route the reserved URL to the saved path. Enable delivery in Linear.
5. Create a new issue in that team. Check **Inbox → Approvals** for its title and description. Updates, comments and other teams do not create requests. If signatures fail, check the secret and the server clock. Tiny Dept. requires a delivery timestamp within one minute.

See [Linear’s webhook guide](https://linear.app/developers/webhooks).

## Connect Slack

1. Open the Slack app you want to mention. Under **Basic Information → App Credentials**, find the **Signing Secret**. In **OAuth & Permissions**, add the bot scope `app_mentions:read`. Install or reinstall the app in the workspace with the required permissions.
2. Invite the app to your test channel. Open the channel details and copy its channel ID. Use the ID shown in the channel details, such as `C0123456789`.
3. Follow [signed webhook preparation](#prepare-signed-webhooks) with `FOUNDRY_HOOK_SLACK`. Create **Slack mentions**, choose **Slack · Signed webhook**, enter the **Channel ID** and variable name, enable and save. Route the public URL to the saved path.
4. In Slack’s **Event Subscriptions**, enable events and enter the public **Request URL**. Wait for verification, subscribe to the bot event `app_mention` and save. If Slack requests a reinstall, finish it before testing. A Slack app has one Events API request URL. Check existing integrations before replacing it.
5. From a human account in the configured channel, mention the app with a task such as “@Factory check keyboard focus after clearing filters.” Check **Inbox → Approvals** for the request. Bot messages, other channels and ordinary messages without a mention are ignored. Tiny Dept. does not post a Slack reply.

See Slack’s [request URL verification](https://docs.slack.dev/apis/events-api/using-http-request-urls/), [app mention event](https://docs.slack.dev/reference/events/app_mention/) and [signing secrets](https://docs.slack.dev/authentication/verifying-requests-from-slack/).

## Pause, test and troubleshoot

- **Pause or edit** by opening the automation row, changing **Enabled** or its settings, and selecting **Save changes**. Existing runs keep their status. Cancel a queued or waiting run separately if necessary.
- **Remove** by disabling the sender first, then selecting **Delete automation** and confirming. A replacement has a new endpoint. Replace a leaked prompt webhook token by deleting and recreating the automation.
- **Missing issue** — Check the repository or team and the exact GitHub label names, confirm the trigger is enabled and look under **Approvals**. For polling, use **Test connection** for a saved token or **CLI sign-ins** for a CLI account. Select **Check now** and check the last successful time. For signed providers, inspect the sender’s delivery log.
- **Unexpected task** — Look at its source in **Runs**. Review external intake before approving. If a trusted script retries, give the retries the same idempotency key.
- **HTTP 204** — The endpoint received an authenticated request without a task, such as a ping or an event outside the configured scope.
- **HTTP 400 or 403** — Check the prompt format, endpoint, enabled state, authorization header, signing variable and proxy configuration. After changing an environment variable, restart the server.
- **HTTP 429 or a full queue** — Review pending intake and queued work, then retry. Local polling retries automatically. Check the provider’s delivery history for missed signed events.
