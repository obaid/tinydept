# Ten issues, ten drafts and a missed bug

Relay is a feedback board we use for testing. We gave Tiny Dept. ten GitHub issues in a supervised trial of the 0.2.7 release candidate, when the project was called Foundry. All ten reached draft pull requests. A keyboard bug still got past two agents.

## The bug that changed the review

Try pressing **Next** with the keyboard until you reach the last item in a queue. Next becomes disabled. Where does focus go?

In Relay, focus fell back to the page body. A keyboard user had to find the controls again. Both automated reviewers had accepted the change. The operator caught it in the preview and requested a revision. Patch moved focus to the opposite, enabled control. The operator checked both ends again before authorizing the draft.

For your own queue, add this to the ticket. “Use only Tab, Enter and Shift+Tab. Move from first to last and back. After every transition, check which element owns focus, including when a button becomes disabled.”

## Try the same review today

Use the [work board](review.md#watch-the-team-work) to follow Lens and Echo on the same ticket. In the [Inbox](review.md#read-a-decision), check that their evidence covers the current patch. Try both ends of the queue yourself. Save the keyboard requirement as [project memory](design.md#save-project-memory-and-approval-rules) for future checks. For a shared project, [assign a reviewer](review.md#delegate-a-review) to repeat the test before approval.

## How we ran it

1. We chose independent changes with different files. GitHub polling admitted each issue once. The operator approved intake and paused polling after the batch.
2. Scout triaged each request. Quill wrote the spec. Patch edited one Git worktree per issue. At most three runs were active at once.
3. Lens and Echo reviewed in parallel. Docker ran the required tests and previews. The model calls ran through the local Claude Code CLI.
4. The operator reviewed failures, corrected checks, tried previews and authorized individual drafts. Comet handled delivery. We compared each reviewed Git tree with its passing test run and draft head.
5. We combined the changes in a separate checkout and ran the suite again. **98 tests passed** on the combined changes. No PR was merged or deployed as part of this trial.

## What reached review

| Task | Final suite on that draft |
| --- | ---: |
| Jump to a request by number | 30 passed |
| Save a private reminder | 34 passed |
| Count incoming requests by status | 28 passed |
| Pin the last request | 30 passed |
| Search a topic directory | 27 passed |
| Read long feedback in a focused view | 28 passed |
| Navigate the triage queue | 29 passed |
| Preview a handoff | 31 passed |
| Compare two requests | 27 passed |
| Save a local review checklist | 32 passed |

The suites overlap. Each includes shared tests. The combined count comes from a separate run.

## Where people intervened

We recorded 10 automatic returns to implementation, four reviewer rechecks and the keyboard correction. Seven of 39 recorded browser attempts failed before rechecks. We also updated the release candidate during testing and recovered five active runs across two restarts.

All 126 recorded Claude calls reported Claude Max and API key source `none`. That is the CLI’s report for this trial. We did not audit billing. The repository and recordings are private, so this is a summary of one supervised test. Results will vary with task overlap, setup and review quality.

## Try it on a smaller scale

Start with the [practice run](quickstart.md). Then [connect one GitHub label](automations.md#choose-github-labels), turn on [required checks](verification.md#require-tests-on-every-patch), and use two independent tasks. For overlapping changes, [add a dependency](dependencies.md) before starting. Keep [draft approval](shipping.md) on and inspect the diff yourself.
