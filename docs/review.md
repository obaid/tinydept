# Review work in the Inbox

Use **Overview → Today** to decide where to start. **Inbox** holds one thread per run. **Runs** includes the full history, even when a ticket needs no action.

When several tickets need attention, [plan a shift](shifts.md). Group identical open questions, choose which runs receive your answer and review the journal from Today.

## Start with Today

Imagine five runs on a feedback board. Quill needs a decision on sign-in. Voting and profiles depend on that change. Lens and Echo are checking a separate fix. Scout has finished reviewing the backlog. Only one decision needs your attention.

![Today shows a sign-in plan awaiting review, two tickets waiting for its merge, a keyboard check in progress and a completed backlog review.](images/today.webp)

1. Choose **Add member sign-in** under **Needs you** to open the thread. A viewer sees **Needs the team**. The bell and **Inbox → For you** count the same decisions.
2. Check **Dependent runs**. Here, both tickets need the sign-in code. Approving the plan lets the team continue. The two dependent tickets wait until Tiny Dept. [verifies the merge](dependencies.md#walk-through-auth-and-voting).
3. Check **Working now** for active work and **Waiting automatically** for conditions the runner checks. Failed prerequisites, manual blockers and unexpected PR revisions need attention. **Handled today** uses the start of your local day.
4. Use **Inbox → All** to include other reviewers’ decisions, or **Blocked** to inspect dependencies. Search for a run by number, such as `#12`.

## Read a decision

![A sign-in review with two dependent runs, work history and Ask Quill.](images/decision.webp)

Open the report under the decision. Ask “Can signed-out visitors still read the board?” with **Ask Quill**. The run stays paused while you talk. Expand earlier messages for context. Use the answer or review buttons when you are ready to decide.

For a patch, check the revision next to the test result. A test **from an earlier revision** tells you the code has changed since that check. Read the agent report, test output and [browser evidence](verification.md#read-the-evidence) separately. **Work history** shows up to 12 recent events. Select **All run activity** for the full sequence.

When Triage cannot validate a quoted outcome, it tries once more in read-only mode. Look in **Activity** for the validation reason. If the request is still unclear, answer the question in **Inbox** before the next stage starts.

With **Team** review routing and issue conversations enabled, authorized participants can also answer and approve on [GitHub](integrations.md#run-a-project-from-github) or [Linear](integrations.md#run-a-project-from-linear). Assigned reviews require the dashboard.

Only the owner can save a submitted answer as [project memory](design.md#save-project-memory-and-approval-rules). Answering a question on its own keeps that decision within this run.

## Delegate a review

On a signed-in Docker deployment or the [team server with sign-in enabled](team.md#invite-a-reviewer), the runner owner can route a factory’s decisions or delegate one waiting run. Native VPS deployments stay single-owner.

1. Open **Settings → Team access** or **Workspaces**. Issue an operator or administrator key for the correct workspace. Give each reviewer a separate key. Viewer keys cannot approve work.
2. In the factory’s **Settings**, select **Choose default reviewer**. Choose a workspace key, **Runner owner only**, or **Team**. **Team** keeps the existing permissions, including authorized issue commands. Select **Save reviewer**. New runs inherit the selection.
3. To change a waiting run, open it and select **Assign review**. Save the reviewer. This change applies to the rest of this run. The activity log records the reassignment. A stale approval must be refreshed.
4. The reviewer opens **Inbox → For you** to answer questions, request changes or approve a stage. **All** includes decisions assigned to others. The owner retains access and handles publication, PR approval and merge.
5. If the assigned key is revoked, the runner owner takes over. To hand off to a replacement key, reassign any waiting runs and update the factory default.

Assigned reviews require the dashboard. A GitHub or Linear identity cannot stand in for a workspace key. Status and follow-up questions still work on the issue. Delegation does not change repository access, test requirements or release gates.

## Watch the team work

1. Open **Overview → Team office**. Desks come from your current blueprint. For teams larger than six, use the arrows to change floors. On a phone, swipe across the office.
2. Select a teammate or the latest activity below the desks. A green **Working** badge means that agent is active in a run. Parallel reviewers finish independently. A question, approval or blocker means the run is waiting.
3. If the agent has several assignments, choose a run number. Check the task, stage, provider and latest recorded events. Some commands take time without producing new events. An idle desk shows its last handoff when one is available.
4. Choose **Open run** for full reports, evidence or the next decision. Opening a desk leaves the run and all approvals unchanged.

Select **Work board** to switch from people to tickets. Each active run has one card. **In progress** shows work under way, **Up next** includes queued or blocked assignments, and **In review** shows runs waiting for a decision. Select **Floor** to return to the desks.

![Lens and Echo working in parallel on run 4. The open Lens screen shows git diff --check.](images/board.webp)

On the card, select **Lens** for the latest command, report or check and its age. Select **Echo** to inspect the accessibility review on the same run. A command can be quiet for a while. If the feed disconnects, live indicators pause until a fresh snapshot arrives.

During a self-hosted browser check, an authorized operator can choose **Watch live** on the agent screen. A saved screenshot or an earlier check has no live session. Select **Open run** to inspect the original evidence.

If you rename a teammate during a run, the original agent stays on the floor until that assignment ends. You can pause the animation, mute sounds or collapse **Team office** while work continues.

## Decide what kind of response to give

| You see | Next action | What happens |
| --- | --- | --- |
| A follow-up proposed by an agent | **Approve follow-up** or **Decline** | Queues a separate run or closes the proposal. The original run keeps its own status. |
| A question you understand | **Send answers** | Saves your decisions and reruns the current stage or parallel group with them. |
| An assumption you want to challenge | **Ask agent** | Starts a read-only conversation. The original decision stays open. |
| A spec or patch that needs work | Write feedback and select **Request changes** | Returns to the most recent editing group, or repeats the current group if no editing stage has run. |
| A result you accept | **Approve** | Advances past the current gate. Publishing requires its own authorization. |
| A ticket waiting on another | **Review blocking run** | Opens the prerequisite so you can see what it needs. |

**Ask agent** uses the selected agent’s account and consumes a runner slot. In a parallel review, choose the person you want to ask. The conversation is visible to workspace members. Only a submitted answer or change request gives the next agent instructions.

## Send feedback back to an agent

Suppose Lens reviewed a homepage change and you want Patch to try a different layout. Leave the approval open.

1. In **Inbox → Approvals**, open the thread. Ask Lens for a brief with the changes and acceptance checks, or use an existing reply from this review.
2. Select **Review feedback** under the reply. Check the recipient and edit the draft. Remove anything you don't want the agent to act on. To start with a blank draft instead, choose **Request changes** next to **Ask Lens**.
3. Select **Send back to Patch**. This queues the same run at Implement. Check the new revision when it returns for review. You can also cancel the draft to leave the run paused.

The button names reflect your blueprint. A change request returns to the most recent group that can edit files. Before the first edit, it repeats the current group. Parallel stages repeat together. You cannot use it to skip a review or move directly to Ship.

The draft stays in this browser tab until you reload or the decision changes. If the agent has questions, answer those first. Only an authorized reviewer can send changes. On older versions, open **Review**, enter your instructions in **Describe requested changes** and select **Request changes**.

If you already sent the run back and Patch asks what Lens recommended, choose **Use earlier feedback** below Patch’s question. Preview the reply and select **Use Lens’s reply**. If you started typing, **Append Lens’s reply** keeps your text. Edit the answer to fit 2,000 characters and select **Send answers**. This restarts Implement. Simply mentioning Lens doesn’t send the discussion to Patch.

## Ask an agent to find the next task

In a project started with `npx tinydept`, choose **New run → Advanced options → Review for improvements only**. Give the agent a narrow area to inspect.

> Look at keyboard navigation on the feedback board. Check existing runs for duplicates. Propose one small improvement with a file reference and a keyboard test.

The first enabled read-only agent reviews committed files in its own worktree. If every agent normally edits files, the first one runs with editing disabled. This one-stage review uses the project MCP server and skips external connectors, skills and scoring. It can conclude there is nothing to change.

Open **Inbox → Approvals** and select **Follow-up approval**. Check the source run, the evidence and the exact task. An agent may have inferred a problem from code without reproducing it. Verify any claims that matter before approving. **Approve follow-up** queues the saved pipeline in a separate worktree. **Decline** cancels the proposal. Neither action answers questions or approves work on the original run. A completion dependency waits for success. It doesn't bring the other run’s patch into the new checkout.

### Set project access

In **Settings → Project MCP server**, choose **Suggest** for human review (the default), **Observe** for read-only access or **Off** to disable these tools. **Autonomous** lets new manual runs queue work directly with `factory_create_run`, which can consume your plan allowance. Review-only runs, external clients, proposals with dependencies and `factory_propose_improvement` always require approval. The setting stays in local state. A project can receive five follow-ups in 24 hours, including declined proposals. Each run can create one follow-up, and that follow-up cannot create another.

Follow the [project setup guide](setup.md) to connect other Claude Code and Codex sessions. A local MCP client can launch `npx tinydept mcp` over stdio from the project folder or a linked worktree while the dashboard is running. Restart the client if you restart the dashboard. Connect only clients you trust with project history. The server exposes run titles, stage and tool events and blueprint structure. It provides no tools to approve, publish or change settings.

## Read a run’s usage

Open **Runs**, choose the run and expand **Usage breakdown**. Each row represents a CLI call. A retry, a scorer and a reply to **Ask agent** each use their own call. Parallel stages contribute separately. Work submitted by a follow-up has its own run total.

- **Claude estimate** uses the USD estimate returned by Claude Code. This is the model cost equivalent. Check your account for actual subscription charges or remaining allowance.
- **Factory rates** uses the rates saved with the run when the CLI supplies token counts without a price. For Codex, open **Settings → Cost estimates** and enter USD per million input and output tokens for the models you use. You can set a separate cached input rate. A blank cached rate uses the input rate.
- **Unpriced** means there was no usable estimate. **Partial est.** includes only priced calls. A stopped CLI can exit before reporting usage. Earlier runs keep the totals originally recorded.

Input already includes cached tokens. Reasoning tokens are part of output when reported. Adding those categories a second time would overstate usage. Only calls made by this run count here. Conversations in other terminals have their own usage, even if they connect to the same factory.

## Challenge assumptions early

Suppose the task says “update the homepage hero” and the spec only corrects pricing claims. Use **Ask agent** to find out how the spec writer chose that scope.

```text
Which part of my request told you to prioritize pricing accuracy?
What would change in the spec if the goal were a visual redesign?
Keep the run paused while we discuss it.
```

If the agent misunderstood the goal, give explicit direction in **Request changes**. For example, “Redesign the hero layout for mobile. Preserve the approved pricing copy. Include a keyboard check and a 390 px screenshot.” For future runs, enable **Clarify unclear requests in Inbox** on the read-only Triage agent.

## Review the spec

Read the intended outcome, the changes it rules out and the acceptance checks. Try to name one case where the proposed implementation might look right but still be wrong. On a feedback board, saving a list position can reopen a different request when the sort order changes. Ask for a check using the request's identity.

Approve once the agent can tell a passing result from a failing one. A question answered in Triage does not approve Spec.

## Recover interrupted work

- If a stage returns malformed questions, a plan or a review, Tiny Dept. asks for one read-only formatting repair. Check **Command activity** for the reason. A second invalid response pauses execution for a retry. The repair cannot answer your questions or replay the editor.
- For new project runs, a recognized subscription limit releases the running slot. The run stays queued and shows the next retry time. The retry schedule backs off from one minute to an hour and respects a reported reset time up to a day. Restarting preserves the timer. Use **Retry now** if capacity has returned. Repeated failures eventually need your attention.
- After a crash, reopen the project with `npx tinydept`. Tiny Dept. checks the pinned revision and worktree before continuing. The active group can restart in fresh stage worktrees, including repeated model calls. Completed groups and human approvals stay recorded. A review you have yet to approve stays paused.
- If an external action, publication or a local patch write might have been interrupted, inspect the activity, checkout and GitHub before retrying. Tiny Dept. avoids blindly repeating those actions. Keep any outside edits safe. Never delete a run worktree while its run is active.

## Review the patch

[Required verification](verification.md) brings the acceptance criteria, command output, reviewer findings, file changes and browser evidence into the run page. Check that the evidence matches the latest revision. If a check misses the behavior you care about, use **Recheck this patch** or **Request changes** before approving.

1. Open the run and find **Review and decide**. Expand each agent’s report to read the full findings.
2. Select **Review changes** and choose a file. For long diffs, use the arrows to move through 200 lines at a time. **Download patch** saves all files together, including binary changes.
3. Check any [visual evidence](verification.md) before you approve or request changes.

Use these questions to make your decision.

- Does the change stay inside the agreed scope?
- Which checks actually ran? Which were only suggested?
- Does the evidence cover the latest patch and the original failure?
- If you approve, will the next action publish anything?

For a local change, [apply the downloaded patch](shipping.md#apply-a-local-patch) after approval. If you need a GitHub pull request, read [Ship and follow up](shipping.md) before choosing the approval button. **Activity** gives the timeline across runs. Open one run for its full history.
