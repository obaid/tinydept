# Ship and follow up

A completed run, a merged pull request, a live deployment and a better product are four different milestones. Ask what evidence you have for each one.

## Choose what approval means

| Your goal | What to select |
| --- | --- |
| Keep the change local | **Approve** or **Approve without PR**. Inspect it under **Review changes → Download patch**. |
| Open a draft after Ship | At the final review, the owner can use **Approve and create draft PR** or **Approve and create draft after Ship**. Check the destination in the confirmation. |
| Edit the description first | Complete the run locally. On an eligible completed run, open **Ship to GitHub**, edit the description and select **Create draft PR**. |

Draft delivery requires a GitHub repository, a signed-in GitHub CLI with push access, an eligible patch and a factory that allows publishing. The combined approval action also needs a standalone, read-only final Ship stage with no gate of its own. A Ship report alone is a proposal. Look for a linked PR number to confirm publication.

If a dependent run is waiting for this PR to merge, use the factory's publishing flow so it can track the exact revision. Local approval alone leaves that dependency open.

## Review and merge

1. Open the PR in **Inbox** or the run. Use **Refresh GitHub** and confirm the repository, target branch, reviewed changes and checks.
2. Choose **Approve and mark ready** for a draft when satisfied. This records approval of the current revision in Foundry and marks the draft ready. GitHub's required reviewers still need to review on GitHub.
3. Refresh after the checks finish. The owner can select **Squash and merge** if the repository permits it, the approved revision is current and the merge is clean. Read the confirmation. Merging may start your deployment pipeline.
4. If a teammate merges on GitHub, refresh the run. [Dependent runs](dependencies.md) also check linked PRs while the runner is online.

A changed head or base can invalidate the decision. Inspect the new state before approving again. Do not clear a blocker just to make a queue move.

## Verify the release

Check which commit actually reached production. Foundry can recognize a successful GitHub production deployment for the merged revision. For external deployment systems, verify the revision in the deployment log before using **Confirm production release**. Include a release link or log entry.

Reproduce the original user journey against the deployed version. For the feedback board, open a request that is not first, refresh, then confirm the same request is selected. Check mobile and keyboard navigation too. If deployment is pending, record only the local result.

## Close the loop

In **Outcome and follow-up**, record what you observed. Distinguish a verified fix from a prediction about adoption. A passing refresh check proves that one behavior. To claim fewer support requests, compare actual reports over similar periods.

A useful observation connects a specific release to evidence and a next step.

```text
On [date], I checked [version] in [environment].
I expected [behavior] and observed [result].
The evidence is [link or measurement].
We still need to check [uncertainty].
[Owner] will [next action].
```

Choose **Draft follow-up task** if there's a gap. Review the new task before submitting it. If the same gap keeps appearing, change the [team's review process](design.md) so the next run catches it earlier.
