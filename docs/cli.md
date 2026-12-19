# Use Tiny Dept. from the terminal

Use these commands inside your project. The launcher finds the Git root from a subfolder. A linked worktree reuses its main checkout’s existing factory. Use [project setup](setup.md) for sign-in, account choices and project configuration.

## Before starting a server

```sh
npx https://tinydept.dev/v0.3.0.tgz --version
npx https://tinydept.dev/v0.3.0.tgz --help
npx https://tinydept.dev/v0.3.0.tgz doctor
npx https://tinydept.dev/v0.3.0.tgz worktrees
```

- **Version** (`-v`) reports the launcher. Check the sidebar for the running server version. **Help** (`-h` or `help`) lists commands.
- **doctor** prints the project path, Git branch or revision, GitHub identity, worker availability and CLI status. It can run before setup. Check the path before sending a task.
- **worktrees** lists all Git worktrees for the repository, including ones outside Tiny Dept. It needs a Git repository.

## Start or reopen a dashboard

Run `npx https://tinydept.dev/v0.3.0.tgz` in the project. The commands `start` and `init` have the same behavior. All three reopen a running instance. Using `init` preserves the existing setup.

```sh
npx https://tinydept.dev/v0.3.0.tgz --no-open --port 4174
```

Use `--no-open` to print the address without opening a browser. A new server normally tries port 4173 and falls back to a free port. An explicit `--port` must be free. It cannot move an existing server. Keep the launcher terminal open. Press Ctrl+C there to stop the server when agents are idle.

## Inspect work in a second terminal

Finish setup first. Open another terminal in the same project. Use the number from **Runs** in place of `1`.

```sh
npx https://tinydept.dev/v0.3.0.tgz status
npx https://tinydept.dev/v0.3.0.tgz logs 1
npx https://tinydept.dev/v0.3.0.tgz logs 1 --follow
```

**status** lists up to 15 recent runs, their stages, status and checkout if allocated. **logs** without a number selects the newest run. Use `--follow` or `-f` for new events. Ctrl+C in the log terminal stops the stream and leaves the run alone. Use the dashboard for questions, approvals, cancellation and retries.

## Queue one task

The following command starts real work using your saved pipeline and provider accounts. It can consume plan quota. Replace the text with a task for this project.

```sh
npx https://tinydept.dev/v0.3.0.tgz run "Fix the broken link to the setup guide in README.md and verify its destination."
```

Open the printed run URL. Use **New run** in the dashboard instead if you need attachments, dependencies, a batch or a provider override. Check [your first run](first-run.md) for the options.

## Connect tools and prepare workers

| Command | When to use it |
| --- | --- |
| `npx https://tinydept.dev/v0.3.0.tgz mcp` | An MCP client starts this stdio process while the project dashboard is running. It waits for protocol messages. See [client setup](setup.md#connect-claude-code-or-codex-to-this-factory). |
| `npx https://tinydept.dev/v0.3.0.tgz build-worker` | With Docker running, build the `foundry-worker:1` agent image. Docker agents require their own sign-in. |
| `npx https://tinydept.dev/v0.3.0.tgz install-browser` | Install Chromium and FFmpeg for [visual verification](verification.md). Prepare the separate preview image as well. |

After `npm install -g https://tinydept.dev/v0.3.0.tgz`, replace `npx https://tinydept.dev/v0.3.0.tgz` with `tinydept`. Each compatibility launcher (`npx dev-factory` and `npx @obaidahmed/foundry`) accepts the same commands. To update an older running instance, see [Check for updates](setup.md#check-for-updates).
