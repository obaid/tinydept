# Manage project data

Use this guide for a project started with `npx https://tinydept.dev/v0.3.0.tgz`. The standalone server started with `npm start` uses its own data directory. A second clone of a project gets a separate local history.

## Know what lives where

| Location | Contents |
| --- | --- |
| `.factory/factory.yaml` | Shared blueprint, agent prompts, skill text, delivery settings and tool bindings. Review it like code before sharing. |
| `.factory/.gitignore` | The `/.local/` rule keeps local data out of new Git commits. |
| `.factory/.local/` | Private SQLite state, approvals, jobs, logs, proposed changes, attachments, evidence and connection state. |
| `~/.codex/worktrees/factory-…/` | Detached run checkouts. Even Claude Code runs use this location. Temporary stage checkouts can disappear when stages finish. |
| Outside the repository | CLI accounts, the OS credential store and Docker profiles use separate storage. A project backup alone cannot restore every connection. |

Never share the database, private state, provider credentials or raw logs. Before committing a blueprint, [check the staged files](setup.md#what-to-commit). Ignore rules cannot protect a file already tracked by Git.

## Pause and reopen a project

1. Disable incoming automations if you need an uninterrupted maintenance window. Pausing a poller can skip new items. Record any issues to submit manually.
2. Let active stages finish. Stop previews and save any unsent answers. A run waiting for your approval can remain paused.
3. Press Ctrl+C in the launcher terminal. Closing a browser tab alone leaves the process running.
4. To return, start Tiny Dept. in the same checkout and verify the project, run numbers and approvals. Reconnect MCP clients. Re-enable any rules you paused.

## Back up and restore

Stop the dashboard before copying files. Keep backups in private, access-controlled storage outside your repositories. Keep the main checkout, its Git metadata, the entire `.factory/` folder including hidden files, and the run worktrees you still need together. Git worktrees have pointers to the main repository. A fresh clone or a copy of the YAML alone cannot reopen those runs.

Restore the matching backup to the original paths with Tiny Dept. stopped. Keep the current files separately until you have verified the restore. Check `git worktree list` and `npx https://tinydept.dev/v0.3.0.tgz doctor`. Start the dashboard and check an older run’s patch, evidence and pending decisions before sending new work. Reconnect accounts and tools if needed.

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

To rehearse setup without changing your history, [create a practice project](quickstart.md) or use a new clone. A linked worktree reopens the existing factory. Keep the original `.factory/` intact.

To stop using Tiny Dept., disable triggers, disconnect integrations in Settings and revoke any dedicated provider credentials you no longer need. Stop the server and remove only the Tiny Dept. entries you added to client configuration. With a global installation, `npm uninstall -g tinydept` removes the launcher. An npx launch needs no global uninstall. Your project data remains available.
