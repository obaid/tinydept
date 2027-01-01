# Self-host Tiny Dept. on a VPS

You can rent a VPS for a [personal, noncommercial project](license.md). Running a factory for a business or offering Tiny Dept. as a service requires separate written permission.

Set up Tiny Dept. **on the server, inside a new Git checkout**. Choose native agents for personal use or Docker workers for a shared server. Both modes require dashboard sign-in and support private browser pairing. The Linux service keeps working after you close your laptop. It uses the server’s checkout and accounts.

**No Claude Code, Codex or GitHub CLI on the VPS?** You can set up the server with just SSH, a working systemd user session, Node.js 24 with npm, Git, tar and a trusted checkout. [Choose native agents](#native-agents-for-one-owner) for a personal VPS without Docker. After pairing, [install a coding tool in the browser](#install-your-first-coding-tool). One provider is enough for the whole pipeline.

[Copy the VPS setup prompt](agent-setup.md#vps-setup) to have an agent install the service, set up the connection and approve your browser. Use a trusted agent and server. Anyone with the deployment account’s SSH access can administer the service.

**Multiple workflows in this repo?** Use [All factories → New factory](team.md#add-a-factory-to-an-existing-project) on the existing service. Each factory uses the same checkout and server accounts. Choose Docker to share that project and [delegate reviews](review.md#delegate-a-review).

**Several repos?** Compare the [standalone team dashboard](team.md#choose-where-to-run). It uses separate storage and does not collect running VPS services.

## Prepare the server

1. Start with a dedicated Linux VPS with systemd, SSH key access, a non-root account and room for Git worktrees, tools, logs and any recordings or Docker images. Start with one active run on smaller machines. A single Docker worker can use up to 3 GB of RAM and two CPUs. Parallel stages need additional capacity.
2. Restrict SSH to trusted clients in the provider firewall. Leave the dashboard and preview ports closed. Keep your first SSH session open while testing access from a second terminal.
3. Connect to that account. Install [Node.js 24 with npm](https://nodejs.org/en/download), Git and tar. Keep the Node installation path stable across reboots. Use a trusted checkout. If the repository is already on the VPS you can install GitHub CLI and sign in from the wizard after pairing. A private clone still needs access before setup.
4. **Docker deployments only.** Install [Docker Engine](https://docs.docker.com/engine/install/) for the same account. On apt-based servers the installer can offer to install the distribution’s Docker package. The service must be able to run Docker after logout. Prefer [rootless Docker](https://docs.docker.com/engine/security/rootless/) where supported, with the local rootless Docker context selected. Membership in the [docker group grants root-level privileges](https://docs.docker.com/engine/install/linux-postinstall/). Tiny Dept. never grants this automatically. If you change group membership, restart the user manager or reboot when safe before continuing.

If the repository is already on the VPS, open that checkout. Otherwise, clone it with your existing Git access first. A private clone needs its own authorization before the wizard can start. You can use an authorized SSH key for the clone and connect GitHub in the wizard later.

From your computer, connect to the VPS. Replace the login, host and project path with yours.

```sh
ssh developer@YOUR_VPS
cd /path/to/YOUR_REPO
node --version
npm --version
git --version
tar --version
git status --short --branch
git log -1 --oneline
```

Check the path, branch and most recent commit. The service needs at least one commit. Only committed files enter a new run.

## Install in the checkout

Run `npx tinydept deploy list` first. For an existing service, [use the upgrade procedure](#update-or-stop-the-service). If this checkout has a local dashboard, wait until it is idle, then stop it. Back up the [project data](maintenance.md) first. A fresh clone with a shared blueprint still needs its own local setup.

## Native agents for one owner

Use Tiny Dept. 0.8.1 or later in a fresh checkout on a dedicated, non-root Linux account. Skip Docker setup. Run the following commands on the server.

```sh
npx tinydept deploy --native --check
npx tinydept deploy --native --pair
```

The first command checks prerequisites. Missing coding CLIs are expected. The second command installs the service and prints a private pairing address. It can ask to enable user lingering so the service runs after logout. [Connect over SSH](#connect-over-ssh), [pair your browser](#pair-your-browser) and choose your passphrase. Then [install your first coding tool](#install-your-first-coding-tool).

Each coding CLI uses its own configuration directory under the private service folder. Check **Settings → Owner access** to change your passphrase. Restarting and upgrading preserve native mode.

Native agents and local MCP servers run with the service account’s file access. Worktrees separate changes but cannot isolate secrets or prevent access to other files. Use trusted code and keep unrelated credentials off this account. Team keys are disabled. Existing Docker services stay isolated. Use a separate checkout and account if you want to change modes.

**Previews and required tests are optional.** From 0.12.1, you can [preview a trusted project without Docker](verification.md#native-previews-without-docker). Setup checks Bubblewrap and the browser tools. Accept installation of missing dependencies or prepare them later. Open **Settings → Previews**, switch on **Enable native previews and tests** and save. To require tests, also set **Require verified changes** under **Run settings**. Check imported blueprints for existing requirements. Tiny Dept. never silently skips a required check.

## Docker workers for shared access

Check Docker and run the installer. Both coding CLIs are bundled with the worker.

```sh
docker version
npx tinydept deploy --check
npx tinydept deploy --pair
```

The check reports prerequisites. Setup can ask for permission to enable user lingering, which keeps your systemd user services running after logout and starts them on boot. It builds the bundled Docker worker with Claude Code and Codex, verifies both binaries and installs a persistent copy of the dashboard outside the npm cache. No host installation of either coding CLI is required.

Docker setup also prepares the default Docker preview image and checks whether sandboxed Chromium can capture a screenshot and video. If Linux libraries are missing, review the installer’s request to install system dependencies. You can finish setup without previews and run `npx tinydept install-browser --install-deps` later as the service user. Run `npx tinydept doctor` in the checkout to check both components.

**With `--pair`**, the installer prints a browser address. No owner secret appears in the terminal. This option requires Tiny Dept. 0.7.2 or later. A first install without `--pair` still prints a private, one-time setup code valid for 20 minutes. Keep that terminal out of chat and recordings. On the sign-in screen, enter the setup code in **Passphrase or access key** and save the generated key privately. It is shown once.

## Connect over SSH

On **your laptop**, open another terminal. Use the SSH username and host for your server. Keep the same port on both ends so the dashboard can verify the browser origin.

```sh
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:4173:127.0.0.1:4173 developer@YOUR_VPS
```

1. Open `http://127.0.0.1:4173/pair` on your laptop for a paired install, or the base address for an existing sign-in. If that port is already used, choose a free one with `deploy --port 4174` during installation and use 4174 in both places and the URL.
2. [Pair your browser](#pair-your-browser) or enter your existing passphrase or key on the sign-in screen. Browser sessions expire after eight hours or on restart.
3. Complete [project setup](setup.md). Select **Connect GitHub** to install GitHub CLI on the server and approve its device code. Skip it for local patches. In **Agents → Install & sign in** or **CLI sign-ins**, [connect your coding accounts](setup.md#install-and-sign-in). Complete the official login in your browser. Coding sessions stay in this service’s native profiles or its Docker volumes. New GitHub logins from the wizard use the service’s private GitHub configuration directory. The CLI may store credentials there in plaintext if no keyring is available. No model API keys are required. If a session expires, reconnect it from Settings.
4. **Shared deployments only.** See [review ownership and delegation](review.md#delegate-a-review) for routing decisions to a workspace key. In **Settings → Team access**, issue a separate viewer, operator or administrator key for each trusted teammate. Viewers can inspect private project data. Operators can start and approve work. Administrators also manage configuration and team keys. Revoke access from the same screen. Only the runner owner manages CLI sign-ins. Anyone who can start work may consume the connected account’s quota. Keep personal subscriptions private.
5. Create a small [first run](first-run.md) and review its events. Connect [GitHub or Linear](integrations.md), then configure [automations](automations.md). Polling needs outbound connectivity. No inbound webhook port is required for polling.
6. Close the SSH tunnel with Ctrl+C. The managed service continues to run. Start the tunnel again whenever you need the dashboard.

## Pair your browser

1. Open the printed `/pair` address over your SSH tunnel or protected HTTPS hostname. On an iPad, use the protected hostname or a tunnel running on the iPad itself. Choose **Get pairing code**.
2. Keep the tab open. Send only the displayed pairing code to your deployment agent in your trusted conversation. If doing it yourself, run the following command in the same project on the VPS. Replace `CODE` with the two groups of five characters on your screen.

   ```sh
   npx tinydept deploy approve CODE
   ```

3. Check that your browser now says **Choose your passphrase**. Enter 15–128 characters twice and choose **Save passphrase**. Use a unique passphrase and save it in your password manager. Never send it to the agent. The browser signs in and opens project setup or the existing dashboard.
4. Ask the agent to run `npx tinydept deploy status`. It should report **Running** and **Owner sign-in · Passphrase**. After project setup, `npx tinydept status` should print your project and URL. A successful sign-in alone does not connect Claude Code or Codex.

Only the server account can approve the code. Never approve a code from a ticket, log or someone else’s screen. Each code is tied to the browser that requested it and expires after at most ten minutes. After approval you have ten minutes to save. A restart clears in-progress approvals. To start over, run `npx tinydept deploy pair` and reload `/pair`. Run `npx tinydept deploy cancel-pair` to close the current window.

## Install your first coding tool

Once the dashboard opens, you can do the rest in your browser. The tools run on the VPS even if you approve sign-in on a laptop or tablet. Signing in to Tiny Dept. establishes ownership. You still approve each provider separately.

1. **Project** — Check the repository. For local patches, skip GitHub. For issues and draft PRs, select **Connect GitHub → Install GitHub CLI → Sign in to GitHub**. Copy the device code, choose **Open GitHub**, approve it and check the username.
2. **Agents** — On a fresh native server, expect **Install needed** beside both tools. Select **Install & sign in**. Choose **Install Claude Code** or **Install Codex**. Tiny Dept. downloads that tool on the server, verifies the checksum and checks the version. Wait for its sign-in button. Docker services already bundle both tools and show **CLI sign-ins**.
3. **Sign in** — For Claude Code, select **Sign in to Claude Code → Open Claude**. Approve with your subscription. If Claude returns a code, paste it into the wizard and select **Continue**. For Codex, choose **Sign in to Codex**, copy the device code and select **Open OpenAI**. Approve with your ChatGPT account. Keep these codes private.
4. **Confirm the account** — Wait for **Signed in**, close the dialog and select that provider under **Primary agent**. Set **Review agents** to **Same as primary**. It is fine for the other tool to say **Install needed**. If a shared pipeline uses both, connect both.
5. **Start factory** — Review the [remaining setup screens](setup.md#walk-through-setup). For a first test, keep approval gates enabled and use **Patch only**. Check **Agents** on the dashboard for the expected account before creating a run.

You can close and reopen the dialog during installation. A private installation does not change your shell’s PATH. A missing `claude` or `codex` command in your SSH shell can be normal. Check the version in Tiny Dept. If you see only **CLI not installed** with no install button, [check the running version and permissions](troubleshooting.md#a-cli-is-missing-or-signed-out).

## Change your owner passphrase

Existing owner keys continue to work after an upgrade. As the signed-in owner, open **Settings → Team access → Set or change passphrase**. Enter your current key or passphrase, then enter the new passphrase twice. Saving replaces your old sign-in and ends other owner sessions. Workspace members keep their own keys.

Lost access? From the owning SSH account, run `npx tinydept deploy pair` in the running project. This opens a ten-minute window for [browser pairing](#pair-your-browser). Replacing the owner credential still requires approving the browser code from the server. Cancelling or abandoning the operation leaves the existing credential active. Review team access after recovery.

## Test a change from your tablet or laptop

Before your first preview, [enable native checks](verification.md#native-previews-without-docker) for a personal Linux server or [prepare Docker previews](verification.md#prepare-the-preview) for a shared server.

1. Open a paused or finished run with a checkout. Under **Run preview**, choose **Live preview**. Operators and admins can use the same dashboard connection over SSH or protected HTTPS. Leave the other ports closed.
2. Choose **Desktop** or **Phone**. Tap controls or swipe to scroll. To type on a tablet, tap a field and type directly. If the on-screen keyboard is hidden, tap the keyboard icon. **Tab**, **Enter** and **Backspace** go to the preview.
3. Choose **Stop preview** when done. A temporary browser on the server sends images to this signed-in session. The copy expires after 15 minutes or 90 seconds without contact. It uses synthetic data and has no access to your dashboard cookies. Avoid entering personal data or credentials.
4. To attach repeatable evidence, run a separate [visual check](verification.md). Interactions in the live copy are temporary. To inspect the primary patch or share the revision, follow [Try the app in the dashboard](verification.md#try-the-app-in-the-dashboard). Only **Advanced · Direct access** needs a separate preview tunnel when working remotely.

## Watch an agent and take control

Use **Walkthrough with Lens** when you want a guided check of the same run. The button uses the name of your enabled, read-only **Verify** agent. **Live preview** opens a separate copy for exploring on your own.

1. Sign in as an operator or admin for the project. In **Runs**, open a completed run or one waiting for review. Check that the app has a [working preview command](verification.md).
2. Choose **Walkthrough with Lens**. Describe one task with a visible result. For example, ask Lens to search for an item, clear the filters and check that the list returns. Keep the pause after two steps enabled and choose **Start session**. Planning and reporting use your configured provider.
3. Use **Copy link** to open the same walkthrough on your iPad. Sign in there too. The URL identifies the session and grants no permissions. For an ordinary pipeline check already in progress, choose **Watch** beside the agent’s name while the check runs.
4. Choose **Start Lens** within five minutes. After the second step, choose **Take control** or **Continue**. If nobody takes over during the five-minute pause, the agent continues. During playback, a takeover waits for the current step to finish.
5. Tap the app to interact. Tap a field and type directly. Use the keyboard icon if your device hides the keyboard. Use disposable data only. The screen, requested check, handoff events and any review notes are saved with the run.
6. Leave the app ready for the next step. Choose **Add note** to include a comment in the report. Tap **Hand back to Lens**. The agent continues the remaining steps in the same browser. A disconnect or a three-minute control timeout also returns control. A session has a twelve-minute overall limit.
7. Open **Walkthroughs** on the run to see recent results and play the recording. Up to six sessions are retained per run. Guided sessions never approve a run. When someone takes control during a pipeline check, Tiny Dept. repeats it in a fresh, agent-only browser for approval evidence.

The shared browser is confined to a preview of the run. There is no server desktop, shared clipboard or public VNC port. Only signed-in operators and admins with project access can watch or control it. Only one connected tab can send input at a time. Use individual accounts. Sign out to revoke your session. Closing just the walkthrough window leaves other watchers connected.

## Use a private HTTPS hostname

The SSH tunnel is sufficient for one owner. For browser access through an existing HTTPS proxy or Cloudflare Tunnel, configure the exact public origin at installation. To change a running installation, stop it first. Replace the example domain with yours.

```sh
npx tinydept deploy --origin https://factory.example.com
```

For a **new** service, include `--native --pair` for a single owner or `--pair` for Docker workers in the install command above. Keep your origin and port unchanged on upgrades.

1. Create an identity policy limited to your team before routing traffic. For Cloudflare, create a [self-hosted Access application](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) and configure your identity provider to require MFA.
2. Route the protected hostname through [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/) or a same-host TLS proxy to `http://127.0.0.1:4173`. Preserve the public Host and browser Origin headers. Forward WebSocket upgrades at `/api/browser/watch` under the same access policy, including the requested subprotocol. Avoid logging cookies and WebSocket headers. Disable caching for dashboard requests. Keep the service port closed externally.
3. Test from a private window. The identity provider should challenge you first, then Tiny Dept. should ask for a passphrase or key. HTTPS mode requires secure cookies and rejects direct localhost requests. Use `deploy --ssh` on a stopped installation to return to SSH access.

Tiny Dept. does not provision DNS, TLS certificates or external identity policies. A tunnel alone does not identify users. Never forward the unauthenticated local dashboard to a network.

## Manage multiple projects

Deploy once per checkout with a distinct port. Each project has a separate service, dashboard, access keys, run history, worker profiles and pipeline. Projects under one Linux account share trust, Docker access and host Git credentials. Use separate machines for mutually untrusted projects.

```sh
cd ../ANOTHER_REPO
npx tinydept deploy --pair --port 4174
npx tinydept deploy list
```

Run the usual [terminal commands](cli.md) or the project MCP server from the checkout on the VPS. They use a private Unix socket owned by the service account. The browser cannot use this socket. Anyone running programs as this Linux user can operate the project. Keep access to the account limited.

## Update or stop the service

Run these commands on the VPS in the same project. Check active work and pending external actions before restarting. Review logs privately. The service journal records sign-ins, rejected logins, sign-outs, owner setup and team key changes. Journal retention depends on the server.

```sh
npx tinydept deploy status
npx tinydept status
npx tinydept deploy logs
npx tinydept deploy restart
```

To upgrade, wait until idle, back up your data and reinstall the current release. The installer keeps the configured port, hostname, team, project state and owner credential. It updates the worker if its definition changed.

```sh
npx tinydept deploy stop
npx tinydept@latest deploy
```

**Stop** disables automatic startup. Use `npx tinydept deploy start` to re-enable the installed service without upgrading. Plain `npx tinydept` detects a self-hosted installation and cannot silently start an anonymous dashboard.

If you supply your own process supervisor, `npx tinydept deploy --foreground` uses the same sign-in requirements. Include `--native` on a new owner-only deployment to run without Docker. First run it privately in a terminal to claim ownership. Foreground mode ends when the process stops. Your supervisor is responsible for restarts.

## Recover access and back up data

Prefer [pairing a new browser](#change-your-owner-passphrase) for access recovery. For manual key recovery only, use the following commands privately on the server. This invalidates the previous owner key. It preserves team keys and project data. Review existing team access after recovery.

```sh
npx tinydept deploy stop
npx tinydept deploy reset-owner
npx tinydept deploy start
```

Back up the stopped checkout, private `.tinydept/.local/` directory, relevant worktrees, Git credentials and `~/.local/share/tinydept/servers/`. This last directory contains account digests, service configuration, encrypted integration credentials and their encryption key. Keep the whole backup encrypted and private. Losing the key requires reconnecting integrations. Migrating from a desktop credential store also requires reconnecting those integrations. Docker sign-ins use separate volumes and can be reauthorized.

Restore to the original absolute paths with the same account and restrictive permissions. Redeploy to recreate the systemd unit. Check sign-ins and pending approvals before enabling external triggers. Review [project maintenance](maintenance.md) for checkout and worktree recovery.
