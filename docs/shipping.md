# Ship and follow up

A completed run, a merged pull request, a live deployment and a better product are four different milestones. Ask what evidence you have for each one.

**Editing more than one repository?** If a [linked repository](design.md#connect-repositories-and-knowledge) has changes, Tiny Dept. leaves publishing to you. Download each patch from the run, apply it to its matching base in a clean branch and test the changes together. A primary-only PR would omit the linked edits.

## Choose what approval means

A [delegated review](review.md#delegate-a-review) lets the reviewer accept a stage or request changes. Publication, marking a draft ready and merging through Tiny Dept. stay with the runner owner. Check the current revision again before publishing.

| Your goal | What to select |
| --- | --- |
| Keep the change local | **Approve** or **Approve without PR**. Inspect it under **Review changes → Download patch**. |
| Open a draft after Ship | At the final review, the owner can use **Approve and create draft PR**. Check the destination in the confirmation. |
| Publish later | Complete the run locally. On an eligible completed run, open **Ship to GitHub**, edit the description and select **Create draft PR**. |

Both paths let you edit and preview the PR description. Check the listed browser steps against the patch and add the test commands you ran yourself. If the evidence changed, copy any edits you want to keep, then refresh the draft. **Close #… when merged** adds a closing reference for the source issue. Leave it unchecked to link the issue and track deployment separately. Review any closing keywords you add by hand.

The run shows **Local patch** before publication, **Draft awaiting approval** after a draft opens, **Merged** after a verified merge and **Released** with deployment evidence. Use the PR link beside the run title to inspect it on GitHub.

Draft delivery requires a GitHub repository, a signed-in GitHub CLI with push access, an eligible patch and a factory that allows publishing. The combined approval action also needs a standalone, read-only final Ship stage with no gate of its own. A Ship report alone is a proposal. Look for a linked PR number to confirm publication.

If a dependent run is waiting for this PR to merge, use the factory's publishing flow so it can track the exact revision. Local approval alone leaves that dependency open.

## Apply a local patch

Use this path to keep a change local. If another run depends on a merged PR, use the GitHub path instead.

1. In **Review changes**, confirm the files and select **Download patch**. Finish the local approval. Download again if the patch changes.
2. In your original checkout, run `git status --short` and `git rev-parse HEAD`. Use the reviewed base revision with no unrelated staged changes or edits to tracked files. A new `.tinydept/` folder may be untracked after setup. Leave it alone while applying the patch. [Review the shared files separately](setup.md#what-to-commit).
3. Choose an unused branch name and replace the example filename with the download. Check that the patch applies before changing any files.

   ```sh
   patch="$HOME/Downloads/tinydept-1.patch"
   git apply --check "$patch" &&
   git switch -c review/run-1 &&
   git apply --index "$patch" &&
   git diff --cached --stat
   ```

4. Inspect `git diff --cached` and run the project’s checks. If the change is correct, commit it with a descriptive message. No push, pull request or deployment happens when you apply the patch.

If Git reports a mismatch, stop. Confirm the base, the selected run and whether its changes are already present. Avoid forcing a partial patch. The [practice run](quickstart.md) walks through the full process.

## Review and merge

1. Open the PR in **Inbox** or the run. Use **Refresh GitHub** and confirm the repository, target branch, reviewed changes and checks.
2. Choose **Approve and mark ready** for a draft when satisfied. This records approval of the current revision in Tiny Dept. and marks the draft ready. GitHub's required reviewers still need to review on GitHub.
3. Refresh after the checks finish. The owner can select **Squash and merge** if the repository permits it, the approved revision is current and the merge is clean. Read the confirmation. Merging may start your deployment pipeline.
4. If a teammate merges on GitHub, refresh the run. [Dependent runs](dependencies.md) also check linked PRs while the runner is online.

A changed head or base can invalidate the decision. Inspect the new state before approving again. Do not clear a blocker just to make a queue move.

## Verify the release

Check which commit actually reached production. Tiny Dept. can recognize a successful GitHub production deployment for the merged revision. For external deployment systems, verify the revision in the deployment log before using **Confirm production release**. Include a release link or log entry.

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
