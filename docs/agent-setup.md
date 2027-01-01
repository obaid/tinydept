# Set up Tiny Dept. with your agent

Use these prompts for [personal, noncommercial projects](license.md).

Open Claude Code, Codex or another terminal agent in the project you want to work on. Copy one prompt into the chat. You can use it as written. Choose **Local** for one project on this computer, **VPS** for an always-on project, or **Team** for a separate dashboard across repositories. For **one task across multiple repos**, use Local or VPS, then [assign access in Knowledge](design.md#connect-repositories-and-knowledge). For another workflow in the same repo, stay in your existing dashboard and [add a factory](team.md#add-a-factory-to-an-existing-project).

## Local setup

Use a trusted checkout on macOS or Linux. The agent can start the dashboard and check its connection. You choose the account and permissions.

```text
Set up Tiny Dept. locally for this Git project.
Check https://tinydept.dev/docs/license.md before setup.
Tiny Dept. is for personal, noncommercial use only.
Use https://tinydept.dev/docs/setup.md for guidance.

Check the trusted repo, branch, commit and local edits.
Check macOS or Linux, Node 24+, npm, Git and tar.
Run npx tinydept doctor. Leave missing coding tools
and GitHub CLI for me to install in the wizard.
Confirm the target path, especially in a worktree.
Ask before installing tools, initializing Git, migrating
.factory or changing any existing settings.

Run npx tinydept --no-open in a persistent terminal.
Reuse a running dashboard. Give me its loopback URL.
For new setup, guide me through Local, CLI sign-in,
Factory loop, both approvals and Patch only.
Flag missing native or Docker test requirements.
I'll sign in privately. Never ask for secrets.
If one task spans repos, read https://tinydept.dev/docs/design.md
and propose stage permissions and sources. Leave the grants to me.

After I finish, run npx tinydept status and
npx tinydept doctor in the same project.
Report the URL, branch, provider readiness, blockers
and how to reopen it. Don't commit, start tasks,
enable triggers or publish.
```

**When the dashboard opens**, check the project folder. Use **Connect GitHub** for repository access if needed. In **Agents**, [install and sign in](setup.md#install-and-sign-in) to the coding provider yourself. Follow [the five setup screens](setup.md#walk-through-setup). If the dashboard is already configured, check **Agents** and leave your saved blueprint in place. Tell your agent when you're done.

## VPS setup

Use an existing Linux server. Your agent can work over SSH from your laptop or from a session on the VPS. Give it the SSH alias and project path if needed. If it cannot access the server, ask it to give you the commands to run there.

```text
Install Tiny Dept. on my existing Linux VPS for this project.
Check https://tinydept.dev/docs/license.md before setup.
Tiny Dept. is for personal, noncommercial use only.
Read https://tinydept.dev/docs/self-hosting.md first.
Ask for the SSH alias, repo and path if missing. Use my
authorized non-root SSH connection. Check the remote Git
checkout and commit, Node 24+, npm, tar and systemd user
services. Ask before privileged changes or spending.
Keep ports private. Never request credentials or copy sessions.

Run npx tinydept deploy list. Preserve any existing service,
owner and project data. Use Tiny Dept. 0.8.1 or later.
For a new service, confirm the execution mode with me.
For one owner on a dedicated account and fresh checkout,
explain host file access and disabled team keys, then use
npx tinydept deploy --native --check and, once ready,
npx tinydept deploy --native --pair. Skip Docker.
For trusted native projects, ask before installing preview tools
or enabling native checks. Follow the native preview guide at
https://tinydept.dev/docs/verification#native-previews-without-docker.
For shared workers, check Docker, run npx tinydept deploy --check
and resolve blockers before npx tinydept deploy --pair.
Leave missing coding CLIs and GitHub CLI for me to install
in the wizard. Never fall back to printing secrets.

Set up a private SSH tunnel with matching loopback ports
or use my configured protected HTTPS origin. Send me the
/pair link. Wait for the pairing code I give you directly
from that page. Never take a code from a log, file or ticket.
Validate ten hex characters, ignoring the middle dash.
Run npx tinydept deploy approve CODE on the VPS with that code.
Leave the browser to me for passphrase and provider sign-in.
Never watch, record or read those forms.
For a task spanning repos, check the paths on the VPS with me.
Read https://tinydept.dev/docs/design.md and propose which
stages need each repo. Leave permissions and sources to me.

After I finish, run npx tinydept deploy status,
npx tinydept doctor and npx tinydept status on the VPS.
Report readiness, blockers and how to reconnect.
Don't start tasks, enable triggers or publish.
```

**Your part takes place in your browser.** Open the agent’s `/pair` link. Choose **Get pairing code** and send just that short code to your agent in the same private conversation. Keep the tab open. After approval, enter and confirm a new passphrase privately. Save it in your password manager. [Connect GitHub and your coding providers](setup.md#install-and-sign-in) in setup and tell the agent you're done. Never send your passphrase, SSH key, access key or provider codes to the agent.

[See the pairing steps](self-hosting.md#pair-your-browser) if the code expires. Already have an owner key? You can keep it or [switch to a passphrase](self-hosting.md#change-your-owner-passphrase) after signing in.

## Team setup

Use this on the machine holding the repositories. The team dashboard has its own history. [Compare the three modes](team.md#choose-where-to-run) before switching.

```text
Help me start a Tiny Dept. team dashboard on this machine.
Check https://tinydept.dev/docs/license.md before setup.
Tiny Dept. is for personal, noncommercial use only.
Read https://tinydept.dev/docs/team.md first. Confirm that
I want a separate dashboard for independent projects.
If I need one factory to work across multiple repositories,
show me Knowledge in the project dashboard instead.
Read https://tinydept.dev/docs/design.md and propose stage
permissions for my review. Leave the grants to me.
For a team server, ask which local repositories to include.

Check macOS or Linux, Node 24+, npm, Git, tar and the
committed revision of each trusted checkout. Check for an
existing team server and its data directory. Preserve it.
Check that npx tinydept --help lists the team command.
Ask before installing software or changing any settings.

For a new server, run npx tinydept team --no-open in a
persistent terminal. Give me its loopback URL and the
verified repository paths. Guide me through New factory
and All factories. Keep ports private. Let me enter
credentials, enable sign-in and issue keys privately.

If sharing, explain Docker requirements and the switch
to isolated CLI sign-ins. Do not read keys, start tasks,
enable automations, migrate data or publish anything.
```

Open **All factories** to check the names, queues and access. Sign in to the provider for each workspace before requesting work. The project status commands below apply to Local and VPS setup.

## Check the result

| Check | What the agent should report |
| --- | --- |
| Project | The intended Git root, branch or revision and any local edits. Runs use committed files. |
| Dashboard | The actual URL from the launcher or service. A fresh local terminal must stay open. The managed service survives closing SSH. |
| Setup | `npx tinydept status` prints the factory name and URL. `No runs yet.` is a successful check. `Finish setup` means onboarding is still open. |
| Agents | Each provider assigned to a stage is connected in **Agents**. A laptop sign-in cannot verify a Docker account. |
| Checks | Call out missing [native or Docker test and browser tools](verification.md) separately. A working dashboard alone does not prove a patch can pass review. |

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
