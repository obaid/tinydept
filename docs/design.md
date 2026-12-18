# Design your own factory

Start with a change your team shipped recently. Write down who clarified it, what evidence reviewers needed and where work came back for revision. Keep the steps that affected a decision. A one-person project and a product team can use different loops.

## Build the smallest useful loop

| Kind of work | A starting loop | Where a person decides |
| --- | --- | --- |
| Investigate a bug | Reproduce → Investigate → Report | Accept a diagnosis before commissioning a fix. Keep all stages read-only. |
| Fix a well-understood bug | Implement → Verify → Ship | Review the patch and regression evidence before publishing. |
| Change a user journey | Triage → Spec → Implement → Verify and Accessibility → Ship | Agree on behavior, then review the experience and the code. |

In **Blueprint**, choose **Add stage** or open an existing stage. **Agents** lets you edit the assigned worker, instructions, provider and model. Name the stage for the job and the agent for the person you want to address in the Inbox. You can change who does the job without changing the process.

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

## Use parallel work deliberately

**Across tickets**, use **Settings → Run settings** to choose one to four concurrent runs. The default is two. By default, waiting for an answer or approval frees a slot. Use [blockers](dependencies.md) for real dependencies.

**Inside a ticket**, open a stage and enable **Run in parallel with** the preceding stage. Up to four agents can review the same starting snapshot. A group has one approval. If a stage needs another stage’s output, run it later. Give parallel editors separate files. A failed group discards its temporary work and retry repeats the group.

For example, a code reviewer and accessibility reviewer can inspect the same patch together. Two editors changing the same navigation component are better scheduled in sequence.

## Choose instructions, skills or tools

- **Shared instructions** describe conventions every run should follow.
- **Skills** are reusable directions for selected stages. In **Skills**, use **Add skill** or **Import .md**, review the text, select stages and save. Try attaching the review checklist above to Verify.
- **References** are supporting files for a single task. Attach a mockup to that task instead of making every future stage read it.
- **MCP tools** let an agent get data or perform a specific action through a connected service. MCP stands for Model Context Protocol. For example, a design tool could provide the current spacing rules for one component.

In **Skills**, connect an approved server, select **Discover tools**, choose the individual tool and assign it to the stages that need it. **Before stage** runs with saved arguments. **During stage** lets the agent choose when to call it and what inputs to send. Save changes and inspect the next run's tool log. A read-only checkout does not prevent a tool from changing an external service. Prefer read-only tools for reviewers.

## Share and improve the process

For a folder-based project, review the shared YAML in Git. To share a **live queue** with teammates, use a team server and workspace membership. A team name in Skills is only a label. On a team server, an admin can save a loop in **Blueprint → Workspace loops** and make it the default for new factories. Existing factories keep their own settings.

Change one thing at a time. If reviews keep finding missing tests, add a regression-test requirement to the builder's instructions. Compare a few similar runs before and after. **Scorers** grade results against a rubric. **Benchmarks** replay a completed task from its original revision with a different primary agent configuration. Replays use quota, skip approvals and cannot publish. Judge the actual patches as well as the scores.

Only automate intake once you trust the manual loop. In **Automations**, try a narrowly scoped trigger. Check who can submit work, how often it runs and whose account will pay for the usage.
