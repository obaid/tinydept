# Connect dependent tickets

A worktree is a separate working folder for a Git revision. It lets one agent edit files without overwriting another agent’s work. Two folders can start from the same commit and still contain completely different changes.

**Choose a dependency based on what the next task needs.** A finished ticket may have a reviewed patch that nobody has merged yet.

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
6. Voting becomes eligible to run. When a slot is free, Foundry creates its worktree from that verified revision and starts Triage. Your original checkout stays on its existing commit.

The voting revision may include later commits to the target branch. It must contain the verified auth merge. A closed, unmerged PR or an unexpected head commit leaves voting blocked.

## Check that it started automatically

Open **Activity** and filter for **Dependency**. Look for the scheduler's verified merge event, then open voting and check its base revision and Triage activity. For the example above, [ask Lens to record a vote](verification.md) before approving.

With multiple prerequisites, every condition must clear. For merge dependencies, the target branch must contain every required merge. Foundry rejects circular dependencies. If A needs B and B needs A, extract their shared requirement into a smaller first ticket.

## What if work already started?

Choose the merge condition before the first stage starts. A run with existing work generally keeps its pinned revision. Adding a blocker later pauses work after the current group finishes. It cannot safely transfer edits and prior approvals to new code.

If the new code is essential, preserve the old run for review and create a new dependent run. An untouched initial Triage that requested manual confirmation can refresh from the same local branch when confirmed.

For a local project, inspect the worktree list without changing any files.

```sh
npx @obaidahmed/foundry worktrees
```
