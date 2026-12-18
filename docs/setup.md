# Set up a project

Start in a Git project you trust. Your first milestone is a dashboard that points at the right repository and shows a connected coding account. You can get there without opening a pull request.

## Prepare your machine

Use macOS or Linux with Git, tar, Node.js 24 and npm. For local runs, install Claude Code or Codex. For GitHub delivery, sign in with the GitHub CLI and check that you can push to the intended repository. Docker is optional for local coding and required for isolated agents and browser previews.

This build is private. If someone has already linked the command on your machine, skip to the next section. Otherwise, in the **Foundry source folder**, run these commands once for your Node installation.

```sh
npm ci
npm run build
npm link
```

For Docker agents, start Docker and run `npm run worker:build` in that same source folder. The worker image and the [preview image](verification.md) serve different purposes.

## Start from the project

In a new terminal, open the project you want the agents to change. Check the branch and local edits. Commit the work you want the agents to see before starting a run.

```sh
git status --short --branch
npx --offline dev-factory doctor
npx --offline dev-factory
```

The launcher finds the Git root, prints the dashboard address and opens it. If your folder has no commit, complete the initial Git step before starting work. Keep the terminal running. You can close the browser and return to the printed address.

## Walk through setup

1. **Project** — Check the folder, branch, GitHub repository and account. Stop if the repository points to the wrong organization.
2. **Agents** — Choose **Local** to use your machine’s CLI sessions or **Docker** for separate profiles. Open **CLI sign-ins** and finish the provider's sign-in. Check the account shown beside each provider you intend to use. Docker needs its own sign-in even if local sign-in works.
3. **Pipeline** — Choose **Factory loop** for the guided example. **Code change** is a shorter starting point. **Build your own** starts with one read-only stage. If the project already has a shared loop, review its settings instead.
4. **Capabilities** — Include project instructions and skills you recognize. Start with only the tools the job needs. You can add integrations later.
5. **Permissions** — For a first run, keep review after Spec and verification enabled. Choose patch-only delivery while learning, or allow draft pull requests with confirmation if you plan to test [merge dependencies](dependencies.md). Select **Open dashboard**.

Check **Agents** to confirm who plans, edits and reviews. Each provider uses its own signed-in account. Subscription limits and extra usage settings still apply. Keep credentials out of tasks, files and instructions.

## Know what stays local

Foundry creates `.factory/` at the project root. Review `.factory/factory.yaml` and `.factory/.gitignore` before sharing them with Git. The YAML holds the team's settings, including skill text and tool assignments. Dashboard changes update it. Restart the runner after editing it by hand.

Keep `.factory/.local/` private. It contains the local run history, attachments and working state. A teammate cloning the project gets the committed blueprint and completes their own setup. Cloning does not share your Inbox, account or live queue.

Ready to try it? [Create a small first run](first-run.md).
