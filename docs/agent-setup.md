# Set up Tiny Dept. with your agent

Open Claude Code, Codex or another terminal agent in the project you want to work on. Copy one prompt into the chat. You can use it as written. Choose **Local** for a dashboard on this computer or **VPS** to keep work running after you close your laptop.

## Local setup

Use a trusted checkout on macOS or Linux. The agent can start the dashboard and check its connection. You choose the account and permissions.

```text
Set up Tiny Dept. locally for this Git project.
Use https://tinydept.dev/docs/setup.md for guidance.

Check the trusted repo, branch, commit and local edits.
Check macOS or Linux, Node 24+, npm, Git and tar.
Find Claude Code or Codex. Run npx tinydept doctor.
Confirm the target path, especially in a worktree.
Ask before installing tools, initializing Git, migrating
.factory or changing any existing settings.

Run npx tinydept --no-open in a persistent terminal.
Reuse a running dashboard. Give me its loopback URL.
For new setup, guide me through Local, CLI sign-in,
Factory loop, both approvals and Patch only.
Flag missing Docker test requirements.
I'll sign in privately. Never ask for secrets.

After I finish, run npx tinydept status and
npx tinydept doctor in the same project.
Report the URL, branch, provider readiness, blockers
and how to reopen it. Don't commit, start tasks,
enable triggers or publish.
```

**When the dashboard opens**, check the project folder. In **Agents → CLI sign-ins**, complete the provider login yourself. Follow [the five setup screens](setup.md#walk-through-setup). If the dashboard is already configured, check **Agents** and leave your saved blueprint in place. Tell your agent when you're done.

## VPS setup

Use an existing Linux server. Your agent can work over SSH from your laptop or from a session on the VPS. Give it the SSH alias and project path if needed. If it cannot access the server, ask it to give you the commands to run there.

```text
Set up Tiny Dept. on my existing Linux VPS.
Read https://tinydept.dev/docs/self-hosting.md first.

Ask for the SSH target, repository and path if missing.
Use authorized non-root SSH. Verify the remote repo,
branch and commit. Check Node 24+, npm, Git, tar,
Docker and systemd user services on the server.
Run npx tinydept deploy list. Reuse an existing service.
Ask before installing tools or changing permissions,
data or services. Keep ports private. Never provision
a server, request secrets or copy laptop sessions.

For a new service, run npx tinydept deploy --check
in the server repo. Resolve blockers. Give me the
remote path and have me run npx tinydept deploy
in my private SSH terminal. It prints a one-time code.
Give me the laptop SSH tunnel command using matching
loopback ports and the dashboard URL. Guide me through
owner claim, provider sign-in inside Docker, Factory
loop, both approvals and Patch only.

After I finish, run npx tinydept deploy status,
npx tinydept doctor and npx tinydept status on the VPS.
Report readiness, blockers and how to reconnect.
Don't start tasks, enable triggers or publish.
```

**When the agent pauses**, run the installer in your own SSH terminal outside the agent session. Keep its output private. [Connect over SSH](self-hosting.md#connect-over-ssh) from a second terminal on your laptop. Enter the one-time code in **Access key** within 20 minutes and save the new owner key in your password manager. Finish provider sign-in in **Agents → CLI sign-ins**. Tell the agent you're done without sending either key. An already claimed service uses your saved key.

## Check the result

| Check | What the agent should report |
| --- | --- |
| Project | The intended Git root, branch or revision and any local edits. Runs use committed files. |
| Dashboard | The actual URL from the launcher or service. A fresh local terminal must stay open. The managed service survives closing SSH. |
| Setup | `npx tinydept status` prints the factory name and URL. `No runs yet.` is a successful check. `Finish setup` means onboarding is still open. |
| Agents | Each provider assigned to a stage is connected in **Agents**. A laptop sign-in cannot verify a Docker account. |
| Checks | Call out missing [Docker tests or browser tools](verification.md) separately. A working dashboard alone does not prove a patch can pass review. |

Already have a `.tinydept/` or `.factory/` folder? [Check the existing project](setup.md#upgrade-an-existing-project) before changing anything. If the path or account is wrong, stop and check [troubleshooting](troubleshooting.md). When ready, choose [your first task](first-run.md) or [connect the project MCP server](setup.md#connect-claude-code-or-codex-to-this-factory) so your agent can read run status.

## Give an agent more context

Use [the topic index](https://tinydept.dev/llms.txt) to find a single chapter or [the complete guide](https://tinydept.dev/llms-full.txt) for a tool that accepts one document. Both are plain text. The public guide tracks the latest release. For a different installed version, use **Copy Markdown** in its dashboard guide and check the installed launcher's `--help` output.

For a follow-up, paste this into the same conversation.

```text
Check my Tiny Dept. setup without making changes. Use the installed
version's guide or find the relevant chapter at https://tinydept.dev/llms.txt.
Tell me what you verified, what still needs my input and one small
first task suited to this repository. Include an acceptance test.
Leave the task unqueued and omit secrets and private run details.
```
