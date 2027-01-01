# Set up a project

Before you start, check that this is a [personal, noncommercial project](license.md).

Start in a Git project you trust. Your first milestone is a dashboard that points at the right repository and shows a connected coding account. You can get there without opening a pull request.

**Starting without Claude Code or Codex?** Run `npx tinydept` in your trusted project on this computer. A missing CLI in `doctor` is expected. In **Agents**, choose **Local → Install & sign in** to [install one provider](#install-and-sign-in). If the project lives on a VPS, use the [server setup steps](self-hosting.md#native-agents-for-one-owner) instead.

Prefer a guided install? [Copy the local setup prompt](agent-setup.md#local-setup) for Claude Code, Codex or another terminal agent.

**Managing more than one repo?** Each project launcher keeps its own history. [Compare single-project and team mode](team.md#choose-where-to-run) before choosing where to create a factory.

## Prepare your machine

Use macOS or Linux with Git, tar, Node.js 24 and npm. The wizard can install Codex, Claude Code and GitHub CLI for you. For GitHub delivery, check that you can push to the intended repository. Local coding can run without Docker. Shared workers use Docker. On a trusted, single-owner Linux project you can [enable native previews and required tests](verification.md#native-previews-without-docker). For a first run without Docker, [try the practice project](quickstart.md).

Check your terminal before setup.

```sh
node --version
npm --version
git --version
tar --version
```

Already signed in on this machine? Tiny Dept. checks existing tools first. Only the providers you select need a working sign-in.

Run Tiny Dept. with `npx`. The first time, npm may ask to download `tinydept`. For Docker agents, start Docker and choose **Install Docker worker** in the wizard or run `npx tinydept build-worker` once. The worker image and the [preview image](verification.md) serve different purposes.

## Start from the project

In a new terminal, open the project you want the agents to change. Check the branch and local edits. Commit the work you want the agents to see before starting a run.

```sh
git status --short --branch
npx tinydept doctor
npx tinydept
```

The launcher finds the Git root, prints the dashboard address and opens it. **Initialize Git** creates an empty first commit if needed. Commit the files you want agents to read before you start a run. Keep the terminal running. You can close the browser and return to the printed address.

## Describe your workflow

Owners can design a pipeline with a temporary Claude Code or Codex session. The chosen CLI must be signed in. Subscription limits apply. You can still choose a starter without calling a model.

1. In the setup wizard, choose your provider under **Agents**. At **Choose a pipeline**, select **Describe your workflow**. For an existing factory, use **All factories → New factory** to create another pipeline without replacing the original.
2. Type how work arrives, who handles each handoff, what they may edit, what evidence matters and when people must approve. Omit secrets. For example, “Scout clarifies the ticket. Forge edits the web app in a worktree. Lens checks keyboard navigation and reports to me. I approve the result.”
3. You can use keyboard dictation. If **Add voice note** appears, choose a recording of up to three minutes and 24 MB. The browser decodes the recording and sends audio samples to your Tiny Dept. host for transcription. Review or edit the transcript before continuing.
4. Select **Draft blueprint**. The designer gets the description in a temporary directory without the project checkout or project MCP tools. Review the proposed stages, shared instructions and outstanding setup tasks. Discard the draft to go back to a starter.
5. In onboarding, choose **Review draft**. Check each agent’s name, instructions and worktree edit permission, continue, then check approval gates. Use **Approve and start factory** to save. When adding another factory use **Approve and create factory**. The saved blueprint opens for editing. Creating a factory starts no jobs.
6. Complete any manual connections and run a small test. The designer cannot grant credentials, attach additional repositories, install services or enable triggers. For cross-repo work, use [Knowledge](design.md#connect-repositories-and-knowledge) to add checkouts, assign grants and attach reference documents. Configure automations, parallel stages and required checks separately.

**Optional local voice transcription.** The Tiny Dept. server account needs a working OpenAI Whisper CLI named `whisper`, `ffmpeg` on PATH, and the multilingual base weights already at `~/.cache/whisper/base.pt`. These are host tools even when coding agents use Docker. The dashboard checks availability when you open the designer. It does not install them. If upload is unavailable, paste a transcript instead. Temporary audio and transcript files are removed after transcription. The edited text goes to the selected coding provider only when you request a draft.

## Try a read-only documentation factory

In **All factories → New factory**, name it **Documentation**, choose a connected CLI and select **Describe your workflow**. Paste this example.

```text
Piper reads the README and compares it with the project’s install and test commands. List missing steps with file references. Keep the whole run read-only and wait for my approval after the report.
```

Select **Draft blueprint**. Confirm that you see a reporting stage with **Allow edits in the run worktree** off and **Require my approval after this stage** on. Adjust the draft if needed, then approve it. Save any outstanding setup tasks separately before leaving the review.

In **Documentation**, choose **New run** and ask “Can a new contributor run the tests by following our README?” Check the report in this factory’s **Inbox**. Switch back to the original factory to see its own queue. You can [pause or archive](team.md#manage-a-factory) the new factory later.

## Upgrade an existing project

New projects use `.tinydept/`. If you see an npm deprecation warning for `dev-factory` or `@obaidahmed/foundry`, switch to `tinydept`. Both legacy packages remain installable at their final version, 0.3.3. Only `tinydept` receives updates.

1. In your main checkout, run `npx tinydept@latest doctor` to see the current project folder without moving it. If the dashboard is open, wait for active work to finish and press Ctrl+C in its terminal. Running the launcher again while the old dashboard is live reopens it and defers migration.
2. Leave `.factory/` in place. For an extra recovery point, [back up the stopped project](maintenance.md#back-up-and-restore). Start `npx tinydept@latest` in the same checkout. It renames the entire folder to `.tinydept/`, including hidden files, uncommitted blueprint edits and the local database. The old name becomes a relative symlink to that same folder.
3. Check an existing run and your Inbox. If you tracked the blueprint in Git, [review the move](#what-to-commit) before committing. If both folders contain independent project data, Tiny Dept. [stops without choosing a history](maintenance.md#resolve-a-folder-conflict).
4. Replace `npx dev-factory` or `npx @obaidahmed/foundry` with `npx tinydept` in scripts and shortcuts. Keep the same arguments. If you use Claude Code or Codex, [update the MCP entry](#connect-claude-code-or-codex-to-this-factory) and restart the client.

Keep the link for older scripts and pinned MCP clients on migrated projects. Launchers from 0.3.2 and earlier can reject symlinks at startup or look for an old folder in a fresh clone. Use a current version to start the dashboard and [update pinned MCP commands](#connect-claude-code-or-codex-to-this-factory) on new projects.

If npm reports `tinydept: command not found`, [check for an old source link](troubleshooting.md#npx-cannot-find-tinydept).

For a global installation, use `npm install -g tinydept`, then run `tinydept` from your project. Use `npx tinydept` without a global install.

Existing projects keep their database filenames, worktrees, local credentials, `FOUNDRY_*` variables and `foundry-worker:1` Docker images. A running older dashboard stays in charge until it restarts. An explicitly pinned MCP client stays on the pinned version until you change it.

## Check for updates

The npm launcher checks for stable releases. Select the version in the sidebar to see update details. When the dashboard offers **Update and restart**, wait for active work to finish, then select it. If installation fails the current dashboard stays available. If startup fails the launcher tries to restore the previous version.

For a manual upgrade, finish active work, stop the dashboard with Ctrl+C and run `npx tinydept@latest` in the same folder. This also switches the original 0.3.0 direct download to npm. That download keeps its version pinned and registry checks off. Running a newer launcher while an older instance is still active simply reopens the existing dashboard.

## Walk through setup

Use the buttons on the monitor bezel to turn on sound or pause the animations. Sound starts off. Setup respects your device’s reduced motion preference. Use **Back** or a completed tab to revisit a step without losing your choices.

1. **Project** — Check the folder, branch, GitHub repository and account. Stop if the repository points to the wrong organization.
2. **Agents** — On a local dashboard, choose **Local** for tools on this machine or **Docker** for separate profiles. A managed server shows the mode you chose at deployment. Open **Install & sign in** or **CLI sign-ins** and [connect your accounts](#install-and-sign-in). Check the account shown beside each provider you intend to use. Docker needs its own sign-in even if local sign-in works.
3. **Pipeline** — Choose **Factory loop** for the guided example. **Code change** is a shorter starting point. For **Build your own** or one of the five focused blueprints, follow [Design a custom pipeline](#design-a-custom-pipeline) below in place of steps 4 and 5. If the project already has a shared loop, review its settings instead.
4. **Capabilities** — Include project instructions and skills you recognize. On native servers, set up [native checks](verification.md#native-previews-without-docker) after onboarding. On Docker setups, when a test script is detected, **Require npm test in Docker before review** starts enabled on the Factory loop and Code change starters. This requires an [offline test environment](verification.md#require-tests-on-every-patch) even with local agents. For a practice run without Docker, turn it off and run your checks manually.
5. **Permissions** — Keep both review gates on. For a GitHub origin, turn off **Allow owner-approved draft pull requests** to keep the first patch local. Confirm **Patch only**. Leave draft delivery enabled if testing [merge dependencies](dependencies.md). Select **Start factory** to open the dashboard.

Check **Agents** to confirm who plans, edits and reviews. Each provider uses its own signed-in account. Subscription limits and extra usage settings still apply. Keep credentials out of tasks, files and instructions.

## Install and sign in

Only the project owner can install tools or start a sign-in. Choose just the providers you plan to use. Keep the dialog open while you approve a sign-in. Only enter codes for requests you started yourself.

1. **Project → Connect GitHub** is optional. Choose **Install GitHub CLI** if offered, then **Sign in to GitHub**. Copy the device code, select **Open GitHub** and approve on GitHub.com. Check the returned username. Repository permissions and the GitHub origin still determine which issues and draft PRs you can work on.
2. **Agents → Install & sign in** opens the tool list. If the tools are already installed, the button says **CLI sign-ins**. Choose **Install Codex** or **Install Claude Code**. The download, integrity check and version check run on the machine hosting the dashboard. You can reopen the dialog to see installation progress.
3. **Docker** uses a separate coding profile. Start Docker first and choose **Install Docker worker** if offered. A managed Docker deployment builds the worker with both coding CLIs. For a [native VPS](self-hosting.md#native-agents-for-one-owner), install the coding tools directly in the wizard. GitHub CLI runs on the host.
4. **Codex** — Select **Sign in to Codex**, copy the code and select **Open OpenAI**. Approve with your ChatGPT account. Your account or organization must allow device authorization.
5. **Claude Code** — Select **Sign in to Claude Code** and **Open Claude**. Approve with your Claude subscription. If Claude displays a one-time code, paste it into the wizard and choose **Continue**.
6. Confirm **Signed in** for each provider you want. If you installed one tool, close the dialog, select it as **Primary agent** and leave **Review agents** on **Same as primary**. The unused provider can stay at **Install needed**. Connect both if your pipeline uses both. Reopen **CLI sign-ins** from the dashboard to reconnect later.

On supported x64 and ARM64 Linux and macOS hosts, Tiny Dept. downloads pinned official releases and verifies their checksums. Private installs live in `~/.local/share/tinydept/tools/` locally or the service’s private directory on a managed VPS. They do not change your shell PATH or replace system installations. Check versions in **CLI sign-ins**. GitHub CLI uses the host credential store when available and may store its login in a private file on headless servers. Keep backups private. A GitHub CLI login applies to GitHub.com. Fine-grained tokens and GitHub Apps are separate [integration settings](integrations.md#connect-github).

## Choose a dashboard theme

Open **Appearance** next to Search. On small screens, look for the monitor, sun, or moon icon. **System** follows your device, including changes during the day. Choose **Light** or **Dark** to keep a fixed theme. The dashboard and Documentation share the setting in this browser at the same address. It stays out of the project’s configuration.

## Connect Claude Code or Codex to this factory

Already working in another terminal? You can ask Claude Code or Codex to check what the factory is doing or propose a follow-up without leaving that session. Each client launches a small MCP process that talks to the same local dashboard.

Finish setup with `npx tinydept` and keep that terminal running. Use the same release for the dashboard and the MCP command. In **Settings → Project MCP server**, keep **Suggest** for Inbox approvals or choose **Observe** for read-only access. Tiny Dept.'s own stage agents get their tools automatically. For other sessions, configure each client once from the repository root. Initializing a factory leaves your client configuration alone.

**Already connected?** If your client still runs `@obaidahmed/foundry` or `dev-factory`, edit the existing `factory` entry in `.mcp.json` or `.codex/config.toml`. Keep the command as `npx` and set its arguments to `["--yes", "tinydept@2.4.1", "mcp"]`. Restart the client and check the tools below. A version pin keeps using that release until you change it.

### Claude Code

From the project root, run this once to add the server to the project's `.mcp.json` file.

```sh
claude mcp add --transport stdio --scope project factory -- npx --yes tinydept@2.4.1 mcp
claude mcp get factory
```

Start a fresh `claude` session in the project, review the command and approve the project server when prompted. **Pending approval** is normal before that first confirmation. For a private connection on your machine, use `--scope local` instead of `--scope project`.

### Codex

Add the following table to `.codex/config.toml` under the repository root. Create the directory and file if needed. Keep your existing settings and edit the table in place if it already exists.

```toml
[mcp_servers.factory]
command = "npx"
args = ["--yes", "tinydept@2.4.1", "mcp"]
```

Start Codex in this repository. Project configuration applies only to trusted projects. Review the repository and the command before trusting them. Run `codex mcp get factory` from the same folder to check the entry.

### Try it from either client

Open a new session in the project and use `/mcp` to check the connection. Try a read-only question first.

> Use factory_get_blueprint and factory_list_runs. Tell me the factory name and which runs are waiting for my input.

Check that the name and run numbers match the dashboard. Then, in **Suggest** mode, try this.

> Check for duplicate tasks. If there isn't one, use factory_propose_improvement to propose a keyboard navigation test for the feedback board. Include a reason and acceptance criteria. Leave it for me to approve.

Look in **Inbox → Approvals** for a proposal from **External MCP client**. Review the task before approving. External sessions cannot use these tools to approve work, change permissions or publish a PR.

### Reconnect and share

- If the dashboard restarts, reconnect the server or restart the client. If the tools are missing, check that the dashboard is running, access is enabled and your session loaded the project configuration. Run `npx tinydept status` from the same directory to verify the target.
- Linked worktrees can reach the main checkout's factory when the client configuration is available there. Run the client inside the worktree so the launcher can find the project. A separate clone needs its own running dashboard.
- With several factories, use the exact command from the selected factory’s **Settings → Project MCP server**. Append `--factory` and its ID to the MCP launcher arguments to bind a client to that factory. Without it, existing clients still target the original project factory.
- The examples pin the MCP launcher to 2.4.1. Update the pin deliberately when upgrading. Share reviewed `.mcp.json` and `.codex/config.toml` entries if the team wants the same setup. Keep secrets and `.tinydept/.local/` private. Each teammate connects to their own local history.

See [reviewing follow-ups](review.md) for approval rules and limits.

## Design a custom pipeline

Choose **Build your own → Build team** to start with Pip. Select **Add agent** to give the next stage a name, an agent and instructions. Each agent gets the results of earlier stages. For example, have one agent find the cause of a bug, another fix it, and a third review the change.

Use the arrow buttons to change the order. Allow edits only for agents that should change files. On the next screen choose where to pause for approval, then select **Start in Blueprint**. Setup does not run a task.

If you prefer a starting team, choose a blueprint on the Pipeline screen and adjust its agents before launch.

| Blueprint | Stages | Default access |
| --- | --- | --- |
| Bug fix | Diagnose → Fix → Verify fix | Fix can edit |
| Code review | Review | Read only |
| Incident handoff | Timeline → Handoff | Read only |
| Release notes | Draft notes → Fact check | Read only |
| Docs update | Audit docs → Write docs → Check docs | Write docs can edit |

## Add agents to an existing factory

On **Blueprint** or **Agents**, choose **Add agent**. Fill in the stage name, agent name and instructions, check permissions, and choose **Create agent**. You can run compatible stages in parallel by editing the later stage in Blueprint.

To add a team, choose **Blueprint library**. Expand a stage to read its instructions. Confirm the agents and their permissions before adding them. The new stages follow your existing pipeline. Existing runs keep their configuration. For reusable team configurations, use **Workspace loops**.

For a first read-only run, choose **Try a read-only task** in the setup guide. Review the draft before submitting it. You can dismiss the guide at any time. Use **Skills & MCP** to attach reusable instructions and MCP tools.

## Open the factory from a worktree

Run `npx tinydept` anywhere inside a linked Git worktree. If the main checkout has a local factory, the launcher prints its path and opens that dashboard. If the server stopped, it restarts there with the same Inbox, approvals and run history.

For example, opening Tiny Dept. from the voting worktree takes you back to the factory that created it. The voting changes stay in that worktree. **New runs use the main project's committed revision** or a verified dependency revision. They don't inherit edits from the folder where you launched the dashboard.

Use `npx tinydept doctor` to check the selected path. The `run`, `status` and `logs` commands use that same factory. If the main checkout has no local factory, the launcher stays in the current checkout. A separate clone gets its own setup.

## What to commit

For a shared project, commit the blueprint and ignore rule together after reviewing them. Git includes those files in worktrees created from that revision.

| File | What to do |
| --- | --- |
| `.tinydept/factory.yaml` | Review agents, gates, delivery settings, instructions, skills and tool bindings like code. Remove secrets and private data before sharing. |
| `.tinydept/.gitignore` | Commit this file with the `/.local/` rule so every checkout ignores private state. |
| `.tinydept/.local/` | Keep this directory out of version control. It holds the database, run history, attachments and local state. Include it only in a [private backup](maintenance.md#back-up-and-restore). |

From the main checkout, stage only the shared files and review the diff before committing.

```sh
git add .tinydept/factory.yaml .tinydept/.gitignore
git diff --cached -- .tinydept
```

If Git tracked the old blueprint, review `git status --short` first. When the only tracked changes under `.factory` are the two expected deletions, use `git add -u -- .factory` to stage those deletions. Review the combined move with `git diff --cached -- .factory .tinydept`. Leave the local `.factory` symlink untracked. If your team also tracks skills or other files, review and stage those moves separately.

Dashboard edits update the main checkout's YAML. Restart Tiny Dept. after editing that file by hand. A teammate who clones the repository gets the shared settings and connects their own accounts and tools. Local repository paths, knowledge sources, grants, project memory, mandatory approval rules from Settings, review assignments and run history stay in the [private database](maintenance.md#know-what-lives-where). They do not travel with the YAML.

Ready to try it? [Create a small first run](first-run.md).

## Bring new GitHub issues into the Inbox

Start `npx tinydept` in a checkout with a GitHub.com origin. Verify the username in **CLI sign-ins** or [connect GitHub](#install-and-sign-in).

1. Open **Automations → New automation** and choose **GitHub issues · Local polling** as the trigger. Confirm the detected repository.
2. Choose a check every minute, every 5 or 15 minutes, or hourly. Under **Issues to pick up**, choose **All issues** or [select specific GitHub labels](automations.md#choose-github-labels). Add optional instructions and save.
3. Open a new issue in that repository. If filtering, add one of your selected labels. Wait for the next check or select **Check now**. In **Inbox → Approvals**, review the issue before approving or cancelling it. Agents start only after approval.

Polling uses the local GitHub CLI. You can also [connect a fine-grained token](integrations.md#connect-github) for issue access. This still requires the `gh` executable. Shipping uses your separate Git and GitHub CLI sign-ins. No public endpoint, tunnel or signing secret is required. One poller per project checks for new issues that are still open. It skips pull requests and duplicate deliveries. To send an older open issue, add a selected label after enabling the filter. It runs while the local server is running, even with the browser closed. Restarting catches up after downtime. Turning off **Enabled** skips issues created and labels applied during the pause. If a check fails, the status shows the error and the factory retries at the next interval.

To switch an existing issue automation, edit its trigger and save. Stop any separate polling script first. Use **GitHub · Signed webhook** for push delivery through an existing HTTPS endpoint. Follow the [step-by-step automation guide](automations.md) to configure each trigger and test it.
