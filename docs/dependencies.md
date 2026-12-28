# Connect dependent tickets

A worktree is a separate working folder for a Git revision. It lets one agent edit files without overwriting another agent’s work. Two folders can start from the same commit and still contain completely different changes.

**Choose a dependency based on what the next task needs.** A finished ticket may have a reviewed patch that nobody has merged yet.

## Find the run that needs you

[Today](review.md#start-with-today) groups automatic waits under their prerequisite. If two runs need one sign-in PR, open the sign-in review and check **Dependent runs** before deciding. Each dependency keeps its own condition. **Inbox → Blocked** keeps the individual tickets visible while they wait. For a failed prerequisite or a closed or changed PR, inspect the blocker before releasing anything.

## Start from GitHub issues

1. Connect [GitHub issue intake](automations.md) and submit the prerequisite first. Approve its intake so it has a run.
2. In the dependent issue, put `Depends on #82` on its own line. You can also write `Blocked by org/repo#82` or use the full GitHub issue URL. Use the GitHub issue number here.
3. Open **Inbox → Approvals → Review**. Check the proposed mapping. For example, issue #82 might belong to Run #4. Leave the box checked to wait for that run’s PR. To choose a different condition, uncheck it and use **Add blocker**.
4. For a missing, ambiguous, cancelled or cross-repository match, resolve it first or explicitly ignore the suggestion and choose a manual blocker. Review that decision carefully. An ignored dependency will not hold the run.
5. Select **Approve and wait**. Tiny Dept. saves the blockers with approval. The run stays in **Inbox → Blocked** without a checkout or an occupied slot. You can still [schedule a browser check](verification.md).
6. Merge the prerequisite through the linked PR. Tiny Dept. checks the published revision and fetches the target branch. The dependent worktree starts from that branch once all required commits are present. A closed, unmerged PR keeps the run blocked.

**Created** records intake. **First agent start** is when stage execution first begins. **Blocked for** counts time held by dependencies, including previous waits. A run can finish its pipeline and still have a local patch awaiting publication.

## Pick the release condition

| The next ticket needs… | Choose | Example |
| --- | --- | --- |
| Code from another pull request | **When the PR merges** | Voting needs the new authentication module. |
| Another run to finish first | **When the run succeeds** | Finish a design review before scheduling an audit. This only orders the work. |
| A person to verify something outside the run | **When I confirm it’s ready** | A database migration has reached the test environment. |

Only the merge condition verifies that another ticket's code is present. With manual confirmation, make sure the changes are committed on the right branch before releasing a new run. Put any required decisions in its task. Ordering alone does not pass a report or patch between tickets.

If the prerequisite was cancelled, choose a replacement run or use **When I confirm it’s ready**. Only clear the blocker once you have checked that the required work is available.

## Walk through auth and voting

1. Create the auth run. Give it responsibility for sign-up, sign-in and sign-out. Note its run number.
2. Create a **separate** voting run. Before submitting, choose **Add blocker**, select auth, and enter “Voting must use the member account created by auth.” Choose **When the PR merges**, then **Set blocker** and **Create run**.
3. Voting waits without creating its worktree. An unrelated dashboard task can run in the meantime. Use **Inbox → Blocked → Review blocking run** to reach auth.
4. Review auth. The owner can choose **Approve and create draft PR** when available. Review and merge the linked PR separately. Leave the voting blocker in place.
5. Keep the runner online. It checks about every 30 seconds. It verifies the published revision on GitHub, fetches the target branch into a private Git reference and confirms the merge is in its history.
6. Voting becomes eligible to run. When a slot is free, Tiny Dept. creates its worktree from that verified revision and starts Triage. Your original checkout stays on its existing commit.

The voting revision may include later commits to the target branch. It must contain the verified auth merge. A closed, unmerged PR or an unexpected head commit leaves voting blocked.

## Check that it started automatically

Open **Activity** and filter for **Dependency**. Look for the scheduler's verified merge event, then open voting and check its base revision and Triage activity. For the example above, [ask Lens to record a vote](verification.md) before approving.

With multiple prerequisites, every condition must clear. For merge dependencies, the target branch must contain every required merge. Tiny Dept. rejects circular dependencies. If A needs B and B needs A, extract their shared requirement into a smaller first ticket.

## What if work already started?

Choose the merge condition before the first stage starts. A run with existing work generally keeps its pinned revision. Adding a blocker later pauses work after the current group finishes. It cannot safely transfer edits and prior approvals to new code.

If the new code is essential, preserve the old run for review and create a new dependent run. An untouched initial Triage that requested manual confirmation can refresh from the same local branch when confirmed.

For a local project, inspect the worktree list without changing any files.

```sh
npx tinydept worktrees
```
