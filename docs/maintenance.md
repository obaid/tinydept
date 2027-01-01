# Manage project data

Use this guide for a project started with `npx tinydept`. For the standalone server started with `npx tinydept team` or `npm start`, see the [team backup steps](#back-up-and-restore). A second clone of a project gets a separate local history.

## Recover a silent stage

1. Open **Settings → Run settings → Stalled agent recovery**. Choose a quiet period of 1–25 minutes or **Off**. The default is five minutes. Save before creating a new run. Use a longer window if your tools spend several minutes working silently.
2. Open the run and inspect **Command activity**. Each active project stage has its own timer. Claude assistant and tool messages or Codex item events reset the timer. Status noise, another agent’s activity and time spent waiting for your approval do not count as progress.
3. If the CLI stays silent, Tiny Dept. ends that attempt. A safe retry starts the same stage group in new worktrees using the last joined snapshot. Unfinished edits in the abandoned group are discarded. Completed stages, earlier approvals and the base commit stay in place. The retry uses your CLI subscription.
4. After a second stall, inspect the last command and any external effects before retrying manually. Tiny Dept. also stops for review when it cannot safely repeat work, including a stage with external MCP bindings, a recorded external action, publishing or a partial checkout update.

This safeguard applies to project runs. It does not restart a hung dashboard, grant approvals, or change the separate 30-minute CLI deadline. Browser sessions and test commands use their own timeouts.

## Know what lives where

| Location | Contents |
| --- | --- |
| `.tinydept/factory.yaml` | Shared blueprint, agent prompts, skill text, delivery settings and tool bindings. Review it like code before sharing. |
| `.tinydept/factories/<id>.yaml` | Separate definitions for additional factories in this installation. The database records which ones are active, paused or archived. A fresh clone does not automatically activate extra YAML files. |
| `.tinydept/.gitignore` | The `/.local/` rule keeps local data out of new Git commits. |
| `.tinydept/.local/` | Private SQLite state, approvals, repository grants, knowledge sources, project memory, rule versions, review assignments, jobs, logs, attachments, evidence and connection state. |
| `~/.codex/worktrees/factory-…/` | Detached run checkouts. Even Claude Code runs use this location. Temporary stage checkouts can disappear when stages finish. |
| Outside the repository | CLI accounts, the OS credential store and Docker profiles use separate storage. A project backup alone cannot restore every connection. |

Never share the database, private state, provider credentials or raw logs. Before committing a blueprint, [check the staged files](setup.md#what-to-commit). Ignore rules cannot protect a file already tracked by Git.

## Pause and reopen a project

1. Disable incoming automations if you need an uninterrupted maintenance window. Pausing a poller can skip new items. Record any issues to submit manually.
2. Let active stages finish. Stop previews and save any unsent answers. A run waiting for your approval can remain paused.
3. Press Ctrl+C in the launcher terminal. Closing a browser tab alone leaves the process running.
4. To return, start Tiny Dept. in the same checkout and verify the project, run numbers and approvals. Reconnect MCP clients. Re-enable any rules you paused.

## Resolve a folder conflict

If a teammate has already moved the shared blueprint in Git and only `.factory/.local/` remains, Tiny Dept. moves that local database and its files alongside the new blueprint when there is no new local state. It leaves a `.factory` link so older paths keep working.

If both locations contain project data and the launcher reports a conflict, stop all dashboards and make a private backup of **both real directories**. Check the blueprint and history you intend to use. Move the other directory outside the repository, keep it as a backup, then start Tiny Dept. again. Never overwrite one database with the other or combine SQLite files by hand. If the two directories have different histories you need to retain, keep each in a separate checkout.

## Recover an additional factory

Keep the full `.tinydept/` backup together. If an additional factory’s YAML is missing or invalid, that factory pauses and the others remain available. Restore the indicated file, restart Tiny Dept. and choose **All factories → Manage → Active → Resume factory**. Do not rename the file when you rename a factory. To rename, use **Manage**.

## Back up and restore

**Team server.** Stop the standalone process. Back up the entire private data directory (by default `~/.foundry`, or the configured `FOUNDRY_HOME`) along with the original Git checkouts. Keep access to the backup restricted to the owner. Restore the same paths before restarting. Check **All factories**, a waiting review and the workspace memberships. Docker provider profiles live in separate volumes. Reconnect the coding tools if needed.

**Single project.** Stop the dashboard before copying files. Keep backups in private, access-controlled storage outside your repositories. Back up the main checkout, its Git metadata and the run worktrees you still need together. Include hidden files in the project data folder (`.factory/` before the upgrade, `.tinydept/` afterward). Preserve the compatibility symlink as a link. Include each [linked repository](design.md#connect-repositories-and-knowledge), its Git metadata and any run worktrees you still need. Git worktrees have pointers to the main repository. A fresh clone or a copy of the YAML alone cannot reopen those runs.

Restore the matching backup to the original paths with Tiny Dept. stopped. Keep the current files separately until you have verified the restore. Check `git worktree list` and `npx tinydept doctor`. Start the dashboard and check an older run’s patch, evidence and pending decisions before sending new work. Reconnect accounts and tools if needed.

## Inspect or retire a worktree

Find the exact **Git worktree** path on the run. To inspect the staged change from another terminal, replace the example path.

```sh
tree="/absolute/path/from/the/run"
git -C "$tree" status --short
git -C "$tree" diff --cached --stat
```

Leave active, paused and blocked runs intact. For a finished run, first preserve the work by [applying the patch or publishing a PR](shipping.md). Save any other changes separately. Removing the checkout can prevent later preview, retry and delivery. It does not delete recorded history.

If you have finished with the run and the checkout is clean, use `git worktree remove "$tree"` from the main checkout. If Git reports changes, stop and inspect them. Avoid forcing removal or deleting the shared worktree directory. Other tools and projects use it too.

## Try setup again or stop using Tiny Dept.

To rehearse setup without changing your history, [create a practice project](quickstart.md) or use a new clone. A linked worktree reopens the existing factory. Keep the original `.tinydept/` intact.

To stop using Tiny Dept., disable triggers, disconnect integrations in Settings and revoke any dedicated provider credentials you no longer need. Stop the server and remove only the Tiny Dept. entries you added to client configuration. With a global installation, `npm uninstall -g tinydept` removes the launcher. An npx launch needs no global uninstall. Your project data remains available.
