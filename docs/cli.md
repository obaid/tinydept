# Use Tiny Dept. from the terminal

Use these commands inside your project. The launcher finds the Git root from a subfolder. A linked worktree reuses its main checkout’s existing factory. Use [project setup](setup.md) for sign-in, account choices and project configuration.

[Give your agent a setup prompt](agent-setup.md) or use the [plain-text topic index](https://tinydept.dev/llms.txt) to find a command or procedure.

## Before starting a server

Use [self-hosted deployment](self-hosting.md) to install on a Linux server over SSH. For a fresh install run `npx tinydept deploy --pair` and [approve the browser code](self-hosting.md#pair-your-browser) with `npx tinydept deploy approve CODE`. For an existing installation use `npx tinydept deploy status` and keep the current owner credential unless the owner asks to replace it.

```sh
npx tinydept --version
npx tinydept --help
npx tinydept doctor
npx tinydept worktrees
```

- **Version** (`-v`) reports the launcher. Check the sidebar for the running server version. **Help** (`-h` or `help`) lists commands.
- **doctor** prints the project path, Git branch or revision, GitHub identity, worker availability and CLI status. On a managed Docker server it also checks the preview image, Chromium sandbox and video encoder. A [native server](self-hosting.md#native-agents-for-one-owner) skips those checks. If coding tools are missing, [install one in the wizard](setup.md#install-and-sign-in). It can run before setup. Check the path before sending a task.
- **worktrees** lists all Git worktrees for the repository, including ones outside Tiny Dept. It needs a Git repository.

## Start or reopen a dashboard

Run `npx tinydept` in the project. The commands `start` and `init` have the same behavior. All three reopen a running instance. Using `init` preserves the existing setup.

```sh
npx tinydept --no-open --port 4174
```

Use `--no-open` to print the address without opening a browser. A new server normally tries port 4173 and falls back to a free port. An explicit `--port` must be free. It cannot move an existing server. Keep the launcher terminal open. Press Ctrl+C there to stop the server when agents are idle.

## Inspect work in a second terminal

Finish setup first. Open another terminal in the same project. Use the number from **Runs** in place of `1`.

```sh
npx tinydept status
npx tinydept logs 1
npx tinydept logs 1 --follow
```

**status** lists up to 15 recent runs, their stages, status and checkout if allocated. **logs** without a number selects the newest run. Use `--follow` or `-f` for new events. Ctrl+C in the log terminal stops the stream and leaves the run alone. Use the dashboard for questions, approvals, cancellation and retries.

## Queue one task

The following command starts real work using your saved pipeline and provider accounts. It can consume plan quota. Replace the text with a task for this project.

```sh
npx tinydept run "Fix the broken link to the setup guide in README.md and verify its destination."
```

Open the printed run URL. Use **New run** in the dashboard instead if you need attachments, dependencies, a batch or a provider override. Check [your first run](first-run.md) for the options.

## Connect tools and prepare workers

| Command | When to use it |
| --- | --- |
| `npx tinydept mcp` | An MCP client starts this stdio process while the project dashboard is running. It waits for protocol messages. See [client setup](setup.md#connect-claude-code-or-codex-to-this-factory). |
| `npx tinydept build-worker` | With Docker running, build the `foundry-worker:1` agent image. Docker agents require their own sign-in. |
| `npx tinydept install-browser` | Prepare the default Docker image and check Chromium and FFmpeg for [visual verification](verification.md). Add `--install-deps` to allow installing missing Linux browser libraries. |

After `npm install -g tinydept`, replace `npx tinydept` with `tinydept`. To update a running dashboard, see [Check for updates](setup.md#check-for-updates).

If your scripts use `dev-factory` or `@obaidahmed/foundry`, [switch to Tiny Dept.](setup.md#upgrade-an-existing-project) to receive future releases. For example, `npx dev-factory status` becomes `npx tinydept status`.
