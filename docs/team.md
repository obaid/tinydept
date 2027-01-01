# Run multiple factories

Team mode supports personal projects with friends. Each participant must follow the [personal use license](license.md). Organizational and commercial use require separate written permission.

Say you maintain Relay and its documentation. You want a code review before a sign-in change, but a shorter loop for a docs fix. Give each a factory, then open **All factories** to see both queues. Each factory has its own pipeline, run numbers, project rules and default reviewer.

## Choose where to run

| What you need | Start here |
| --- | --- |
| One repo on this computer, with local history, project MCP and issue polling | Run [`npx tinydept`](setup.md) in the project. Use **All factories → New factory** for additional pipelines in that checkout. |
| One always-on project on a Linux server | Use [managed deployment](self-hosting.md). Native mode is for one owner. Choose Docker to share access and delegate reviews. |
| One task spans a web app and an API | [Connect repositories in Knowledge](design.md#connect-repositories-and-knowledge) and give each stage the access it needs. |
| Separate projects in one dashboard | Start a standalone team server with `npx tinydept team`. You can use it on your own before inviting anyone. |

**Keep existing projects intact.** Team mode uses a separate database. Adding the path of an existing project creates a new factory and leaves the original history, Inbox and configuration in place. Reopen them with `npx tinydept` in the original checkout. Project MCP, saved account polling and managed VPS installation belong to single-project mode.

## Add a factory to an existing project

From 0.13.0, one local or managed project can run several factories. A new factory does not need its own server, Git clone or port.

1. Open the existing project as its owner. Choose **All factories** in the sidebar. If you already have multiple factories, open the factory selector first.
2. Choose **New factory**. Confirm the project and give the new factory a unique name, such as **Documentation**.
3. Choose a starting pipeline or [describe your workflow](setup.md#describe-your-workflow). Review the provider, stage order, permissions and approvals. A new project factory starts with patch delivery. Publishing is a separate decision.
4. Select **Create factory**, or **Approve and create factory** for a generated draft. Open **Blueprint** to refine it. Under **Settings** and **Automations**, connect only the accounts and triggers this factory needs. An automation on one factory does not start another one.
5. Start a small **New run**. Switch factories and start a second one. Open **All factories** to check each queue or select **For you** to see decisions. Factory run numbers are independent. Use **Copy link** to share the right run with another authorized member.
## Manage a factory

Open **All factories** and choose **Manage** on the factory’s card. The runner owner can change its name or status.

1. **Rename.** Enter a unique name and select **Save name**. Update CLI commands that use the old name. Commands using the factory ID still work.
2. **Pause.** Choose **Paused → Pause factory**. Pausing stops new runs, polling, schedules and queued work. Work already executing can finish. Incoming webhooks may be missed. Choose **Active → Resume factory** to restart scheduling, including overdue work.
3. **Archive.** To put away an idle factory, choose **Archived → Archive factory**. Resolve pending work first. Use **Show archived → Manage → Active → Resume factory** to restore it with its settings and history. The original project factory can be paused and stays the default for old commands.

Factories use separate worktrees, settings, histories and review queues. They share workspace membership, runner capacity and provider accounts. Concurrency limits apply per factory. Choose distinct trigger filters to avoid duplicate work across factories. Use a separate workspace when people should have different visibility.

Existing installations keep their original blueprint, run numbers, approvals, MCP target and URLs. See [storage and recovery](maintenance.md) and [targeting another factory](cli.md#run-several-factories).

## Open two factories

**Use these steps for separate repositories.** If both workflows use the same repo, [add the second factory in your project](#add-a-factory-to-an-existing-project).

Use a trusted Mac or Linux machine with Node.js 24+, npm, Git and tar. You need an absolute path to each local Git checkout and at least one commit in each. Two factories can use the same repository. [Copy a setup prompt](agent-setup.md#team-setup) if you want an agent to check the machine first.

```sh
npx tinydept team
```

1. Leave the terminal open and visit the printed address. The default address is `http://127.0.0.1:4174`.
2. Select **New factory**, name it **Relay**, and enter the code repository path. Select the coding tool and pipeline. Check **CLI sign-ins** for that workspace.
3. From the factory menu choose **New factory** again. Name it **Relay docs** and choose the docs checkout and its own pipeline.
4. Open the factory menu and select **All factories**. Choose a factory name to open its Overview. Use **For you** to go straight to its Inbox.

![All factories shows Relay and Relay docs with different queues and default reviewers.](images/factories.webp)

**Working** counts active runs. **Queued** shows runs waiting for a slot. **Auto waits** includes tickets waiting for another run or a verified merge. **Other reviews** opens the full Inbox so you can see decisions delegated to someone else. Viewers see **Inbox** and can read the work.

## Decide who can see each project

A workspace is an access boundary. A member can see **every factory in that workspace**, including run details. If the docs reviewers should never see Relay code reviews, create a separate workspace with **Workspaces → New workspace**, switch to it, then add the docs factory there. A different factory name alone keeps the two queues separate but grants the same members access.

A new team server starts with local owner access. Keep it on loopback. For remote access, use a private tunnel to the printed port. Anyone who can reach the dashboard before sign-in is enabled has owner access.

## Invite a reviewer

1. Finish active jobs. Start Docker and build the worker with `npx tinydept build-worker`. On a team server, enabling sign-in moves future Personal jobs to Docker. Plan to sign in to the coding tools again.
2. Open **Workspaces → Enable sign-in**. Save the owner key in a password manager, check **I saved my owner key** and select **Require sign-in**. Sign in privately. On a managed Docker deployment, pairing already enabled sign-in. Use **Settings → Team access** there.
3. As owner, open **CLI sign-ins** for the selected workspace. Connect the coding tools its pipelines use. Check a small, read-only task before sharing access. Operators can use this workspace’s provider quota.
4. In the workspace access panel, enter the reviewer’s name. Choose **operator** to run and review work, **viewer** for read access or **admin** to also manage settings and keys. Select **Issue workspace key**. Deliver the one-time key privately. Keep the owner key to yourself.
5. [Assign the review](review.md#delegate-a-review) to the operator or administrator. For a rehearsal, use a waiting Spec and ask the reviewer to open **Inbox → For you**. Confirm they can see the correct ticket and evidence before they decide.

![The runner owner selecting Sam as the reviewer for this run and later stages.](images/assign.webp)

**Who can decide?** A named reviewer and the runner owner can act on the assigned review in the dashboard. The owner retains publication and PR controls. Choose **Team** for the usual reviewer permissions, including eligible issue commands on a connected single-project installation.

## Return to the same dashboard

Let active jobs finish, then press Ctrl+C in the team server’s terminal. Restart with `npx tinydept team` as the same machine user. The standalone database defaults to `~/.foundry`. If you set `FOUNDRY_HOME`, use the same absolute directory each time. Stop any previous standalone server before opening its database.

For a missing project, check the launcher, data directory, account and workspace before creating a replacement. [Troubleshoot access](troubleshooting.md#i-cannot-see-a-factory-or-approve-a-review) or [plan a backup](maintenance.md#back-up-and-restore).
