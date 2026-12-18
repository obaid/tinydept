# Verify a change in the browser

A successful build can still leave a broken button. For a user-facing change, decide what you expect to see **before** you approve the patch. Use a live preview to explore, then capture a repeatable check for the next reviewer.

## Prepare the preview

Start Docker. On the machine running Foundry, prepare the default preview image and browser tools once.

```sh
docker pull node:24-bookworm-slim
npx @obaidahmed/foundry install-browser
```

In **Settings → Run previews**, set the foreground start command and port for new runs. The defaults are `npm start` and `3000`. The app needs to listen on the supplied `PORT`. Previews run offline with a snapshot of the work. If your app needs packages or a build tool, prepare a trusted preview image containing them and set `FOUNDRY_PREVIEW_IMAGE` before launching the runner.

Use synthetic data. A preview has no Docker network or host credentials. A production login, payment or email integration may need a local test substitute.

## Choose how to check

- **Explore it yourself.** In a paused or finished run with a checkout, select **Start preview → Open preview**. Try the original problem and one edge case. Stop the preview when done. It expires after 15 minutes.
- **Capture evidence now.** Select **Visual check**, enter steps, select **Include video with screenshot** if needed, then **Capture evidence**. This uses a fresh copy. Actions in your interactive preview do not carry over.
- **Make the check repeatable.** In **Agents**, enable **Run a visual check** on the stage that should verify future runs. For an existing blocked run that has never started, an admin can open **Visual verification → Add a check for this run** and **Save check for this run**. Choose Verify to inspect combined changes after implementation.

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

## Read the evidence

Open **Visual evidence** if several captures exist. Confirm the agent, stage and timestamp. Select **Play video** and **Show all steps**. If the snapshot belongs to earlier work, capture again before deciding.

**Passed** means an individual step succeeded. **Failed** marks where the sequence stopped. **Skipped** steps never ran. If the browser stopped outside a step, the results can be unconfirmed. A screenshot on its own records appearance. An automatic check failure fails its stage group. Manual capture leaves your approval pending.

## Write your own steps

Use one command per line, up to 24. `click` uses exact visible text. `click-css` targets one matching element. `fill selector = value` enters text. `expect` looks for visible text, with exact matching for numbers. `exact` requires the entire visible label. `reload` refreshes the current page. Avoid real credentials or private test data in recorded steps.
