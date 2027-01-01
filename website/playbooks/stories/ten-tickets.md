We opened ten real GitHub issues on Relay, our test feedback board. We wanted to know what would happen if we fed a small backlog through Tiny Dept. and actually reviewed the work.

Ten draft pull requests came out the other end.

I’d love to stop the story there. The more useful numbers are ten returns to implementation, four reviewer rechecks and one keyboard bug that made it past both reviewers.

## What we stacked in our favor

We picked independent changes in different files. We knew the app. We had a test suite. We had somebody there to open previews, fix checks and decide what was good enough to put in a draft.

This was a supervised test of the 0.2.7 release candidate, back when we called the project Foundry. We paused polling after intake. At most three runs were active at once. Each issue got a separate worktree. Claude Code ran locally and Docker handled the required tests and previews.

## The ten drafts

| What we asked for | Tests passing on that draft |
| --- | ---: |
| Jump to a request by number | 30 |
| Save a private reminder | 34 |
| Count incoming requests by status | 28 |
| Pin the last request | 30 |
| Search a topic directory | 27 |
| Read long feedback in a focused view | 28 |
| Navigate the triage queue | 29 |
| Preview a handoff | 31 |
| Compare two requests | 27 |
| Save a local review checklist | 32 |

Please don’t add up that column. Those suites share tests. We took the extra step of combining the changes in a separate checkout. **98 tests passed together.** None of the ten PRs was merged or deployed as part of this trial.

## Where the work went backwards

Seven of 39 recorded browser attempts failed before rechecks. We had to figure out whether to change the check or change the code. We updated the release candidate during the trial and recovered five active runs across two restarts.

Then there was the queue. It passed 29 tests. Lens and Echo both accepted it. At the end of the list, the Next button disabled itself and keyboard focus dropped back to the page.

We sent it back. Patch moved focus to the enabled control at each end. We checked the trip in both directions before authorizing the draft. You can [try a recreation of that bug](/playbooks/solo-founder#queue).

For each draft we compared the reviewed Git tree, the tree that passed the checks and what actually landed in the draft. That’s a check I’d keep even if I only ran one ticket a week. A beautiful review of yesterday’s patch won’t tell you what’s in today’s PR.

## What I’d ask another team to measure

Start with two unrelated tickets. Pick a third that depends on one of them. Keep that one [blocked until the first PR merges](/docs/dependencies). Turn on required checks and keep a person on draft approval.

Write down how many times you intervened, why you intervened, how long review took and what slipped past the agents. Run the changes together. Tell me which ticket you wish you’d kept out of the batch.

We didn’t measure time saved against a person doing the same work. Our [trial notes](/docs/relay) have the counts, setup and limits. The repo and recordings are private. This is one data point on a project we control.

The result that changed my process was the little Next button. We knew how to get ten issues into review. Now I cared about making the eleventh review better.
