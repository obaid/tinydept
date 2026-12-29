# Find the next step

Start with the run’s status and most recent event. Open the full run, read **Command activity**, and check **Inbox** before starting a duplicate task.

## The dashboard won't open

From the project root, run `npx tinydept doctor`. If the command isn't available, follow the [setup instructions](setup.md). Start the dashboard with `npx tinydept --no-open` and visit the printed address. Each project can have its own port. Confirm the repository name before creating a run.

## An agent cannot see a repository or a note

1. Check the factory name and running version. **Knowledge** is available from 0.14.0. The owner connects a trusted checkout on the machine running Tiny Dept. Use an absolute path that the server can see.
2. In **Knowledge → Agent access**, check the row for the stage doing the work. New repos start with **No access**. A stage needs **Read** or **Write** to receive a file from that repo. Renaming a stage clears its assignments. Reassign any unused sources.
3. If **Write** is missing, check **Blueprint → Allow edits in the run checkout**. Enable it only for an editor. Return to **Knowledge**, choose the writable repo and select **Save knowledge**.
4. For file sources, check the committed path relative to the selected repo root. Use a regular UTF-8 text file up to 8,000 characters. Uncommitted edits and symlinks are excluded.
5. Open **Repositories & knowledge** on the run to check its saved version. New assignments apply to new runs. To stop a pending run from using old permissions, cancel it.

**Can't publish a draft?** A run that edits a linked repo delivers a patch for each changed repo. [Review them together](design.md#review-a-change-across-repos) and publish each branch separately.

## npm says the launcher is deprecated

