# Use Tiny Dept. from the terminal

Use project commands inside your checkout. The [standalone team server](#run-several-factories) runs separately. The launcher finds the Git root from a subfolder. A linked worktree reuses its main checkout’s existing factory. Use [project setup](setup.md) for sign-in, account choices and project configuration.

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
- **doctor** prints the project path, Git branch or revision, GitHub identity, worker availability and CLI status. On a managed Docker server it also checks the preview image, Chromium sandbox and video encoder. On a [native server](self-hosting.md#native-agents-for-one-owner) it checks Bubblewrap, Chromium and video capture. If coding tools are missing, [install one in the wizard](setup.md#install-and-sign-in). It can run before setup. Check the path before sending a task.
- **worktrees** lists all Git worktrees for the repository, including ones outside Tiny Dept. It needs a Git repository.

## Start or reopen a dashboard

Run `npx tinydept` in the project. The commands `start` and `init` have the same behavior. All three reopen a running instance. Using `init` preserves the existing setup.

```sh
npx tinydept --no-open --port 4174
```

Use `--no-open` to print the address without opening a browser. A new server normally tries port 4173 and falls back to a free port. An explicit `--port` must be free. It cannot move an existing server. Keep the launcher terminal open. Press Ctrl+C there to stop the server when agents are idle.

## Run several factories

For one checkout, use [All factories → New factory](team.md#add-a-factory-to-an-existing-project) in your existing dashboard. The original factory stays the default. Use `--factory` with a name or stable ID for a different target. Each factory has its own run numbers.

```sh
npx tinydept status
npx tinydept status --factory "Documentation"
npx tinydept logs 1 --factory "Documentation"
npx tinydept run --factory "Documentation" "Check the setup guide for missing steps."
```

The last command queues a real task. An MCP client can use `npx tinydept mcp --factory "Documentation"`. Prefer the ID from **Settings** for a connection that should survive a rename.

Follow the [team walkthrough](team.md) or [copy a setup prompt](agent-setup.md#team-setup). Use the standalone team server for multiple repositories and workspaces. Start from a trusted directory on the machine that holds those repositories.

```sh
npx tinydept team
```

1. Open the address printed in the terminal. The default is `http://127.0.0.1:4174`. Use `--port 4175` if needed or `--no-open` for an SSH tunnel.
2. Select **New factory**. Enter an absolute path to a local Git repository with a commit. Choose a pipeline and coding tool. Add another repository from the factory menu.
3. Open the factory menu and select **All factories**. Check the counts for work in progress, queues and automatic waits. Open a factory name for its dashboard or **For you** for its Inbox.
4. Before sharing, prepare Docker with `npx tinydept build-worker`, then enable sign-in under **Workspaces**, save your owner key privately and verify the isolated worker sign-ins. [Assign a reviewer](review.md#delegate-a-review) to route decisions.
5. Stop the server with Ctrl+C. Run the same command to return to these factories.

The team server uses its own database under `~/.foundry` by default. Set `FOUNDRY_HOME` to an absolute private directory to keep a separate instance. Existing standalone servers use the same default storage. Stop the previous server before opening that database. Team mode does not import individual `.tinydept` folders. Regular `npx tinydept` and managed VPS deployments remain tied to one project.

Keep the team server on loopback. A fresh team dashboard starts with local owner access. Use a private SSH tunnel for remote access and enable sign-in before granting anyone else access.

## Inspect work in a second terminal

These commands address a project dashboard. For a team server, use **All factories** and open the run in the dashboard. For a project, finish setup first and open another terminal in the same checkout. Use the number from **Runs** in place of `1`.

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
| `npx tinydept install-browser --native` | Check Bubblewrap and prepare Chromium and FFmpeg for [native previews](verification.md#native-previews-without-docker). Add `--install-deps` to install missing system dependencies on Debian. A managed native project selects this mode automatically. |
| `npx tinydept install-browser` | For Docker, prepare the default image and check Chromium and FFmpeg for [visual verification](verification.md). Add `--install-deps` to allow installing missing Linux browser libraries. |

After `npm install -g tinydept`, replace `npx tinydept` with `tinydept`. To update a running dashboard, see [Check for updates](setup.md#check-for-updates).

If your scripts use `dev-factory` or `@obaidahmed/foundry`, [switch to Tiny Dept.](setup.md#upgrade-an-existing-project) to receive future releases. For example, `npx dev-factory status` becomes `npx tinydept status`.
