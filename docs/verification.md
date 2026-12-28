# Verify a change in the browser

A successful build can still leave a broken button. For a user-facing change, decide what you expect to see **before** you approve the patch. Use a live preview to explore, then capture a repeatable check for the next reviewer.

## Require tests on every patch

1. Open **Settings → Run settings** and switch on **Require verified changes**. The Code change and Factory loop starters enable this by default when setup detects an npm test script. Existing teams can opt in. Runs already in progress keep their original settings.
2. In **Blueprint**, put a read-only review group immediately after the final editing group. In the factory loop this is Lens and Echo after Patch. The first reviewer checks each criterion. Every parallel reviewer can raise blocking findings.
3. Prepare Docker as described below. Set **Required test command** to a command that exits with zero on success, such as `npm test`. Tiny Dept. runs that team command in an offline container on the staged Git files. It never takes a shell command from the agent’s plan. The image must already contain any dependencies. Set `FOUNDRY_TEST_IMAGE` on the runner to override the preview image for tests. Use a trusted local image with a non-root user, sh, sleep and tar. The time limit is three minutes. Logs include the last 10,000 characters of console output. Keep sensitive values out of tests and their output.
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

Start Docker. On the runner, prepare the default preview image and browser tools once. Managed deployments attempt this during setup.

```sh
npx tinydept install-browser
```

On Linux, use `npx tinydept install-browser --install-deps` if the browser needs system libraries. The command checks actual screenshot and video capture.

In **Settings → Run previews**, set the foreground start command and port for new runs. The defaults are `npm start` and `3000`. The app needs to listen on the supplied `PORT`. Previews run offline with a snapshot of the work. If your app needs packages or a build tool, prepare a trusted preview image containing them and set `FOUNDRY_PREVIEW_IMAGE` before launching the runner.

Use synthetic data. A preview has no Docker network or host credentials. A production login, payment or email integration may need a local test substitute.

## Choose how to check

- **Explore it yourself.** In a paused or finished run with a checkout, select **Start preview → Open preview** locally or [**Live preview** on a server](self-hosting.md#test-a-change-from-your-tablet-or-laptop). Try the original problem and one edge case. Stop the preview when done. It expires after 15 minutes.
- **Capture evidence now.** Select **Visual check**, enter steps, select **Include video with screenshot** if needed, then **Capture evidence**. This uses a fresh copy. Actions in your interactive preview do not carry over.
- **Make the check repeatable.** In **Agents**, enable **Run a visual check** on the stage that should verify future runs. For an incoming request or a blocked run before its first checkout, an admin can open **Visual verification → Add a check for this run** and **Save check for this run**. Choose Verify to inspect combined changes after implementation.

In **Settings → Run settings**, enable **Require a passing video check** to require a recording with at least one browser step for new patches. It applies to the final review before a standalone Ship stage and to draft publication. A capture without steps or a video from an older patch cannot satisfy it.

Compare **Docker & files**, **App ready** and **Browser & recording** to locate a delay. If startup fails, check Docker and the preview command, then retry. A failed step stays with its recording. Check the expected text or timed-out action before repeating the check.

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

On a [self-hosted server](self-hosting.md), open the run while a visual check is running and choose **Watch**. An authorized operator can also open **Overview → Team office → Work board**, select the agent on the run and choose **Watch live**. The button appears only during an active browser session. Afterward, open the run to find the saved evidence.

Use **Take control** to try an interaction, then **Hand back** to resume. Any assisted check repeats in a fresh browser before its result can count toward a gate. To ask for an extra check after the stage ends, choose **Walkthrough with Lens** on the run. These recordings stay separate from approval evidence.

## Read the evidence

Open **Visual evidence** if several captures exist. Confirm the agent, stage and timestamp. Select **Play video** and **Show all steps**. If the snapshot belongs to earlier work, capture again before deciding.

**Passed** means an individual step succeeded. **Failed** marks where the sequence stopped. **Skipped** steps never ran. If the browser stopped outside a step, the results can be unconfirmed. A screenshot on its own records appearance. With required checks, a failed review check blocks delivery. Other automatic check failures stop that stage group. Manual capture leaves your approval pending.

## Write your own steps

When a native modal dialog is open, `expect` and `exact` check text in the dialog, including read-only text areas. Close the dialog before checking the page behind it.

Use one command per line, up to 24. `click` uses exact visible text. `click-css` targets one matching element. `fill selector = value` enters text. `expect` looks for visible text, with exact matching for numbers. `exact` requires the entire visible label. `reload` refreshes the current page. Avoid real credentials or private test data in recorded steps.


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