Both `dev-factory` and `@obaidahmed/foundry` stopped at 0.3.3. Your runs and settings are stored in the project. [Switch launchers in the same checkout](setup.md#upgrade-an-existing-project) and leave the data folder in place. If you still see the warning when Claude Code or Codex starts, [update its MCP entry](setup.md#connect-claude-code-or-codex-to-this-factory).

## npx cannot find tinydept

If `npx tinydept` prints `tinydept: command not found` after upgrading from `dev-factory`, npm may be finding a linked copy of the old source code. This happens before the dashboard starts.

1. Run `npx tinydept@latest doctor` in the project. The explicit tag asks npm for the current release.
2. If the launcher reports an old link, run `ls -ld node_modules/dev-factory` to see which checkout it references. Update that **source checkout** to Tiny Dept. 0.3.2 or later. If you need to keep that checkout pinned, you can continue using `npx tinydept@latest` in your project.
3. After updating the linked checkout, check `npx tinydept --version` and start `npx tinydept`. If an older dashboard is open, [restart it when idle](setup.md#check-for-updates).

Leave project files in place. The current launcher [upgrades a legacy `.factory/` folder automatically](setup.md#upgrade-an-existing-project). If it finds two independent folders, [resolve the conflict](maintenance.md#resolve-a-folder-conflict) before restarting.

## I ran npx again and still see the old version

Check the terminal for **Already running**. The launcher opens the existing dashboard to avoid interrupting your agents. Select the version beside **Tiny Dept.** in the sidebar, then follow **Check for updates** in the [setup guide](setup.md). If the original server predates version reporting, the launcher shows **version unknown**. The `--version` flag reports the launcher version.

## A CLI is missing or signed out

**Only see “CLI not installed” and “Check again”?** Check the version of the running dashboard. Installation buttons require Tiny Dept. 0.8.1 or later and the runner owner’s session. Running a new launcher while the old dashboard is active reopens the old dashboard. Follow the [local upgrade](setup.md#check-for-updates) or [managed VPS upgrade](self-hosting.md#update-or-stop-the-service) instructions. Keep your project data in place. A managed Docker service keeps using Docker after an upgrade.

In **Agents**, open **Install & sign in** or **CLI sign-ins** and follow [the provider steps](setup.md#install-and-sign-in). The owner can install a missing tool. Check network access to the npm registry and GitHub release downloads, available disk space and private directory permissions if installation fails. If an integrity check fails, retry on a trusted network. Leave checksum verification enabled. Use **Check again** after fixing connectivity. For Docker, confirm the engine is running and accessible to the current account. System-wide prerequisites still require the server administrator.

## Create run is disabled

Enter a task, finish or discard an unfinished blocker, and check any sign-in warning. Select **Check sign-ins** to connect the missing account. Docker and local sessions are separate. If the team allows a different provider, choose it under **Advanced options** for one run. Check batch size and attachment limits.

## Work looks stuck

| Status | What to check |
| --- | --- |
| Queued | Is the launcher terminal still running? Are all slots occupied or reserved for reviews? Check **Settings → Run settings**. |
| Blocked | Open **Inbox → Blocked**. Check the exact dependency condition and [the prerequisite's PR](dependencies.md). |
| Running | Check the active agent, elapsed time and command log. A parallel group waits for all its agents. |
| Needs answers | Submit the requested answers. A follow-up conversation by itself keeps the run paused. |
| Needs approval | Inspect the report and patch. Approve or request changes. A draft PR can require another decision later. |
| Failed | Read the first failed action. Resolve the missing account, tool or test requirement before retrying. |

If a restart interrupted active work, inspect the run and its patch before retrying. A retry may repeat external tool calls. If you edited the worktree by hand, preserve those edits separately before starting another run.

## My changes are missing

Check the **Git worktree** path and base revision on the run. The factory works from committed files. Unsaved editor changes and uncommitted changes in your original folder are outside that snapshot. A completed patch stays in its own worktree until you [apply it locally](shipping.md#apply-a-local-patch) or publish it. If your history is missing, run `npx tinydept doctor` and check the folder before repeating setup. A separate clone uses separate [project data](maintenance.md).

If you changed the blueprint after creating the task, the run generally keeps its original configuration. Check **Run configuration**. A new run picks up new defaults.

## The preview link points to localhost

A link such as `http://<id>.localhost:36905/` opens a port on the computer running your browser. On a VPS that port belongs to the runner. Forwarding the dashboard alone does not forward a direct preview.

1. From Tiny Dept. 0.15.0, open the run and select [**Live preview**](verification.md#try-the-app-in-the-dashboard). This works through the dashboard connection on local, team and managed installations. Use **Copy link** inside Live preview to share the revision.
2. If you only see **Start preview**, check the version in the sidebar. [Upgrade the existing installation](setup.md#upgrade-an-existing-project) when idle. If the browser is missing, [prepare it on the runner](verification.md#prepare-the-preview).
3. If you need a direct link, choose **Advanced · Direct access**. Start the copy, then run the displayed SSH command on your laptop. Use the actual preview port on both sides. Leave the terminal open and open the original link. A new copy gets a different address. Never replace the hostname with a public IP or open the preview port in your firewall.

## Start preview asks for Docker on a native VPS

If you see “Start Docker and make sure the local Docker image is installed” on 0.12.0 or earlier, the preview still uses Docker even when the agents run natively. Wait for idle, back up your project and [upgrade the service](self-hosting.md#update-or-stop-the-service). Confirm the running dashboard is at least 0.12.1. In the project directory run `npx tinydept@latest install-browser --native --install-deps` as the service user. Then [enable native previews](verification.md#native-previews-without-docker) in **Settings → Previews**, save and retry the run. Never expose the app port publicly.

If Bubblewrap cannot create a private namespace, check your Linux distribution and VPS policy. Use Docker if the host blocks unprivileged namespaces. If a package install fails, check the system package manager, registry access and lockfile. If the app fails to start, check the saved command and port on the run. Changing the default command only affects new runs.

## Required tests fail before the app starts

Check **Settings → Run settings**. Setup may have enabled required tests after detecting your test script. For native checks, verify the [native dependencies](verification.md#native-previews-without-docker). For Docker, start the engine and check the selected image with `docker image inspect node:24-bookworm-slim`, substituting your custom image if needed. A missing worker image in `doctor` is a separate check.

For a missing module or command in Docker, the [offline snapshot](verification.md#prepare-an-offline-test-image) contains committed files and the staged patch. It cannot use your laptop’s installed dependencies or fetch new ones. Rebuild the image with the needed packages. Retry only after checking which steps will repeat.

## I can't see a video

Open [visual verification](verification.md). Confirm that the right stage reached its check, video was enabled, and the preview starts offline. Check Docker, the runtime image, the configured port, Chromium and FFmpeg. If a step failed, inspect its screenshot and the first failure. Repeating a capture after a manual preview starts with fresh state.

## A PR or merge is missing

Look for the GitHub link. **Completed** means the factory finished its stages. For a local patch, check whether the owner enabled draft delivery. If the PR exists, refresh GitHub and check required reviews, checks and the approved revision. A closed PR is different from a merged one. Follow [the delivery steps](shipping.md).

## Check progress from a terminal

Keep the dashboard running. In a second terminal in the same project, substitute your run number for `3`.

```sh
npx tinydept status
npx tinydept logs 3 --follow
npx tinydept worktrees
```

Press Ctrl+C in the log terminal to stop following. Share the run link, failing stage, error and reproduction steps with a teammate who has access. Remove private data from screenshots and logs.

## I cannot see a factory or approve a review

- **No All factories menu.** Check the version in the sidebar. From 0.13.0, open **All factories** in a project dashboard or select the current factory name first if you have several. On an older project, [upgrade the existing installation](setup.md#upgrade-an-existing-project) before adding a factory.
- **Missing a factory or its runs?** Open **All factories → Show archived**. Check the repo and the launcher. A [team dashboard](team.md#choose-where-to-run) has its own history. Reopen the original checkout with `npx tinydept` for a local project. On a team server, check the workspace and `FOUNDRY_HOME`.
- **A new factory is paused after a restart.** Check for a missing or invalid [blueprint file](maintenance.md). Restore the file and restart before resuming the factory.
- **The bell shows fewer items than All.** Open **Inbox → For you** for your decisions. **Blocked** includes automatic waits. **All** includes other reviewers’ work. A new project shows **Today** after its first run.
- **Missing Approve button.** Check the review owner and your workspace role. Viewers can read the evidence. A named reviewer or the runner owner must act on assigned reviews. If the key was revoked, the owner can [assign a replacement](review.md#delegate-a-review). Reopen a stale review before deciding.
- **A ticket command says the review is assigned.** Use the dashboard. A GitHub or Linear identity cannot approve for a workspace key. Status and follow-up questions remain available on the issue.
- **No Watch live button.** Look for a [running browser check](verification.md#watch-a-browser-check) on a self-hosted Docker service. Check that you have operator access. For a finished check, open the run and inspect its evidence instead.

## An agent missed a saved preference

Open **Run configuration** and check the rule version, source and stage. A queued or blocked run keeps its original rules. For a new task, have the owner check **Settings → Project rules** for an archived rule, a renamed stage or a source mismatch. A [memory](design.md#save-project-memory-and-approval-rules) gives agents instructions. Use an approval rule to require a human decision and a required test to verify behavior.
