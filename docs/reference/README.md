# Tiny Dept. operator reference

[Back to Tiny Dept.](../../README.md) · [Personal use license](../license.md)

**New here?** Start with the [Tiny Dept. user guide](../README.md). Learn [what to automate](../design.md), [set up your first project](../setup.md) or [walk through a first run](../first-run.md). In the dashboard, open **Documentation** to search the guide and try the interactive factory loop.

A single-host software factory for trusted Git projects. The control panel, queue, scheduler and CLI runner share one Node process. No Warp account is required. New installations start with an empty Personal workspace. Existing projects and run histories are retained on upgrade.

**Working with a coding agent?** Start with the [local or VPS setup prompt](../agent-setup.md) and the [plain-text topic index](https://tinydept.dev/llms.txt).

## Start from your own project

Use Node 24 or newer with npm, Git and tar on macOS or Linux. Run the following commands in a project you trust. Git and a signed-in Claude Code or Codex CLI are required for local agent runs. GitHub CLI is optional for local patches.

```sh
cd /path/to/your/trusted-project
npx tinydept
```

The launcher finds the nearest Git root or uses the current directory outside a repository. From a linked worktree, it opens or starts the main checkout's existing factory. Run `npx tinydept doctor` to check which project will receive new tasks. A new project can opt into an empty first commit. Commit any files you want agents to see. The command opens a loopback dashboard, selecting another free port if 4173 is busy. Use `--no-open` to print the URL only, or `--port 4174` to choose a port. Running the command again finds that project's active instance. Ctrl+C stops the server. Wait for active runs to finish first.

1. Check the folder, branch, GitHub origin, active `gh` identity and project scripts.
2. Choose local CLI sessions or an isolated Docker worker. Docker requires a built worker image and sign-in for that worker. The primary and review agents can use different providers.
3. Choose a loop or review the shared configuration. Edit the stages later in **Blueprint**.
4. Choose project instructions, Git tools and skills. The wizard lists external MCP servers by name. Connect, approve and assign their tools separately in the dashboard.
5. Select approval gates and whether draft PRs may be authorized. Plain **Approve** keeps delivery local. Publishing requires a dedicated action.

In another terminal in the project, use the following commands. Replace the quoted text with a real task before using `run`. It queues work and can consume provider quota. Use the run number from the dashboard in place of `1`.

```sh
npx tinydept doctor
npx tinydept run "Describe one small change and how to verify it"
npx tinydept status
npx tinydept logs 1 --follow
npx tinydept worktrees
```

Use Ctrl+C to leave the log stream. The dashboard must be running for `status`, `run` and `logs`. Open **Runs** and select a task to see the current stage, current agent, latest recorded event and **Command activity**. Use **Go to approval** for a waiting run. A missing event may mean the CLI is still working between tool calls.

### Agent-proposed follow-ups

In **New run → Advanced options**, choose **Review for improvements only** to inspect a specific area without implementing changes. The agent can suggest a task through the built-in project MCP server. Review its evidence and instructions in **Inbox → Approvals**. A new worktree is created when the approved task starts.

To use the same factory from another session, keep the dashboard running and [connect Claude Code or Codex once per project](../setup.md#connect-claude-code-or-codex-to-this-factory). The guide covers `.mcp.json`, `.codex/config.toml`, project trust and a read-only test.

For a local stdio MCP client, use command `npx` and arguments `["--yes", "tinydept@2.4.0", "mcp"]` in the project directory with the dashboard running. The tools are `factory_list_runs`, `factory_get_run`, `factory_get_logs`, `factory_get_blueprint`, `factory_create_run` and `factory_propose_improvement`. Supply `title`, `task`, `reason` and optionally a project run number in `dependsOn` when requesting a follow-up. See [reviewing follow-ups and choosing access](../review.md#ask-an-agent-to-find-the-next-task).

### Naming agents

Open **Agents**, choose a stage and edit **Agent name** or use **Suggest name**. The pixel avatar follows the name, even when you move a stage. Search for an agent by name to edit it or find runs currently at its stage. New runs use the saved names. Previous runs, including paused threads, keep the team that started them. Renaming an agent leaves stage names, tool bindings and instructions unchanged.

### Attach references to a run

In **New run**, use **Attach files**, drop files on the task box or paste a screenshot. Describe the goal and how each file should guide the work. For example, “Use the layout in desktop.png, keep the existing copy and check the acceptance criteria in brief.md.” Review the selection before starting. All tasks in a batch share the same files.

- Choose up to six files, 5 MB each and 10 MB combined. Supported formats include PNG, JPEG, WebP, PDF, DOCX, UTF-8 text, Markdown, CSV, JSON and YAML.
- Agents can read page images and text from PDFs up to 20 pages. DOCX provides body text only. Export a Word file to PDF to preserve layout and embedded pictures. Text is split into 12,000-character sections. The combined limit is 24 pages or sections, including one per image.
- Run details list the original downloads. Each stage, follow-up and scorer can call the read-only `read_reference` MCP tool for a numbered file and page. Check the command activity for reads. Agents receive filenames and page counts and are instructed to treat reference material as data.
- The runner stores originals and prepared pages in the local SQLite database with the run, outside its worktree. Workspace members can download originals. Material agents read can reach the selected model provider and appear in their outputs. Leave out secrets. Benchmark replays reuse the original references.

### Shift management

The owner can [plan a shift](../shifts.md) for up to 20 runs within a factory. Observe keeps the queue untouched. Coordinate uses at most four slots within factory capacity. Expiry, pause and stop block new dispatch at safe boundaries. Release parked runs individually with **Take over**. Manager recommendations never count as approvals. The runner stores confirmed shifts and journals in its local database. Back up the full data directory before upgrading. Behavior checks are versioned per factory and pinned to new runs.

### Inbox and run settings

In **New run**, describe the task, attach references or add blockers, then select **Create run**. The factory uses each agent’s and scorer’s configured provider and model. Runs wait for blockers and available capacity, then start automatically.

Expand **Advanced options** to queue multiple tasks, skip optional stages or switch providers for one run. In a mixed factory, **Use stage settings** restores the configured assignments. Collapsing the section keeps your choices. Batches always use factory settings.

For new runs, a read-only **Triage** stage checks the requested outcome before Spec starts. If the task could mean different things, Triage asks in **Inbox**. For example, “Update the homepage hero” could mean a redesign or a copy change. Submit your answers to rerun Triage and pass the confirmed scope to Spec. Clear requests continue automatically unless you configured an approval.

In **Agents**, open a read-only stage and toggle **Clarify unclear requests in Inbox**. In the factory definition, set `clarify: true` on a custom stage or `clarify: false` to opt out. A stage with this setting enabled runs on its own, even when adjacent stages request parallel execution. Other runs can still proceed according to the factory’s concurrency settings. Existing runs and benchmarks keep their original behavior.

Open **Inbox** from the sidebar or bell. Each run has a thread for questions, replies, stage approvals, blockers, pending PRs and failures. Select a thread in the list or use the run selector on small screens. **Answered** shows runs with saved replies. Unsent drafts stay in memory across the inbox, run drawer and full page for the same decision. Reloading or switching factories clears them. An operator or administrator can answer questions. Viewers can read them.

Choose **Full page** in the drawer for a dedicated run URL. **Copy link** copies that address. The same URL is printed by `npx tinydept run`. The dashboard must be running at the linked address. Thread selection and filters are also recorded in the browser URL.

While a stage waits for answers or approval, use **Ask agent** to clarify a question. In a parallel group, choose which agent should reply. Each turn uses the configured CLI and model in read-only mode with the stage report, pending questions and recent conversation. It uses a runner slot and counts toward usage. External MCP tools are disabled for follow-ups. Anyone who can view the run can read the discussion. **Stop follow-up** leaves the decision pending. Only submitted answers and explicit review actions advance the run.

- An agent can pause any normal stage to ask for input. Choose a suggested response or type your own answer for each question. Select **Send answers** to save them in run history and resume. Leave credentials out of replies. The answers are passed to subsequent agents.
- When one or more parallel agents ask for input, all questions arrive together. Temporary edits from that group are discarded. All its stages run again against the same input with the answers. Existing approved changes from earlier groups remain intact. A replay can repeat external tool calls, so use read-only or idempotent tools.
- Answering and approving are separate. Review the updated report before approving a configured gate. Click **Open run** for the log, reports, patch and cancellation controls. The Activity filters include **Question** and **Answer**.
- **Settings → Run settings** sets the factory-wide limit to 1–4 running tasks. The default is two. When a task pauses for questions or stage approval, another queued task can start. Enable **Keep a slot while waiting for answers or approval** to reserve capacity for paused work. Intake requests that have not started and PR review after completion use no slot.
- The scheduler takes the lowest run number ready to start, including resumed tasks. Reducing the limit leaves running tasks alone. The limit applies to runs in a factory, independently of parallel stages. Each factory has its own queue. The YAML keys are `maxConcurrentRuns` and `holdForReview` under `config`.

### Blocking runs

Keep two runs working in parallel and order only the tasks that depend on each other. Open **New run → Add blocker** or open the dependent run and choose **Add blocker**. Pick the prerequisite by number, explain why it matters and choose a release condition. Each batch can share the same prerequisites. For a running task, the current stage group finishes before the pause. A final stage already in progress cannot be put on hold.

- **When the run succeeds** is for ordering. The scheduler releases the dependency after successful completion. It never imports a patch. Failed or cancelled prerequisites stay blocked until resolved or explicitly cleared.
- **When the PR merges** is available for GitHub dependencies before the first stage starts. You can also select **Wait for PR merge** on an existing blocker. Publish the prerequisite through Tiny Dept. While the runner is online it checks the linked PR every 30 seconds, including merges made on GitHub. It verifies the repository, branch and published head, then fetches the target into a private Git ref and checks that the merge commit is in its history. A changed head, closed PR or failed fetch keeps the run blocked. When all required merges share a verified branch tip and the other conditions have cleared, that tip becomes the run’s base. Local HEAD and working files stay in place. Normal concurrency limits apply.
- **When I confirm it’s ready** is for changes that must actually be available. Apply or merge the prerequisite and update your local checkout before clearing the blocker. A new run starts from the latest committed HEAD. Previously started runs keep their pinned checkout, except for the initial Triage case below.
- A read-only **Triage** stage sees the numbers, titles and states of up to 60 other active runs in the same factory. It can pause its own run with a reason. If it requests confirmation during initial Triage, clearing that dependency refreshes the untouched checkout from the same branch before repeating Triage. No approval or existing patch is moved onto new code. For a run already past planning, start a new run if you need a different base.
- Use **Inbox → Blocked** to review the reason, author and prerequisite. Select **Review blocking run** to inspect the prerequisite without leaving the thread. Use **Manage blockers** to edit dependencies on the blocked run. The prerequisite also lists the runs it blocks. Clear every blocker to resume. Pending questions and approvals remain pending. Use **Activity → Dependency** for the audit trail.
- Blocked tasks consume no execution slots. The scheduler skips them when looking for ready work. The server rejects cycles, duplicate prerequisites and references outside the current factory. Only an operator or admin can override a blocker.

### Run previews and visual checks

Use **Settings → Run settings → Verification environment** for this factory and **Blueprint → stage → Verification environment** for a stage override. The [Mola setup guide](../verification.md#run-checks-on-mola) covers network access, credentials and cleanup. Runner checks, live preview and interactive handoff use the setup below.

1. For a private Linux project, [enable native previews and tests](../verification.md#native-previews-without-docker) and skip to step 3. For Docker, start the engine and make the preview image available with `docker pull node:24-bookworm-slim`. Use `npx tinydept install-browser` on the runner for Live preview and automatic capture or use installed Chrome with Playwright’s FFmpeg for video.
2. Set **Settings → Run previews** to the foreground start command and port for new runs. Defaults are `npm start` and `3000`. The process runs in `/tmp` with `PORT` set. For dependencies, build a trusted local image with Node, tar, sh, sleep, your runtime and offline packages. Set `FOUNDRY_PREVIEW_IMAGE` before starting the runner. Preview startup uses only local images. Managed setup and `install-browser` can pull the default image.
3. Choose [**Live preview**](../verification.md#try-the-app-in-the-dashboard) on a paused or finished run with a checkout. Each operator or admin starts a private browser from the staged Git snapshot through the dashboard. **Copy link** shares a revision with another authorized reviewer. Each copy expires after 15 minutes or 90 seconds without contact. **Advanced · Direct access** starts a separate HTTP preview on the runner’s loopback interface, shared by direct users of the run. External services and development WebSockets are unsupported.
4. Use **Visual check** to run steps in a fresh copy and attach a screenshot or WebM video. Capture leaves the decision pending. Select **Play video** to start the recording muted. The checklist shows which steps passed, where execution stopped and which steps were skipped. If the browser failed outside a step, the results remain unconfirmed. Select **Show all steps** for longer sequences. The most recent 24 checks per run are available to the workspace, including screenshots of failed steps. Use synthetic data only. Steps, screenshots and videos can contain entered text and visible page data. Treat interactive previews as untrusted websites.
5. Under **Agents**, edit any stage and enable **Run a visual check** for future runs. Read-only agents receive a `preview_screenshot` MCP tool with the captured image. Editing stages check their own output after editing, before combining parallel changes. Use a subsequent review stage to check the combined result. Failed automatic steps fail the group. Capturing a page alone does not establish correctness.

On a blocked run that has never started, admins can open **Visual verification** to schedule or update an enabled stage’s check for that run alone. Earlier agents receive those steps as acceptance criteria. Saving a check leaves the blockers and approval gates in place.

Start at a relative path such as `/`. Enter up to 24 lines. Use `click` with exact visible text, `click-css` with a CSS selector, `fill` with a selector and value, `expect` with visible text (whole values for numbers), `exact` with a complete label, or `reload` to test persistence. Use `{{testEmail}}` and `{{testPassword}}` as fill values to reuse the same disposable credentials within a single capture. Passwords are generated for password fields at runtime. Never supply real credentials. For example, a feedback form check could use

```text
click + New request
fill input[name=title] = Search text inside screenshots
expect Similar requests
```

To exercise the browser and screenshot tool against a disposable test repo, run `FOUNDRY_TEST_PREVIEW=1 npm test` with the default image installed.

### Project files and worktrees

- For shared projects, review and commit `.tinydept/factory.yaml` and `.tinydept/.gitignore`. The YAML contains the project name, delivery policy, instructions, selected skill text, tool bindings, agents, gates and [test suites](../verification.md#reuse-test-suites). The runner owner must review imported suite commands and policies in Settings before starting new runs. Treat it as trusted code. Keep credentials out of it. Dashboard edits update YAML. Restart after editing the file externally.
- Each independent clone confirms setup once. Linked worktrees use the main checkout's factory when its YAML and local database exist, even if an older launcher left a separate setup in the worktree. The launcher leaves those files alone. See [worktrees and what to commit](../setup.md).
- Never commit `.tinydept/.local/`. Local history, jobs, patches, automations and connection state live there. CLI credentials use their existing provider stores in local mode. Reconnect external MCP services and remap their IDs when sharing a configuration.
- Each project run starts at committed HEAD or a verified dependency revision, with a detached Git worktree under `~/.codex/worktrees/factory-<run>-<suffix>/<repository>`. Independent stages use disposable worktrees. The combined patch stays staged in the retained run worktree. The dashboard shows the path. Inspect it with `git -C "<worktree>" diff --cached`. Leave it untouched while the job can resume. To keep a completed result, create a branch there and commit it. Remove a finished clean checkout from your project with `git worktree remove "<worktree>"`. Keep the checkout while you need to retry the run.
- Local worktrees share Git history and host permissions. Only run trusted repositories locally. Docker workers receive a standalone copy of the revision and patch, without the host worktree pointer. Personal local configuration and the team server have separate state.

## Start the server from source

Use macOS or Linux, Git, tar, Node 24 or newer, and npm. Team workspaces also require Docker with Linux containers. In the Tiny Dept. source directory run the following commands.

```sh
npm ci
npm run build
npm start
```

Open [Tiny Dept.](http://127.0.0.1:4173). Use `npm run dev` for development instead of starting another server. Only one process can own a given data directory.

1. Open **CLI sign-ins** on the start page or in the sidebar. The sidebar shows the sign-in status of the CLIs your enabled agents and scorers use. Select **Sign in to Codex** or **Sign in to Claude Code**. Approve access on the provider’s site and keep the dashboard dialog open until it verifies your account. See [CLI accounts](#cli-accounts) below.
2. Choose **New factory**. Enter an absolute path to a trusted local Git repository with at least one commit. Select Codex or Claude Code. Each new factory has its own configuration, runs and triggers.
3. In **Blueprint**, click a stage to configure the worker, model and approval gate. **Definition** edits or downloads Tiny Dept. YAML. Add, rename, move, disable or remove stages as needed. **Settings** adds shared instructions and optional input, cached input and output rates in USD per million tokens. Open **Runs → Usage breakdown** for [per-call estimates](../review.md#read-a-runs-usage). Claude Code supplies its own estimate. Codex uses the saved rates. Subscription charges and quotas are separate.
4. For the starter blueprint, start with a small, testable change. Review the specification under **Inbox**. Review the staged patch and checks at the second gate. Request changes to send the job back to implementation. Empty patches fail. The model reports its own verification results, so check those results independently before merging.
5. **Ship** prepares release notes. Enabled scorers grade the change and supply feedback. A failed grade is advisory. Open a failed grade to consider appending the recommendation to future builder instructions. **Benchmarks** lets you replay a completed pipeline task at the original Git commit with current instructions and a selectable primary agent CLI and model. Replays skip approval gates and cannot publish. You can’t replay an improvement review or another benchmark.
6. Use **Review changes → Download patch** or authorize the [GitHub delivery flow](#github-delivery-and-production-feedback). For GitHub publishing, the source repository must have a recognized GitHub origin and an existing named base branch. Configure a Git identity, HTTPS push credentials, and the GitHub CLI on the runner. Publishing creates a new branch and then invokes `gh pr create --draft`. If the PR step fails after push, check GitHub for the branch before retrying. Nothing auto-merges.

## Project rules and review routing

[Project memory and approval rules](../design.md#save-project-memory-and-approval-rules) are owner-managed records stored per factory in SQLite. Normal runs snapshot matching rules at queue time. Approval rules add gates and protect matching optional stages. Improvement reviews and benchmark replays use their own workflows. Preserve the data directory to keep rules, version history, review ownership and individual run snapshots.

[Reviewer assignment](../review.md#delegate-a-review) uses the workspace member key identity. Assigned runs allow status and follow-up questions on a connected issue. The reviewer or owner must make decisions in the dashboard. Revocation returns responsibility to the owner. Publication controls remain with the owner.

## Run a team project

### Workspaces and access

For multiple workflows in a single project, use [All factories → New factory](../team.md#add-a-factory-to-an-existing-project). Target another factory with `--factory` in project CLI and MCP commands. Run `npx tinydept team` for a standalone [dashboard across repositories](../cli.md#run-several-factories). **All factories** lists only workspaces available to your account. With team sign-in enabled, the owner can [assign reviews](../review.md#delegate-a-review) per factory and per waiting run.

Open **Workspaces** from the factory menu, Settings, or the start page. The runner owner can create a workspace, switch to it and attach a trusted local repository through **New factory**. Additional factories can point to that same source. The team name in Skills is a label. Access follows workspace membership.

### Isolated workers

1. Start Docker and run `npx tinydept build-worker`. This builds `foundry-worker:1` with Git, Node, Python, ripgrep, Claude Code and Codex. Run it again when the worker code changes. Keep the daemon and worker image under the runner owner's control.
2. Choose **Workspaces → New workspace**. Each team gets a separate persistent Docker volume per CLI. Existing non-Personal workspaces also switch to this mode on upgrade. No host login, credential or local CLI override is imported. If Docker, the image or login is unavailable the job stops. Personal stays local while this is a single-user installation. Enabling sign-in or configuring an accounts file permanently moves Personal execution to Docker too. Existing history stays available.
3. As the runner owner, open **CLI sign-ins** in the selected workspace. Choose a CLI and approve it on the provider’s site. The temporary setup container needs internet access and saves the CLI login in this workspace’s provider volume. Never paste credentials into a blueprint or transfer another workspace’s login.
4. Verify a small read-only job before enabling automations. If migrating, reinstall local stdio tools in the image and recheck their paths. Re-authenticate after moving the data directory or losing Docker volumes.

Every agent and scorer uses a fresh unprivileged container. Tiny Dept. copies a checkout over stdin into a temporary filesystem, runs the CLI and accepts Git patches from writers only. A separate UID owns read-only checkouts. No host directory or Docker socket is mounted. The container has a read-only root, no capabilities and limits of 2 CPUs, 3 GiB memory and 256 processes. The checkout, including Git history, must fit in 2 GiB. Each worker uses [Docker's none network](https://docs.docker.com/engine/network/drivers/none/). A relay over the worker process streams allows connections to the selected provider's specific HTTPS destinations and the current stage's MCP listener. Jobs cannot fetch arbitrary dependencies. Bake required build tools into a reviewed worker image.

**Trust boundary.** Members who can run agents share the workspace's CLI profile and its subscription authority. Only allow operators trusted with that profile. The server, Docker daemon, kernel, owner, database and disk capacity are shared across workspaces. Use separate VMs and independent control planes for mutually hostile customers or when you require dedicated kernels and storage. Secure [access to Docker](https://docs.docker.com/engine/security/) and restrict access to the Tiny Dept. data directory.

Before inviting anyone, choose **Workspaces → Enable sign-in**, save the owner key privately and confirm. The key is shown once. Tiny Dept. stores the digest and requires sign-in on subsequent requests. In each workspace, issue a separate key per member. Revoking a workspace key invalidates its sessions on the next request. Running jobs continue. The owner can also configure accounts in a file as described below. Keep that file outside repositories.

### Factory loops and workspace defaults

**New factory → Starting pipeline** defaults to **Factory loop**. The starter definition in `server/factory-loop.yaml` takes an idea or bug from **New run** through the following stages.

| Stage | What happens |
| --- | --- |
| Triage | Inspect the checkout and define the problem and success criterion. |
| Spec | Agree on scope, tests and a post-release check. An operator approves the spec or requests changes. |
| Implement | Edit the run checkout. This is the only writer in the starter. |
| Verify + Accessibility | Two reviewers inspect the same patch in parallel. One approval covers both reports. Check the patch and test evidence before approving. |
| Ship | Draft a PR description, rollout, rollback and follow-up. The owner can authorize a draft at the preceding gate. |

In a completed run, open **Outcome and follow-up**. Record local checks separately from measured results after release. Use **Draft follow-up task** to carry the latest observation and run number into a new task. Review it before starting the next run. In **Activity**, filter by **Action** to see who approved each gate, or **Outcome** to see recorded evidence. **Export JSON** respects both filters.

For a company or team, create a workspace, customize a project's blueprint and open **Blueprint → Workspace loops** as an admin. Name and save the current blueprint, then choose **Make default**. The saved copy includes stage order, agent CLIs and models, gates, skills, tool bindings, scorers, price settings and shared instructions. Review project-specific details first. Server bindings must still be approved in that workspace. Repositories, sign-ins, automations and history stay separate.

For a project with different requirements, pick any available starting pipeline when creating its factory, or edit its own **Blueprint**. Saved copies and existing projects are independent. To update a team default, save the edited blueprint under a new name, switch the default and optionally remove the previous copy.

### GitHub delivery and production feedback

At the review gate before a standalone, read-only final Ship stage, the runner owner can edit the PR description and choose **Approve and create draft PR**. This becomes the primary action when another run needs the merge. **Approve without PR** leaves that run blocked until you publish manually through Tiny Dept. and merge. Tiny Dept. binds authorization to the reviewed patch. It pushes a dedicated branch and creates a draft when Ship finishes. Standard approval keeps publishing manual. Use **Ship to GitHub** on a completed run to edit its PR description before publishing or retry an interrupted publication. A retry reuses the saved commit and checks for an existing PR. Agents have no publishing credentials.

1. Open **Inbox**, select the PR and inspect **Review changes**. **Refresh GitHub** loads current checks and the revision. **Approve and mark ready** records who approved the head and base commits locally and removes draft status. It does not submit a GitHub review. Required repository reviews still apply.
2. Refresh after checks finish. **Squash and merge** requires a separate confirmation, a matching head, an approved base, passing checks, a clean GitHub merge state and a repository that allows squash merges. It may trigger the repository's deployment pipeline. A changed head blocks delivery of the original patch. A changed base requires fresh approval.
3. Refresh again after deployment. Tiny Dept. checks GitHub for a successful production deployment of the merge commit. For external hosting, verify the deployed revision independently and use **Confirm production release** with a release link or log. A merge alone does not establish deployment.
4. Use **Outcome and follow-up** to record observed results and draft a new triage task linked to the PR and release commit. Include timing and supporting data when evaluating adoption or conversion.

For optional HTML checks, the runner owner can create a file at `$FOUNDRY_HOME/checks/<factory-id>.json` (default home `~/.foundry`). Keep this directory outside project checkouts, writable only by the owner. Each destination is a trusted HTTPS URL fetched directly by the runner without credentials or redirects. The example scopes checks to one run. Omit `run` for a per-factory plan.

```json
{
  "run": "11111111-1111-4111-8111-111111111111",
  "checks": [
    {"url":"https://example.org/","name":"Named search button","tag":"button","attributes":{"aria-label":"Search"},"count":1}
  ]
}
```

Use **Capture baseline** while the PR is open. After confirming deployment, choose **Check production and record outcome**. The checker compares the number of matching HTML expectations against that baseline and logs each observation. The check definition must stay unchanged. Network failures do not count as regressions. These checks inspect server-rendered HTML only. Use separate browser, assistive technology and analytics checks for behavior and user impact.

### Blueprint

Each factory has 1–24 stages arranged in ordered groups. Choose **Build your own → Build team** during folder setup to design a pipeline, or pick a starting blueprint. **Blueprint library** lets you preview and append a team to a configured factory. Use **Blueprint → Add agent** or click a stage to set the name, instructions, model, CLI, edit access, approval and whether it can be skipped. Move stages with the up and down controls. One enabled stage must remain required. **Skip optional stages** skips optional stages except those protected by a matching approval rule. Removing a stage detaches its skill and tool assignments. Renaming a stage in the editor preserves those assignments.

**Parallel stages.** Open a stage after the first one and enable **Run in parallel with**. That stage joins the previous group. For example, use Plan → Frontend + Backend → Review. Set `parallel: true` on Backend in YAML. A group can have up to four stages. Arrows swap the agents occupying two execution slots. Optional and disabled stages are filtered after grouping. A single enabled stage in a group runs normally.

Every sibling starts with the same checkout and prior outputs. Siblings cannot depend on one another's edits. Tiny Dept. validates patches together in blueprint order in a temporary checkout, then applies the combined result. Give parallel writers distinct files. On failure, Tiny Dept. cancels siblings and discards unmerged edits. Tool side effects and model usage can persist. Retrying repeats the group. A gate on any active member pauses once for the combined result. Activity records individual starts, completions and the join. The next group receives outputs in blueprint order.

Editing stages must leave a nonempty cumulative patch relative to the starting commit. Read-only pipelines can complete without a patch. At an approval, requesting changes returns to the latest group with an active editing stage, or repeats the current group when no edit has run. Scorers run after the last active stage. The first active editing agent, or the first active agent for read-only work, is the primary agent used for benchmarks.

**Blueprint → Definition** imports and exports Tiny Dept. YAML. Each agent has a unique `stage` name and flags `write`, `optional`, `enabled`, `parallel` and `gate`. The server upgrades older five-agent definitions. Each run snapshots its blueprint when queued. Editing the blueprint does not relabel earlier runs. Connection credentials stay outside the exported definition. Remap MCP server IDs when moving between workspaces.

### Skills and MCP

- In **Skills**, add instructions or import a Markdown file. The importer reads the optional front matter name and up to 6,000 characters of Markdown. Review the content and select one or more stages, then save. Imported skills start unassigned. Script files, plugin permissions, and external resources are never auto-installed.
- In **Git MCP**, assign revision, change list or whitespace checks to stages. During execution these tools read the agent's current tracked files. Untracked additions appear once staged.
- In **MCP servers → Add server**, register a Streamable HTTP URL (HTTPS or loopback HTTP) or an absolute stdio executable with one argument per line. Only the owner can approve an endpoint for the workspace. Review the entire command, destination, credential reference and available tools. HTTP requests originate on the runner, so loopback points to the runner. Approve only endpoints whose authority may be shared across the workspace.
- In isolated workspaces, stdio runs offline in its own short-lived container without any CLI volume or checkout. Install the tool in the worker image and provide its in-container executable path. In local Personal mode stdio runs as the host user. Reference a `FOUNDRY_MCP_…` variable for bearer authentication or a stdio `MCP_TOKEN`. Never paste tokens into the form.
- **Discover tools** lists schemas. Pick a tool, assign stages, choose **Tool access** and save. **Before stage** uses the specified JSON arguments once and supplies the text to the prompt. This remains the default for existing bindings. **During stage** (`mode: agent`) lets Claude Code or Codex decide whether and when to call the tool, supplying its own inputs. These calls run without a separate confirmation. Grant only appropriate capabilities.
- Tiny Dept. creates a temporary MCP endpoint per agent with only the selected tools. Server approval and workspace membership of the endpoint are rechecked for each call. A binding exposes one tool under a generated name. Each call starts a fresh upstream connection. A stage allows 32 agent calls, 8 KiB of JSON arguments per call, a 20 second upstream deadline and 12,000 text characters per result. Stateful connections and interactive OAuth flows are unsupported. A removed server stops future calls. Remove stale bindings before saving. Activity logs tool names and outcomes. Agent responses can include private tool data.

### Runs and activity

- **New run → Advanced options → Queue multiple tasks** takes one independent task per line, up to 12. The default is two active runs per factory. Each starts from the current committed HEAD when its first stage starts. Update the source clone yourself when you want newer GitHub changes. For dependent changes apply the first patch before starting the next task.
- **Activity** lists up to 500 recent events. Filter by run for the full history, select an event to inspect its run, or export the filtered rows as JSON. Times are Unix milliseconds. Logs may contain private prompts, file names, commands and commit IDs. Protect exports and the runner data directory. The local history is editable by the machine owner.
- **Activity → Verified** shows Claude initialization events. Tiny Dept. preflights the CLI login, strips API credentials from the child environment and requires the stream to report `apiKeySource` equal to `none` before accepting a response. This checks credential selection. Extra usage and subscription limits remain account settings. See [Anthropic’s guidance for print mode](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan).

New working trees omit tracked `.env` and `.env.*` files using Git skip-worktree. They remain in Git history. Keep secrets out of Git and only connect trusted repositories.

## CLI accounts

The project owner can [install missing tools and sign in](../setup.md#install-and-sign-in) from the wizard or **CLI sign-ins**. Tiny Dept. checks for existing tools first. Wizard installs are private to Tiny Dept. and leave the system PATH unchanged. Check the installed versions in the dialog. **New run → Check sign-ins** keeps the draft task while you sign in. **Check again** refreshes a login completed independently.

- **Codex** uses `codex login --device-auth`. Enable device authorization in your ChatGPT security settings if needed. Enter the displayed code only on OpenAI’s site, and only for a login you initiated.
- **Claude Code** uses `claude auth login --claudeai`. Approve access on Claude’s site. If Claude displays a one-time code, paste it in the dashboard’s masked field. The runner passes it to the waiting CLI over stdin. Tiny Dept. does not persist the code or log the prompt in Activity. Do not enter an API key or a long-lived token.
- **GitHub** uses GitHub CLI on the host. Choose **Connect GitHub** on the Project step and approve the device code on GitHub.com. Tiny Dept. verifies the username with `gh api`. On a managed server, a new GitHub login uses the service’s private GitHub directory. Without a keyring, GitHub CLI may save a plaintext token there. Check repository permissions separately.
- Pending sign-ins expire after 15 minutes. Closing the dialog cancels the pending process. An approved login remains in the CLI profile. Anyone authorized to run jobs in the workspace can use that account’s quota. Keep personal plans in private workspaces. Review [Anthropic’s hosting and credential terms](https://code.claude.com/docs/en/legal-and-compliance) before offering Claude Code to other users.

| CLI | Sign in on the runner | Verify locally | Execution path tested |
| --- | --- | --- | --- |
| Codex | `codex login` with ChatGPT | `codex login status` | 0.172.0, `codex exec --ignore-user-config --ephemeral --json` |
| Claude Code | `claude auth login` with Claude.ai | `claude auth status` | 2.1.348, `claude --print --restricted --safe-mode --strict-mcp-config --output-format stream-json` |

- No model API key is required. The runner checks the selected account before each stage and judge, and passes a limited environment to the CLI. The CLI stores its own session credentials. The runner does not forward model API key variables. A missing CLI or unsupported sign-in stops that call. A failed judge records a scoring error. There is no automatic switch to paid API credentials or another provider.
- **Settings → Default CLI** changes every stage and scorer for future runs. **Agents** and **Scorers** allow separate choices. **New run** can override both for one run. Models reset when switching providers. An empty model selects the CLI default. The YAML field is `cli: codex` or `cli: claude` per agent and scorer. Older definitions default to Codex.
- The [model picker](../design.md#choose-a-model-for-one-stage) saves the selected ID or alias in `model`. Choose **Custom model ID** for a model missing from the list. IDs can contain up to 90 letters, digits, underscores, dots and hyphens and must start with a letter, digit or underscore. A valid ID still requires provider access.
- Claude Code receives file search and read tools and, on editing stages, Edit and Write. This integration disables shell commands for Claude Code. Enable required verification to run the team test command in offline Docker. Use Codex if the editor needs a shell during implementation. Claude review and scoring receive up to 80,000 characters of staged diff as context. For a stage with dynamic tools, Claude uses restricted mode, strict explicit MCP configuration, no settings sources and disabled hooks in place of safe mode, which disables MCP. Local Codex uses the read-only or workspace-write sandbox. Containerized Codex uses the Docker sandbox and the CLI's `danger-full-access` mode inside it because nested bubblewrap cannot create namespaces with the default Docker restrictions. The CLI can access its own workspace's profile. Never run that option directly on the host.
- Use a separate OS account, runner process and data directory per subscription owner. Sign-in on your laptop does not authenticate a different server. The OS keychain or credential backend must be available to the runner. Tiny Dept. accounts control dashboard access and cannot select a different person's credentials. Do not route multiple customers through one personal plan.
- Real runs send task and repository context to the selected provider and consume usage. A sign-in check cannot confirm remaining quota or provider billing. Tiny Dept. estimates based on token rates are independent of actual charges. See [OpenAI authentication](https://developers.openai.com/codex/auth/) and [Anthropic authentication and credential use](https://code.claude.com/docs/en/legal-and-compliance).

## Operators and deployment

For a managed Linux project, start with [self-hosting](../self-hosting.md). For a new service, use `npx tinydept deploy --native --pair` on a dedicated owner account or `npx tinydept deploy --pair` for shared Docker workers. [Pair the owner’s browser](../self-hosting.md#pair-your-browser) and [install and sign in to the tools](../self-hosting.md#install-your-first-coding-tool) there. The server stores a salted scrypt verifier for a passphrase. Legacy keys retain their existing format. The following manual settings cover standalone installations.

By default the server binds only to loopback with a local administrator. All processes on the host with access to that port can use the local API. Do not forward the default server to a network or run it on a shared machine without authentication.

To provision accounts from a file, run `npm run key -- "Name" operator default`. Supply one or more workspace IDs after the role. The Personal workspace ID is `default`. Other IDs appear in the URL when switching workspaces. Save only the returned account records in a JSON array in an owner-readable file. Set `FOUNDRY_ACCOUNTS` to its absolute path and restart. File-based accounts supersede the local owner key. Workspace keys issued in the dashboard continue to work. An admin account without workspace IDs grants full runner ownership. Unscoped operators and viewers are limited to Personal. Removing a file account takes effect after restart. A data directory that used an accounts file will refuse anonymous startup if that file is later omitted. Sessions use eight-hour HttpOnly cookies.

| Role | Permissions |
| --- | --- |
| Viewer | Read configurations, tasks, logs, evaluations and patches in assigned workspaces |
| Operator | Viewer access plus start, replay, cancel, revise and approve jobs |
| Workspace admin | Operator access plus configure pipelines, reuse assigned repositories, manage keys and automations, request servers and bind approved tools |
| Runner owner | All workspaces, new repositories, server approval, publishing and workspace creation |

For a TLS reverse proxy, set `FOUNDRY_ORIGIN` to the exact HTTPS origin without a trailing slash, enable accounts, and preserve the original Host header. Use a private network and rate limit requests at the proxy. Production mode requires an accounts file for custom origins. Keep the runner on a dedicated, low-privilege machine or VM. Execution uses the selected workspace profile on that runner. Limit execution permissions to the account owner for personal subscriptions. This is a single trust domain. Do not accept hostile repositories, tasks or tenants.

| Variable | Purpose |
| --- | --- |
| PORT | Loopback listener, default 4173 |
| FOUNDRY_HOME | Standalone server data directory, default `~/.foundry`. The project launcher sets this to `.tinydept/.local/`. |
| FOUNDRY_UPDATE_CHECK | Set to `0` to disable server update checks. This does not disable npm downloads by npx. |
| FOUNDRY_PREVIEW_IMAGE | Local offline preview image. Defaults to `node:24-bookworm-slim`. |
| FOUNDRY_WORKER_IMAGE | Optional operator-built Docker image with the Tiny Dept. entry script and approved tools |
| FOUNDRY_CODEX | Absolute CLI path when codex is outside PATH |
| FOUNDRY_CLAUDE | Absolute CLI path when claude is outside PATH |
| FOUNDRY_ACCOUNTS | Optional JSON accounts file |
| FOUNDRY_ORIGIN | Optional HTTPS origin behind a proxy |
| FOUNDRY_HOOK_* | Named provider signing secrets |
| FOUNDRY_TEST_IMAGE | Local Docker image for required tests. Defaults to the preview image. Include needed dependencies before starting a run. |
| FOUNDRY_MCP_* | Optional connection credentials |

### Intake

In local projects, open **Settings → Integrations** to [connect GitHub, Linear, Jira Cloud or Slack](../integrations.md). Choose the sources and conditions in **Automations**, preview matches, and check delivery history. Source comments, status transitions and Slack merge notifications are optional. Existing signed webhooks, schedules and GitHub polling keep working.

Open **Automations → Setup guide** for [step-by-step instructions for all triggers](../automations.md). The guide explains which ones queue work immediately, how to test delivery, and how to pause or remove a trigger.

For a local project with a GitHub.com origin, choose **Automations → New automation → GitHub issues · Local polling**. Tiny Dept. uses your signed-in GitHub CLI to check the connected repository while `npx tinydept` runs. Choose a 1, 5, 15 or 60 minute interval or select **Check now**. Choose **All issues** or [**Specific labels**](../automations.md#choose-github-labels) to send only issues matching any selected label. Adding a selected label to an older open issue works too. Each request waits in **Inbox → Approvals**. No tunnel or signing secret is needed. See [GitHub issue polling](../setup.md#bring-new-github-issues-into-the-inbox).

Use **Automations** to create a schedule, authenticated prompt webhook or a signed provider webhook. For prompt webhooks, copy the curl example after saving. Keep the bearer secret private. Send JSON containing a `prompt` string and optionally an `Idempotency-Key` header. This trusted endpoint starts jobs directly.

Set a unique provider signing secret in an environment variable such as `FOUNDRY_HOOK_ISSUES` before starting Tiny Dept. Enter the variable name and scope in the provider form. Expose only the specific POST path shown by that form to the provider through a TLS proxy. Preserve the raw JSON body and signature headers. Signed external events always pause before execution. Review untrusted text carefully. This is inbound intake only.

| Provider | Accepted event | Scope | Reference |
| --- | --- | --- | --- |
| GitHub | Issue opened | owner/repository | [Delivery signatures](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries) |
| Linear | Issue created | Team ID | [Webhook setup](https://linear.app/developers/webhooks) |
| Slack | App mention | Channel ID | [Request signatures](https://docs.slack.dev/authentication/verifying-requests-from-slack) |

### Storage and recovery

- One SQLite database keeps factory and run records. For the standalone team server, separate Git clones under the jobs directory contain only committed input at the time a job starts. Source working files are left alone. Each stage starts a new CLI process with previous outputs as context. Each stage independently declares write access. New workspace jobs live under `workspaces/<id>/jobs`. CLI sandboxing and separate clones do not provide VM isolation.
- Keep the process running under a service manager for scheduled work. A factory has one to four execution slots and a queue limit of 50 at submission. Schedules run at hour intervals and catch up once after downtime. Each model call times out after 30 minutes. New local project runs resume from a safe group checkpoint when the runner restarts. The active group can run again. Standalone team jobs, older runs and interruptions during actions that may have changed external state need manual review. Check for orphaned workers after a hard system failure.
- Stop the process before backing up the entire data directory. Retain both database and jobs for patch delivery and replay. Restore them together at the same location. Monitor disk and memory usage. There is no automatic retention policy. Diffs are limited to 10 MiB. Treat stored prompts, logs, patches and bearer tokens as sensitive. Restrict file permissions, use encrypted storage, and keep secrets outside prompts and source files.

## Verification

From a clean source checkout, build the dashboard before running the CLI tests. The final four commands require Docker.

```sh
npm ci
npm run build
npm test
npx playwright install chromium
npm run test:browser
npm run test:integrations
docker pull node:24-bookworm-slim
npm run worker:build
npm run test:verification
npm run test:isolated
```

On a disposable Linux server with no Docker, install the [native preview tools](../verification.md#native-previews-without-docker) and Python 3, then run the native checks as a non-root user. The optional `--packages` flag on the first command exercises public dependency installs with npm, pnpm, Yarn Classic, Bun and Composer, plus real Vite and Next.js previews. Install those system tools before using the flag.

```sh
node test/native-preview.integration.mjs
node test/verification.integration.mjs --native
```

For a guide-only change, run `npm run test:docs` after installing dependencies and Chromium. It checks links, opens the guide at desktop and phone widths and follows the [practice run](../quickstart.md) through patch application. The full browser suite includes the guide and tutorial. The unit suite includes the static documentation checks.

Browser previews require a working browser sandbox. On Linux hosts that restrict unprivileged user namespaces, install a sandboxed system Chrome and run `npx playwright install ffmpeg` from the source checkout. Check that the runner user can launch Chrome with its sandbox enabled.

The integration suite uses real temporary Git repositories and SQLite, deterministic Codex and Claude Code protocol fixtures, and a local bare Git remote with a substitute GitHub CLI. Git test transport is restricted to local files. Browser tests run a separate production build with temporary data. The tests do not use live model accounts, send provider events or open real pull requests.

The verification suite uses a disposable project and simulated CLI responses to test malformed output, process termination, subscription cooldowns, failed tests, rework, approval enforcement and browser assertions. It runs real tests and browser previews in Docker.

The Docker suite starts two isolated workers, tests profile separation, attempts to modify read-only files and checks denied network destinations. A separate test image substitutes a deterministic coding CLI to exercise parallel execution, MCP, reviews, replay and patch handling. Production workers use the official CLIs.

### Optional live verification

Run `npm run test:live-tools` for a parallel Claude Code and Codex run against a disposable local repository with an explicit MCP tool. It checks both agents received their own results, their time intervals overlapped, and Claude reported no API key. This consumes both host subscriptions and leaves team profiles untouched.

Run `npm run test:live -- claude codex` to exercise both real sign-ins or specify just one CLI. This consumes real plan usage. The script starts a temporary server without provider API keys. For each CLI it creates an isolated Git fixture, requests a one-line change, checks the patch and file contents, approves only that test change, verifies the final response, and confirms that the original checkout is clean. It has no Git remote and creates no PR. This test is separate from CI.

## Compatibility boundary

Warp's [workflow](https://docs.warp.dev/factories/how-factories-work/), [blueprints](https://docs.warp.dev/factories/blueprints/) and [dashboard](https://docs.warp.dev/factories/factory-dashboard/) informed the workflow. Tiny Dept. uses its own YAML and configurable pipelines with parallel groups. Warp definitions cannot be imported directly. This implementation does not include Warp-hosted compute, arbitrary workflow graphs, automatic routing of a single job across repositories, hosted MCP or OAuth delegation, automatic skill PRs or distributed scheduling. The team dashboard can manage multiple repositories. Connected project dashboards support [two-way GitHub and Linear conversations](../integrations.md). Validate the real model, Git host, proxy and provider setup in a dedicated staging environment before operating it for a team.
