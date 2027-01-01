# Design your own factory

Start with a change your team shipped recently. Write down who clarified it, what evidence reviewers needed and where work came back for revision. Keep the steps that affected a decision. A one-person project and a product team can use different loops.

**Want a first draft?** At setup, choose [Describe your workflow](setup.md#describe-your-workflow). To try a different process alongside your current one, [add a factory](team.md#add-a-factory-to-an-existing-project). Check the proposed stages, who can edit files and where work stops for your approval. You can adjust the saved pipeline in **Blueprint**.

## Build the smallest useful loop

Choose the factory’s **Verification environment** in **Settings → Run settings**. In a stage editor, use **Factory default** or choose Runner, Mola Core or Mola Cloud. In YAML, `verificationEnvironment` accepts `runner`, `mola-core` or `mola-cloud` under `config` and on individual agents. Omit it on an agent to inherit. [Connect and authorize Mola](verification.md#run-checks-on-mola) on each installation.

[Read the starter blueprint](https://tinydept.dev/examples/factory-loop.yaml) or open **Blueprint → Definition** in your factory.

| Kind of work | A starting loop | Where a person decides |
| --- | --- | --- |
| Investigate a bug | Reproduce → Investigate → Report | Accept a diagnosis before commissioning a fix. Keep all stages read-only. |
| Fix a well-understood bug | Implement → Verify → Ship | Review the patch and regression evidence before publishing. |
| Change a user journey | Triage → Spec → Implement → Verify and Accessibility → Ship | Agree on behavior, then review the experience and the code. |

In **Blueprint**, choose **Add agent** or open an existing stage. **Agents** lets you edit the assigned worker, instructions, provider and model. Name the stage for the job and the agent for the person you want to address in the Inbox. You can change who does the job without changing the process.

Expand **Profile** under an agent to check its instructions, tools, skills and recent reports. Open a report to see the run it came from.

## Teach agents what to verify

Use **Settings → Test suites** to [save commands and set the factory policy](verification.md#reuse-test-suites). In **Blueprint**, open a stage and choose **Verification policy** to run different checks there. For example, require a smoke test at Verify and report a slower compatibility check as advisory during Accessibility.

Open **Knowledge → Behavior checks** to [save a repeatable check](shifts.md#turn-a-correction-into-a-behavior-check) for selected stages. Owners can review suggestions from real corrections and decide what to keep. For automated enforcement, include the assertion in the test suite and require that command during verification.

## Connect repositories and knowledge

Suppose your web app and API live in separate Git repositories. The frontend agent needs to read the API contract. The backend agent only needs the API. A reviewer needs to see both results. You can run all three in the same factory.

1. Open the factory for the web app as the runner owner. Its existing checkout is called `primary`. Under **Blueprint**, create your stages. Enable **Allow edits in the run checkout** for each editor and put an approval gate on the review stage.
2. Have a trusted Git clone of the API on the machine running Tiny Dept. Check out the revision you want. In **Knowledge → Add repository**, enter `api` and the absolute path to the clone, such as `/srv/projects/api`. Select **Add to matrix**. For Docker, use the path visible to the dashboard server. Tiny Dept. needs access to Git metadata to create detached worktrees.
3. In **Agent access**, choose the permission for each stage and repo. A new linked repo starts with **No access**. **Read** allows listing and reading tracked text files. **Write** includes read access and lets the agent prepare edits in that run. Only editing stages can receive **Write**. Give each enabled editor at least one writable repo.

| Agent and stage | primary | api |
| --- | --- | --- |
| Pixel · Frontend | Write | Read |
| Forge · Backend | No access | Write |
| Lens · Inspect | Read | Read |

![Agent access for Relay. Pixel can edit the web app and read the API, Forge can edit only the API, and Lens can read both.](images/access.webp)

Select **Save knowledge** to keep these assignments. To include a reference file in the next run, follow the steps below.

## Assign knowledge to stages

A file source supplies the committed text of an existing document. A written note records a decision that your team wants specific agents to remember. For a checklist that tells an agent how to work, use [a skill](#choose-instructions-skills-or-tools). For a required human decision, use [an approval rule](#save-project-memory-and-approval-rules).

1. In **Knowledge → Knowledge sources**, select **Add source**. Choose **File · api**, enter “Response format” as the title and enter `docs/contract.md` as the path. The file must be committed in the API repo.
2. Select **Frontend** and **Inspect**. Each recipient needs read or write access to `api`. Click **Add source** in the editor.
3. Choose **Add source** again. Select **Written note**, name it “Request IDs” and enter “Preserve existing request IDs when a member edits a request.” Select **Backend**, then **Add source**.
4. Select **Save knowledge**. Check the version at the bottom of the page. Open **Agents → Profile** to see each stage’s sources and permissions.

![Knowledge sources for Relay. The Backend stage receives a written note, while Frontend and Inspect receive the committed response format.](images/knowledge.webp)

## Review a change across repos

1. Create a small run. Ask the web editor to update a form and the API editor to update validation. Editors in parallel see the same starting revisions. A later reviewer sees both sets of changes after the group succeeds. If edits conflict, the group stops without applying either result.
2. Open the run and expand **Repositories & knowledge** for the grants, revisions, worktrees and reference material. The activity log shows repository tool calls.
3. When a linked repo has changes, open **Review changes** for each alias and select **Download patch**. Apply each patch to a clean branch at its recorded commit. Previews and automated tests cover the primary repo. Run your integration checks on the combined changes and publish the branches separately.

### What stays private and what travels

- **One factory at a time.** Local paths, grants and notes stay in this installation’s database. Other factories in the same project need their own assignments. A shared YAML file or a generated blueprint cannot add a checkout. The owner manages the stage configuration once this library is saved. Permissions follow the stage name, including when its agent or model changes. Renaming a stage clears its assignments. Reassign its sources and access in **Knowledge**.
- **Run snapshots.** Queueing freezes the permissions and written notes. When work begins, Tiny Dept. pins each used checkout’s committed revision and reads file sources at that revision. It ignores uncommitted edits. Update the local clones yourself before starting work. A reference file stays pinned even if an editor changes that file during the run. To revoke access for an existing run, cancel it and create a new one after saving.
- **Scope.** Linked repositories or restricted primary access put the agents in an empty working directory with stage-specific file tools. Tiny Dept. checks each request. No direct shell is provided. Symlinks, submodules, binary content, environment files named `.env` or `.env.*`, Git metadata and Tiny Dept. state are excluded. Treat all other tracked content as shareable with the assigned provider. Keep secrets out of source control and notes.
- **Shared context.** Stages can share reports, answers and evidence. Workspace members can view run content and sources. Separately connected MCP tools retain their own permissions. Use separate trusted workspaces for confidential projects. Existing single-repo factories keep their usual tools until you link a repo or restrict access.
- **Limits.** Up to six extra repos and 24 sources per factory. Each source holds up to 8,000 characters with 32,000 total. File tools read UTF-8 text up to 512,000 bytes and replace complete files up to 48,000 characters within a 60,000-byte request. Stages have 120 repository tool calls. Scoped runs do not support benchmark replay.
- **Delivery.** Preview and automated checks run on `primary`. Changes to a linked repo disable one-click GitHub publishing for the whole run. A read-only linked repo still allows normal primary-only publishing. Grants never authorize a push.

## Choose a model for one stage

For example, you can give the planning stage a specific Codex model while keeping Claude Code for implementation.

1. Open **Blueprint → Spec** or select the planning agent under **Agents**.
2. Set **Coding CLI** to **Codex**. Changing providers resets this stage’s model.
3. Open **Model** and choose a listed model, leave **CLI default** selected, or select **Custom model ID** and enter the exact ID that your CLI accepts.
4. Select **Save changes**. New runs use the saved choice. Queued and active runs keep their original settings.

Tiny Dept. asks the runner’s CLI for choices without sending a task. Isolated Codex workers show the catalog bundled with the worker. If discovery fails, the picker labels common suggestions. Your plan and workspace determine which models you can actually use. A Claude Code alias such as `sonnet` can change versions over time. Choose a versioned ID to pin a model.

The same picker is available for a judge under **Scorers** and for the primary agent in **New benchmark**.

## Give each agent a clear handoff

Specify the input, the decision, what the next agent needs and when to stop. A read-only reviewer could use this brief.

```text
Review the patch against the approved acceptance criteria.
For each criterion, report the evidence and what is still untested.
Separate checks you ran from checks you recommend.
If the UI changed, check keyboard access and a phone-width layout.
End with the most important remaining risk and a recommendation.
```

Enable **Allow edits in the run checkout** only where you expect changes. A writing stage must leave a patch. Give Triage permission to ask questions. Use **Require approval** when a bad decision would waste work or affect users. End with a recognizable result, such as a patch and a rollout plan.

## Save project memory and approval rules

A project memory is a preference the runner owner has reviewed. An approval rule makes the runner wait for a person. A note saying “always approve this change” has no authority to release a gate.

1. In **Inbox → Answered**, open a submitted reply and select **Remember for future runs**. Alternatively, open **Settings → Project rules → Add memory**.
2. Rewrite the reply as a reusable instruction. For example, “Keep keyboard focus on the selected request when filters clear.” Remove personal details and secrets. The text is visible to this factory and sent to the selected agents.
3. Choose **All stages** or one stage. Limit the source to manual runs or automations and agent runs if needed. Select **Save memory**. The original answer stays on the run.
4. For a mandatory pause, choose **Add approval rule**. Enter a reason, select the stage and source, then **Save approval rule**. A protected optional stage runs even when the task asks to skip it. Parallel reviewers pause once together.
5. Start a new task. Open **Run configuration** to see the snapshot. Check the approval reason in the Inbox. Existing blueprint gates, verification and publishing permissions still apply.

![Project rules for Relay with a sign-in preference and a required review after Spec.](images/rules.webp)

For the feedback board, save “Keep the public board readable without signing in. Only members can vote.” Choose **Spec → All runs** to give Quill that context. For a separate approval rule, select **Pause after → Spec** and **Source → Automations and agent runs**. A new issue from an automation must now pause after Spec, even if you remove that pause from the blueprint. A manual task keeps its normal blueprint approvals.

**Check the result.** Compare the rules in **Run configuration** on an earlier run and a new one. The memory supplies guidance. The approval rule decides when to pause. [Review ownership](review.md#delegate-a-review) decides who can respond.

Rules save separately from the blueprint in this factory’s local database. They stay with this installation. Back up that database when moving machines. New runs use the rules in force when they enter the queue, including blocked runs. Benchmarks and read-only improvement reviews use their own workflows.

Use **Edit rule** to revise or archive a rule. **Version history** shows up to 30 earlier versions. Under **Archived rules**, choose **Review and restore** to bring a rule back. Up to 32 rules can be active and 128 can be stored. Before removing or renaming a protected stage, edit or archive the matching approval rule. Update any stage-specific memories too.

## Use parallel work deliberately

**Across tickets**, use **Settings → Run settings** to choose one to four concurrent runs. The default is two. By default, waiting for an answer or approval frees a slot. Use [blockers](dependencies.md) for real dependencies.

**Inside a ticket**, open a stage and enable **Run in parallel with** the preceding stage. Up to four agents can review the same starting snapshot. A group has one approval. If a stage needs another stage’s output, run it later. Give parallel editors separate files. A failed group discards its temporary work and retry repeats the group.

For example, a code reviewer and accessibility reviewer can inspect the same patch together. Two editors changing the same navigation component are better scheduled in sequence.

## Choose instructions, skills or tools

- **Shared instructions** describe conventions every run should follow.
- **Skills** are reusable directions for selected stages. In **Skills & MCP**, use **Add skill** or **Import .md**, review the text, select stages and save. Try attaching the review checklist above to Verify.
- **References** are supporting files for a single task. Attach a mockup to that task instead of making every future stage read it.
- **MCP tools** let an agent get data or perform a specific action through a connected service. MCP stands for Model Context Protocol. For example, a design tool could provide the current spacing rules for one component.

In **Skills & MCP**, connect an approved server, select **Discover tools**, choose the individual tool and assign it to the stages that need it. **Before stage** runs with saved arguments. **During stage** lets the agent choose when to call it and what inputs to send. Save changes and inspect the next run's tool log. A read-only checkout does not prevent a tool from changing an external service. Prefer read-only tools for reviewers.

## Share and improve the process

For a folder-based project, review the shared YAML in Git. To share a **live queue** with teammates, [choose a deployment and issue workspace keys](team.md#invite-a-reviewer). A team name in **Skills & MCP** is only a label. On a team server, an admin can save a loop in **Blueprint → Workspace loops** and make it the default for new factories. Existing factories keep their own settings.

Change one thing at a time. If reviews keep finding missing tests, add a regression-test requirement to the builder's instructions. Compare a few similar runs before and after.

- **Metrics** includes runs created in the selected period. Select **Success rate** to see the completed and failed counts. Queued, blocked, paused and cancelled runs stay out of that percentage. A completed run can still have a low quality score.
- **Scorers** grade future runs after the final stage. Choose **New scorer**, describe what deserves a high score and set a passing threshold. For a keyboard fix, ask the scorer to check where focus lands and whether a test covers it. A failing score is advisory.
- **Benchmarks** replay a completed pipeline task from its original Git revision in a separate checkout. Choose **New benchmark**, select a task and optionally change the primary agent’s CLI or model. The replay uses the current blueprint and scorers. Improvement reviews and previous replays are excluded. Replays consume quota and skip approvals. They cannot publish. Compare the patches alongside the scores.

Only automate intake once you trust the manual loop. In **Automations**, try a narrowly scoped trigger. [Set up and test a trigger](automations.md). Check who can submit work, how often it runs and whose account will pay for the usage.
