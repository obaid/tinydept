# Test suites and browser verification

A successful build can still leave a broken button. For a user-facing change, decide what you expect to see **before** you approve the patch. Use a live preview to explore, then capture a repeatable check for the next reviewer.

For [multi-repo runs](design.md#connect-repositories-and-knowledge), browser previews and automated checks use the primary repository. Verify any linked changes separately before approving.

Use **Settings → Run settings → Verification environment** to choose where this factory runs checks. **Runner** is the default. Choose [Mola Core or Mola Cloud](#run-checks-on-mola) for fresh Linux computers.

For Runner, choose the runtime on the machine running Tiny Dept. For a trusted personal Linux project, follow [Native previews without Docker](#native-previews-without-docker). For shared workers, macOS or a project with a prebuilt image, follow [Prepare an offline test image](#prepare-an-offline-test-image) and [Prepare the preview](#prepare-the-preview).

## Reuse test suites

A suite is a named list of shell commands. Use it for a smoke test, a regression pack or a project-specific check. A factory owns its library. Two factories on the same checkout can use different commands and policies.

### Set the factory policy

1. Open the target factory as the runner owner. In **Settings → Run settings**, choose the verification environment. Make sure that environment has the tools and dependencies your checks need.
2. Open **Test suites → Add suite**. Give the suite a unique name, such as `Board smoke`.
3. Enter one command per field. For a Node project with a board script, try `node --check public/board.js`. Choose **Add command** and enter another check, such as `test -f public/index.html`. Substitute paths that exist in your repository.
4. In the suite row, choose **Required** to stop on failure, **Advisory** to report a warning and continue, or **Off** to save it for specific stages. Click **Save changes**.
5. Create a new run. In **Runs** or **Inbox**, expand each item under **Test suites** for the command, exit status, environment, duration and output. A later passing command cannot erase a required failure.

The factory policy runs once on the lead reviewer after the last editing group. Without a review group, it runs on the lead of the last editing group. A read-only pipeline uses its final group. The effective default can change when a stage is skipped. The Settings panel names the default for the full blueprint.

### Override a stage

Open **Blueprint**, select the stage and find **Verification policy**. Choose **Automatic** for the normal assignment, **Always use factory policy** to follow the factory even at another stage, or **Customize for this stage** to select an independent set and severity. Turning every suite off in a custom policy skips suites here. Choose **Save changes**. A stage’s **Verification environment** applies to all its suites.

For example, save a regression suite as **Required** at Verify and choose **Advisory** on Accessibility. A failing assertion blocks Verify and appears as a warning on Accessibility. These are separate executions, even in one parallel group. To run an expensive suite just once, leave the other stages on Automatic.

### Review a failure

- A nonzero exit or unavailable environment blocks a required suite. At a structured review, the existing automatic revision limit applies to failed tests. An unavailable test environment needs human attention. Select **Recheck this patch** to repeat verification or **Request changes** to send feedback to the editor.
- At other stages, suites run after the group finishes, against the combined staged files. A required failure pauses even without a configured approval. **Recheck suites** repeats the group’s checks without replaying the editing agent. Earlier attempts stay under **Earlier suite checks**.
- Advisory failures alone never block an approval. The existing **Require verified changes** command, criteria, visual checks, approval gates and video requirement stay separate. Avoid duplicating the required command in a suite. Benchmarks and improvement-only scans skip suites.

### Maintain suites safely

Owners can save up to 12 suites with six commands each and assign up to eight per policy. Commands run in order, each in a fresh primary-repository snapshot. Put setup and the test on one line, such as `npm ci --ignore-scripts && npm test`, only where dependency access is available. Offline Docker needs dependencies in the image. Each Mola command starts a separate computer and may incur charges.

Review commands as trusted code. Keep secrets out of commands, output and tracked files. Names, commands and assignments are stored in the blueprint. On this runner, imported suites and external policy edits need owner confirmation under **Settings → Test suites** before new runs can start. Open each suite, inspect the commands, review the assignments, confirm and save.

Rename or edit a suite in Settings to update every reference for future runs. To delete it, turn it off in the factory policy and each custom stage that uses it first. Existing runs, including retries, keep their original settings. Start a new run to use a changed command.

## Run checks on Mola

For example, keep required tests on a local computer and run just your mobile checks in the cloud. Each factory has its own default. A stage inherits that choice until you override it.

1. Prepare the account that runs Tiny Dept. On a VPS, this means the service user on the VPS. For **Mola Core**, install QEMU, Python 3.10 or later and an SSH client. On Linux x86-64, make sure the runner user can use `/dev/kvm`. Many VPS plans lack nested virtualization. On Apple silicon, install QEMU with `brew install qemu`. Start `npx mola-core start` and leave the engine running. Allow time for the first image download. Tiny Dept. connects to loopback port `4141` and reads the engine token from `~/.mola/token`. For a custom installation, use the same `MOLA_HOME` and set `TINYDEPT_MOLA_CORE_PORT` in the runner environment.
2. For **Mola Cloud**, run `npx mola-cloud login` as the runner user and approve it in your browser. Alternatively, set `MOLA_TOKEN` in the runner’s private environment with computer read and write permissions, then restart Tiny Dept. Keep tokens out of Git, the blueprint, task text and preview variables. Check capacity and pricing in your Mola account. If **Check connection** reports HTTP 401, renew the CLI login or replace the expired token. An environment token takes priority over the CLI login.
3. Open the factory as the runner owner. Select **Settings → Run settings → Verification environment → Mola Core**. Choose **Check connection**. This reads the computer list without starting a computer. A successful connection does not guarantee write access or capacity.
4. Enable **Require verified changes** and enter a test command. For an npm app with a committed lockfile, try `npm ci --ignore-scripts && npm test`. Under **Run previews**, set the foreground command (for example `npm ci --ignore-scripts && npm start`) and port. The app must listen on `PORT`. Save and confirm access.
5. Open **Blueprint → Accessibility**. Choose **Mola Cloud** for **Verification environment**, enable **Run a visual check**, add steps and enable video. Save and confirm the upload. Leave **Verify** on **Factory default**. Select **Runner** on any stage that should use local Docker or native settings.
6. Start a new run. The first reviewer runs the required test command and any generated or supplemental browser check. Each stage’s own visual check uses that stage’s choice. Open the run and compare the test exit code, environment, Git tree, screenshots and recordings before approving. A failure or unavailable environment never switches to another provider.
7. To undo an override, choose **Factory default** in the stage editor. To stop future Mola checks, remove all Mola overrides and set the factory to **Runner**. Existing runs retain their settings. Cancel any queued jobs that should no longer run there.

**What leaves the runner?** Each check copies a filtered archive of the staged primary Git tree, the saved command and any browser steps to a fresh computer. Core runs locally. Cloud uploads those files to Mola and can incur charges. Both have network access. Tiny Dept. excludes Git history, local factory state, common environment files and private key patterns. Other tracked files may still contain secrets. Review code and commands before enabling either provider. Runner sign-ins, preview variables, linked repos and installed dependencies are not copied. A blueprint can name an environment but cannot grant a new factory permission to use it.

**How it runs.** Tiny Dept. uses the default Omarchy image, downloads a checksum-verified Node 24 runtime and installs a matching Playwright client for browser checks. The image must include Chromium and FFmpeg. Each command has a 115-second limit and the compressed Git snapshot must fit in 32 MiB. Each check starts clean, so include necessary dependency setup in each command. Tiny Dept. queues checks per provider in the runner, brings evidence back, and requests deletion even after failure or cancellation. Cloud computers also have a 15-minute deletion deadline. After an interrupted runner, check Mola for leftover computers named `td-…` and remove only those belonging to the interrupted checks.

**Cloud capacity.** Tiny Dept. waits for Mola to finish deleting each computer before it starts the next check. If Mola returns HTTP 503 while creating a computer, Tiny Dept. retries with the same request ID after 2, 5, 10 and 20 seconds. It never retries an individual guest command this way. If creation still fails, check host capacity and account limits before retrying the run.

**Interactive review.** Live preview and guided browser handoff still use this runner’s native or Docker setup. **Visual check → Capture evidence** uses the run’s current stage. Mola checks return evidence without opening a public desktop.

## Native previews without Docker

Available from 0.12.1 for a single owner on Linux. Use a dedicated non-root account. Only enable this for a project whose code, package manager configuration and dependencies you trust. Keep shared projects on Docker.

1. On an existing managed VPS, [upgrade the service](self-hosting.md#update-or-stop-the-service) first. From the project folder, as the user running Tiny Dept., check the tools. Managed native setup also offers to prepare them during installation.

   ```sh
   npx tinydept@latest install-browser --native --install-deps
   ```

   This checks Bubblewrap, Chromium’s sandbox, a screenshot and a short video. On Debian, allow sudo to install Bubblewrap and any missing browser libraries. On other distributions install Bubblewrap at `/usr/bin/bwrap` and the Chromium libraries with your system package manager. Linux must allow unprivileged user namespaces. If the probe fails, leave native checks off. Never disable Chromium’s sandbox to make it pass.
2. In **Settings → Previews**, switch on **Enable native previews and tests**. Save changes. This is a private setting on this machine, separate from your shared blueprint. Stop active previews and wait for checks to finish before changing it. A required check still blocks approval if setup is incomplete.
3. Leave **Install dependencies automatically** on for public packages. Tiny Dept. reads the staged manifest and lockfile. Install your matching npm, pnpm, Yarn or Bun version in the system path first. PHP projects need PHP, the required extensions and Composer. For a project without dependencies you can turn installation off. Each check starts fresh, without your existing `node_modules` or `vendor`.
4. Leave **Start command** empty for detection or set a foreground command and port for future runs. Tiny Dept. recognizes Laravel, Next.js, Vite, Nuxt, Astro, Node start or dev scripts, common JS entry points and static HTML with Python 3. For example, use `npm run dev -- --host 127.0.0.1 --port "$PORT"` for a custom Vite script. A monorepo may need a command that selects the app. The app must listen on the configured port inside its private network. The default is `3000`.
5. Under **Preview variables**, enter one literal `NAME=value` per line, such as `APP_ENV=testing`. Use uppercase names and test values only. Tiny Dept. reserves runtime variables such as `PORT`, `HOME` and `PATH`. These values go to the app and tests, never the installer. Project code, test logs, screenshots and video can reveal them. Save changes. For a disposable Laravel test with no database, try `SESSION_DRIVER=array` and `CACHE_STORE=array` with a fresh test-only `APP_KEY`.
6. Open a paused or finished run with a checkout. Choose [**Live preview**](#try-the-app-in-the-dashboard). Try the change and stop the preview. Use **Visual check** to [record separate evidence](#choose-how-to-check). You can retry an existing run after enabling native checks. Its saved command and port still apply. Start a new run to pick up changes to those defaults.

**What runs on the VPS?** Tiny Dept. exports the staged Git snapshot to a temporary directory. It excludes files such as `.env*`, `.npmrc`, `.tinydept` and private key files matching `*.key` or `*.pem`. Keep secrets out of tracked files. Each preview and test runs in a separate Bubblewrap sandbox. The app and tests have no external network, host home directory or host CLI sessions. Use local fixtures for services. Only the dependency installation phase has network access, including access to network services visible to the host. Tiny Dept. requests installs without lifecycle scripts or Composer plugins. Projects needing private packages, install hooks or extra services may need a prepared Docker image.

Preview startup and required tests each have a three-minute limit including dependency installation. Temporary copies are removed when the command ends, the preview stops or it expires. Only evidence and test results stay with the run.

## Catch layout defects before approval

[Try the 1024px example](https://tinydept.dev/#layout-check). In an isolated CRM trial, we deliberately narrowed a dropdown. All 29 tests and all 22 browser steps passed, including a failed save and a reload. The final layout check caught the clipped stage name at four widths. Lens sent the finding to Patch, which removed the narrow rule. The second review included fresh measurements and screenshots at all four sizes before it requested approval.

### Set up a responsive review

1. Set up a working preview and [require tests](#require-tests-on-every-patch). Set **Automatic revisions** to one or two. Keep approval on the review stage. A gate on the editing stage requires a person to send the change back.
2. In **Settings → Run settings**, turn on **Generate browser steps and record video** and **Check layout at CSS breakpoints and standard widths**. During standard Docker onboarding with an npm test script, you can enable both under **Verify in Chromium and record video**.
3. To specify the exact interaction, open the review agent in **Blueprint**. Set a browser check with **Include video with screenshot** and **Check layout at CSS breakpoints and standard widths**. The lead agent’s check takes priority over generated steps. Save and start a new run.
4. Use synthetic records. Leave the feature on screen at the end of the check. For a pipeline that already has one deal in the test session, the last few steps could be:

```text
select .stage-select = Negotiation
value .stage-select = Negotiation
reload
value .stage-select = Negotiation
fit
```

5. Use **Add width** on a stage check to include a particular device size, then save. Chromium plays the journey once and resizes the final screen. It checks 390, 761, 900, 901, 1181, 1321 and 1440 CSS pixels, your extra widths and any required sizes in the verification plan. It also reads accessible CSS width media queries in px, em and rem and samples both sides of each breakpoint. A breakpoint at 1024px adds 1023, 1024 and 1025 when space permits. Each check allows 32 sizes between 320 and 1920px. Required sizes and previously failing widths take priority. Reduce the required list if it exceeds the limit.
6. Open **Responsive layout** in the run. Select a width to see its screenshot or **Play video** to review the journey. The measurements cover horizontal overflow of the active dialog or page and estimate space for selected text in visible single-select controls. A failed layout check leaves the browser at the first failing width. These checks do not test every device or every intermediate screen.
7. Open **Lens → Patch** to read the original findings. The editor receives the measurements. Tiny Dept. repeats the tests and the browser journey against the revised files. It retests failing widths even when the fix removes a CSS rule. In the verification report, expand the comparison and select a corrected width to inspect both revisions side by side.
8. Check the verification report before approving. **Needs evidence** means a required check or capture is missing. Open the Inbox **Evidence** tab and review the details before choosing **Recheck this patch**. **Changes needed** means a defect or required suite still blocks approval. A team gate or exhausted retry limit can require you to request changes yourself. A passing review leaves the approval decision with you when you enabled a gate.

### Test a failed save

In a stage browser check, start with one saved deal in Negotiation. Use synthetic data. Adjust the selector and path to match your application.

```text
fail-next PATCH /api/deals/
select .stage-select = Won
value .stage-select = Negotiation
reload
value .stage-select = Negotiation
```

The browser returns HTTP 503 for one matching write to the preview. The matching request never reaches the server. Use POST, PATCH, PUT or DELETE with an exact local path, or end the path with a slash to match a directory. Put the triggering click, select or key press immediately after the instruction and assert the expected recovery. The report records the simulated failure. An unmatched request leaves an evidence gap. Other requests still reach the preview.

## Require tests on every patch

1. Open **Settings → Run settings** and switch on **Require verified changes**. On native servers this starts off. On Docker setups, the Code change and Factory loop starters enable it when setup detects an npm test script. Existing teams can opt in. Runs already in progress keep their original settings.
2. In **Blueprint**, put a read-only review group immediately after the final editing group. In the factory loop this is Lens and Echo after Patch. The first reviewer checks each criterion. Every parallel reviewer can raise blocking findings.
3. Set **Required test command** to a command that exits with zero on success, such as `npm test`. Tiny Dept. runs this command against the staged files. Runner checks run offline. Mola computers have network access. Agents cannot replace it with a command from their plan. Native checks use the dependency settings above. For Docker, put dependencies in your image and set `FOUNDRY_TEST_IMAGE` on the runner to override the preview image. Use a trusted local image with a non-root user, sh, sleep and tar. Runner checks have a three-minute limit. Logs include the last 10,000 characters of console output. Keep sensitive values out of tests and their output.
4. Choose **Automatic revisions**. Two gives the implementation team two chances to correct defects before asking you. Choose **Always ask me** for manual control. A human gate on the editing group also stops automatic changes.
5. For a web app, switch on **Generate browser steps and record video**. Configure a working preview. A check you specify on the lead review stage takes priority over generated steps. You can separately require a passing video for PR delivery.
6. Save changes. Start a new run with observable acceptance criteria. For example, ask for a pinned request to stay pinned after a reload, and for unpinning it to persist as well.
7. Open the run. Expand each item in **Verification plan** to inspect the proposed check. Spec writes the plan. If the pipeline skips Spec, the lead reviewer prepares it before editing.
8. At **Review and decide**, check the revision ID, test exit code and console output. Expand each result to see the reviewer’s evidence. Review the actual patch, both reviewers’ reports, residual risks and any video. A reviewer’s assessment can use static inspection. An exit code or a recorded step is a separate, measured result.

Failed tests, failed browser checks and blocking reviews prevent approval on that revision. Tiny Dept. sends specific findings to the editing group within the revision limit and tests the new snapshot. If reviewers only lack evidence, the editor keeps the same patch. With browser checks enabled and a revision budget, Tiny Dept. can collect one supplemental check before pausing. Otherwise, add review notes or capture the missing evidence with **Visual check**. For a paused review, **Recheck this patch** runs tests and review again without sending the work to an editor. Describe any missing browser interaction in the feedback field first. **Request changes** returns the task to the editor. Neither action approves the work.

When tests pass but a generated `click-css` or `focus-css` action fails, Tiny Dept. pauses for inspection before changing code. If the action targets the wrong element, an administrator can open **Correct generated step** on the paused or failed run. Enter a selector that matches just one control and choose **Correct and recheck**. This updates the action and its exact repeats, including after a reload. Tiny Dept. logs the edit, keeps the original evidence, and repeats the checks on the same patch. The assertions and any team-authored checks stay in place.

## Prepare an offline test image

For a Node project with no dependencies, start Docker and run `docker pull node:24-bookworm-slim`. The default image can run `node check.mjs` from the [practice project](quickstart.md) or an npm test script using only built-in modules. Required tests need neither a coding worker image nor a browser unless your command uses one.

For a single-package project with a committed `package-lock.json`, public dependencies and no required install scripts, try this example from the project root. Review the manifests first. Only the two manifests go into the build context. Building the image uses the network. Tiny Dept. runs the tests offline.

```sh
context="$(mktemp -d)" &&
cp package.json package-lock.json "$context/" &&
docker build -t foundry-project-tests:1 -f - "$context" <<'DOCKER'
FROM node:24-bookworm-slim
WORKDIR /opt/deps
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
DOCKER
```

Use a unique image tag for each project. Start Tiny Dept. with the image selected, stopping any existing launcher first when the project is idle.

```sh
FOUNDRY_TEST_IMAGE=foundry-project-tests:1 npx tinydept
```

In **Settings → Run settings**, set **Required test command** to `ln -s /opt/deps/node_modules node_modules && npm test`. The command runs in a fresh writable `/tmp` containing the snapshot. The rest of the image is read-only. If your tests write inside `node_modules`, change the cache location or use a project-specific image. Rebuild after lockfile changes. A run that changes dependencies needs an image matching the new lockfile before its result is meaningful.

## Prepare the preview

Using [native previews](#native-previews-without-docker)? Skip to [Choose how to check](#choose-how-to-check).

For Docker, start the engine. On the runner, prepare the default preview image and browser tools once. Managed deployments attempt this during setup.

```sh
npx tinydept install-browser
```

On Linux, use `npx tinydept install-browser --install-deps` if the browser needs system libraries. The command checks actual screenshot and video capture.

In **Settings → Run previews**, set the foreground start command and port for new runs. The defaults are `npm start` and `3000`. The app needs to listen on the supplied `PORT`. Previews run offline with a snapshot of the work. If your app needs packages or a build tool, prepare a trusted preview image containing them and set `FOUNDRY_PREVIEW_IMAGE` before launching the runner.

Use synthetic data. A preview has no Docker network or host credentials. A production login, payment or email integration may need a local test substitute.

## Try the app in the dashboard

An engineer has changed the name of a button. Is it still easy to find on a phone? You can try the change before approving it, even when the runner is on a VPS.

1. Open a paused or finished run with a checkout. Under **Run preview**, choose **Live preview**. Tiny Dept. starts a temporary browser on the runner. The app stays there. Your dashboard receives the screen and sends your clicks, scrolling and typing over the same connection.
2. Choose **Desktop** or **Phone**. Tap a field to type. Use the keyboard icon on a touch device if the keyboard stays hidden. Use disposable test data only.
3. Choose **Changes** to see the primary patch beside the app, or below it on a narrow screen. Select a file to inspect it. This button appears when the primary repo has a patch. **Full screen** expands the current copy. **Open preview in new tab** lets you start another copy from scratch.
4. Choose **Copy link** to ask a teammate to try the same revision. They need access to this dashboard and project as an operator or admin. They open the link and choose **Start live preview**. The link identifies the revision and grants no access. It carries no browser state or test data. If the primary tree changes, send a new link.
5. Choose **Stop preview** to discard your copy. A copy expires after 15 minutes or 90 seconds without contact. This is separate from recording evidence or approving the run.

![Live preview of Relay with the updated feedback button and the matching primary patch.](images/preview.webp)

**Reviewing remotely?** Use the [protected dashboard](self-hosting.md#test-a-change-from-your-tablet-or-laptop). The recipient must be able to reach the dashboard address. For an SSH-only dashboard, each reviewer needs their own dashboard tunnel with matching ports. Keep anonymous local dashboards private. No preview port needs to be opened for Live preview.

**Need browser developer tools?** Expand **Advanced · Direct access** and choose **Start direct preview**. On the runner, select **Open direct link** in a browser with wildcard `.localhost` support. From a laptop, first run the displayed SSH command with your server login. Keep the hostname and matching port in the link. This separate copy is shared by direct users of the run. Stop it separately. [Troubleshoot a localhost link](troubleshooting.md#the-preview-link-points-to-localhost).

## Choose how to check

- **Explore it yourself.** In a paused or finished run with a checkout, select [**Live preview**](#try-the-app-in-the-dashboard). Try the original problem and one edge case. Stop the preview when done. It expires after 15 minutes.
- **Capture evidence now.** Select **Visual check**, enter steps, select **Include video with screenshot** if needed, then **Capture evidence**. This uses a fresh copy. Actions in your interactive preview do not carry over.
- **Make the check repeatable.** In **Agents**, enable **Run a visual check** on the stage that should verify future runs. For an incoming request or a blocked run before its first checkout, an admin can open **Visual verification → Add a check for this run** and **Save check for this run**. Choose Verify to inspect combined changes after implementation.

In **Settings → Run settings**, enable **Require a passing video check** to require a recording with at least one browser step for new patches. It applies to the final review before a standalone Ship stage and to draft publication. A capture without steps or a video from an older patch cannot satisfy it.

Compare **Setup & files**, **App ready** and **Browser & recording** to locate a delay. If startup fails, check the runtime, dependencies, port and preview command, then retry. A failed step stays with its recording. Check the expected text or timed-out action before repeating the check.

Follow-ups and Ship receive the matching browser results and can inspect the latest still. Play the recording yourself to review movement and focus. For a native modal, close the dialog before trying a background control.

## Record a vote with Lens

Suppose the voting run depends on auth. Set the start path to `/`. This example assumes a fresh board with an open, unvoted request, a three-vote allowance and the labels and selectors shown below. Adapt them to your app. The browser creates disposable values for `{{testEmail}}` and `{{testPassword}}` and reuses them during this check.

```text
click Sign in
click New here? Create an account
fill .auth-dialog input[type=email] = {{testEmail}}
fill .auth-dialog input[type=password] = {{testPassword}}
click-css .auth-dialog button.primary
click Sign out
click Sign in
fill .auth-dialog input[type=email] = {{testEmail}}
fill .auth-dialog input[type=password] = {{testPassword}}
click-css .auth-dialog button.primary
exact {{testEmail}}
click-css #requests .request:first-child
exact 3 votes remaining
exact 0 votes
click Vote
exact Withdraw vote
exact 1 vote
exact 2 votes remaining
reload
exact {{testEmail}}
exact Withdraw vote
exact 1 vote
exact 2 votes remaining
```

The last three checks matter. An interface can briefly show a vote without saving it. If the board reorders after voting, explicitly reopen the same request by a stable identifier before checking persistence.

## Watch a browser check

On a [self-hosted server](self-hosting.md), open the run while a Runner visual check is running and choose **Watch**. An authorized operator can also open **Overview → Team office → Work board**, select the agent on the run and choose **Watch live**. The button appears only during an active browser session. Afterward, open the run to find the saved evidence.

Use **Take control** to try an interaction, then **Hand back** to resume. Any assisted check repeats in a fresh browser before its result can count toward a gate. To ask for an extra check after the stage ends, choose **Walkthrough with Lens** on the run. These recordings stay separate from approval evidence.

## Read the evidence

Open **Visual evidence** if several captures exist. Confirm the agent, stage and timestamp. Select **Play video** and **Show all steps**. If the snapshot belongs to earlier work, capture again before deciding.

**Passed** means an individual step succeeded. **Failed** marks where the sequence stopped. **Skipped** steps never ran. If the browser stopped outside a step, the results can be unconfirmed. A screenshot on its own records appearance. With required checks, a failed review check blocks delivery. Other automatic check failures stop that stage group. Manual capture leaves your approval pending.

## Write your own steps

When a native modal dialog is open, `expect` and `exact` check text in the dialog, including read-only text areas. Close the dialog before checking the page behind it.

Use one command per line, up to 24. `click` uses exact visible text. `click-css` targets one matching element. `fill selector = value` enters text. `select selector = label` chooses a native dropdown option by its visible label. `expect` looks for visible text, with exact matching for numbers. `exact` requires the entire visible label. `reload` refreshes the current page. Avoid real credentials or private test data in recorded steps.


Use `focus` with a button’s accessible name or `focus-css` with a CSS selector. `press` accepts Tab, Shift+Tab, Enter, Space, Escape and arrow keys. `focused`, `enabled` and `disabled` check a button by its accessible name. `visible` and `hidden` take a CSS selector. `value selector = text` checks a form field. `fit` checks for horizontal overflow of the active native dialog or the page. It cannot detect every overlap or clipped label.

For a keyboard check, try a sequence like this on a page with a Settings button and a native dialog.

```text
focus Settings
press Enter
visible dialog[open]
fit
press Escape
focused Settings
```
