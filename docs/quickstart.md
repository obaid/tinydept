# Try a complete run in a scratch project

Try Tiny Dept. on a small local repository without connecting a GitHub remote. You’ll start with a failing check, review a one-file fix at two checkpoints, then apply the downloaded patch yourself. The run uses your coding plan. It needs neither Docker nor a model API key.

## Create a practice repository

Use a macOS or Linux terminal with Node.js 24, npm, Git and tar. You can install Claude Code or Codex during setup. Check the [setup guide](setup.md) if you need help signing in. This creates a separate repository in a new folder. The Git identity below applies only to the initial commit.

```sh
practice="$(mktemp -d "$HOME/foundry-practice.XXXXXXXX")" &&
cd "$practice" &&
git init -b main &&
cat > check.mjs <<'JS' &&
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

assert.equal(readFileSync('result.txt', 'utf8'), 'Success\n')
console.log('Check passed')
JS
git add check.mjs &&
git -c user.name=Practice -c user.email=practice@example.invalid commit -m "Add release check" &&
pwd
```

Run the check once. You should see `ENOENT` for `result.txt`. That missing file is the task.

```sh
node check.mjs
```

## Start Tiny Dept.

In that same folder, check the project and start the dashboard. Accept the npm download if prompted. A missing GitHub connection or Docker worker is fine for this exercise.

```sh
npx tinydept doctor
npx tinydept
```

Leave this terminal running. Follow the printed address if the browser didn’t open.

1. **Project** — Name the factory **Practice** and confirm the folder matches the path printed by `pwd`.
2. **Agents** — Choose **Local**. Use **Install & sign in** or **CLI sign-ins** if needed. Select a connected **Primary agent** and let **Review agents** use the same CLI.
3. **Pipeline** — Choose **Factory loop**.
4. **Capabilities** — Keep the built-in Git tools. No external connections are needed.
5. **Permissions** — Keep both approval switches on. Confirm **Patch only**, then select **Start factory**.

## Give the team one task

Select **New run**. Paste the following text and select **Create run**.

```text
Make the existing release check pass. Add only result.txt at the repository root.
It must contain the word Success followed by a single newline.
Leave check.mjs unchanged. The acceptance check is node check.mjs.
If you cannot run it, say so and let me verify it locally.
```

Open **Overview → Team office → Work board** to watch the stage change. When the team pauses, select the task under **Today → Needs you** or open **Inbox → For you**. Answer any questions and check the current stage before approving. Your dashboard uses the configured providers, so wording and timing can vary.

1. At **Spec approval**, check that the plan creates just one file and preserves the check. Select **Approve** if the scope is right.
2. At **Verify + Accessibility approval**, open **Review changes**. Expect one new file, `result.txt`, with one line. If the check itself changed, use **Request changes**.
3. Select **Download patch**. For this example, save the file as `tinydept-1.patch` in your Downloads folder. Close the changes view and select **Approve** when satisfied. Wait for **Completed**.

## Apply the patch and prove the fix

Press Ctrl+C in the launcher terminal once the run finishes. Stay in the practice repository. The agent’s work lives in its own checkout, so the original folder should still have no `result.txt`. If you saved the patch elsewhere, adjust the first line.

```sh
patch="$HOME/Downloads/tinydept-1.patch"
git apply --check "$patch" &&
git apply --index "$patch" &&
git diff --cached --stat &&
node check.mjs
```

Expect one staged file and **Check passed**. The change is now in your practice checkout. Nothing was pushed. If `git apply --check` fails, stop and confirm the folder, filename and base revision before applying anything.

## Return to your own project

Run `npx tinydept` in the practice repository again to see the saved run, or switch to a trusted project and [write your first real task](first-run.md). Each independent repository gets its own setup. For cleanup, see [managing project data](maintenance.md).
