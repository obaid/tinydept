# Design your own factory

Start with a change your team shipped recently. Write down who clarified it, what evidence reviewers needed and where work came back for revision. Keep the steps that affected a decision. A one-person project and a product team can use different loops.

**Want a first draft?** At setup, choose [Describe your workflow](setup.md#describe-your-workflow). To try a different process alongside your current one, [add a factory](team.md#add-a-factory-to-an-existing-project). Check the proposed stages, who can edit files and where work stops for your approval. You can adjust the saved pipeline in **Blueprint**.

## Build the smallest useful loop

[Read the starter blueprint](https://tinydept.dev/examples/factory-loop.yaml) or open **Blueprint → Definition** in your factory.

| Kind of work | A starting loop | Where a person decides |
| --- | --- | --- |
| Investigate a bug | Reproduce → Investigate → Report | Accept a diagnosis before commissioning a fix. Keep all stages read-only. |
| Fix a well-understood bug | Implement → Verify → Ship | Review the patch and regression evidence before publishing. |
| Change a user journey | Triage → Spec → Implement → Verify and Accessibility → Ship | Agree on behavior, then review the experience and the code. |

In **Blueprint**, choose **Add agent** or open an existing stage. **Agents** lets you edit the assigned worker, instructions, provider and model. Name the stage for the job and the agent for the person you want to address in the Inbox. You can change who does the job without changing the process.

Expand **Profile** under an agent to check its instructions, tools, skills and recent reports. Open a report to see the run it came from.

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
