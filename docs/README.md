# What is a software factory?

Tiny Dept. is free for [personal, noncommercial use](license.md). Work for an employer, a client or an organization requires separate written permission.

A software factory is a repeatable way to turn a request into a tested change, release it, and learn whether it helped. In Tiny Dept., you set the process for your project. Agents do specific jobs within it. You decide what counts as success and where work needs your approval.

Want your agent to do the setup? Copy the [local prompt](agent-setup.md#local-setup), [VPS prompt](agent-setup.md#vps-setup) or [team prompt](agent-setup.md#team-setup) into your project chat. [Compare the three modes](team.md#choose-where-to-run) if you are unsure.

New to the public beta? [Try a practice run](quickstart.md), [read the Relay field test](relay.md) or [send feedback](feedback.md).

## Why use one?

Imagine a customer reports that refreshing a feedback board loses their place. You could ask an agent to fix it. But who decides whether the selection should survive a refresh, a new session, or a shared link? Who checks the result on a phone? How will you know the deployed fix worked?

A factory gives each question a place in the process. Once you have a good answer to “How do we review changes to this board?”, you can reuse it on the next ticket. Each run keeps its own work, decisions and evidence.

**Start with work you can check.** A reproducible bug or a small improvement is a good first run. If the team is still deciding which customer problem matters, talk to users first. Give the factory a concrete question when you have one.

## Follow one change

| Stage | What happens on the feedback board |
| --- | --- |
| Triage | Scout asks which state should survive a refresh. You choose the selected request on this device. |
| Spec | Quill defines a passing check and what happens if the request was deleted. You review the scope. |
| Implement | Patch edits the board in a separate Git worktree. |
| Verify | Lens checks the refresh behavior while Echo reviews keyboard navigation. You inspect the changes and evidence. |
| Ship | Comet prepares a summary, rollout and rollback plan. You decide whether to publish the change. |

After release, repeat the original steps on the deployed version. If the board restores the right request but loses keyboard focus, record that observation and turn it into the next task. **That return from real use to a new decision closes the loop.**

## What belongs where?

| If you want to… | Use… |
| --- | --- |
| Change how this team handles every ticket | The **blueprint**, the saved order of stages and approval points |
| Give one stage a job, model or permission | An **agent**, the named worker assigned to that stage |
| Give each agent its own repo permissions, decisions and API contracts | [Knowledge and repository access](design.md#connect-repositories-and-knowledge) |
| Reuse your team's review checklist | A **skill**, instructions you assign to selected stages |
| Supply a screenshot or brief for one change | A **reference** attached to the task |
| See the work on one ticket | A **run**, one execution with a checkout, history and result |
| See which decision will unblock other tickets | [Today and the Inbox](review.md#start-with-today) |
| Watch two agents check one change | The [work board](review.md#watch-the-team-work) |
| Reuse a decision from an earlier ticket | [Project memory](design.md#save-project-memory-and-approval-rules) for the relevant stages |
| Require human approval for automated requests | An [approval rule](design.md#save-project-memory-and-approval-rules) for that source |
| Give a reviewer responsibility for a run | [Review ownership](review.md#delegate-a-review) on a shared installation |

## How to tell whether it helps

Pick one recurring type of change. For the next few tickets, note how long it took to reach a reviewable patch, how many times you sent work back and what users reported after release. Count the time you spent reviewing, too. More completed runs can still mean more work for you.

If every spec needs the same clarification, improve the task template. If the same bug escapes twice, add a check. If a stage never changes a decision, try removing it. Make one change at a time so you can tell what helped.

## When several runs need you

Open [Manager](shifts.md) to check a batch of runs before you leave. Start with Observe. If the handoff helps, try Coordinate with two tasks and a deadline. Read the evidence behind each result, answer repeated questions together and turn corrections into checks for the next batch.

## Choose a starting point

- **Just exploring?** [Run a practice project](quickstart.md) from a failing check to a working patch.
- **Ready to use your own code?** [Set up a project](setup.md) and [create your first run](first-run.md).
- **Already running?** [Review work in the Inbox](review.md), [set up test suites](verification.md#reuse-test-suites), [verify a change in the browser](verification.md#try-the-app-in-the-dashboard) or [ship and follow up](shipping.md).
- **Connecting GitHub, Linear, Jira or Slack?** [Connect your tools](integrations.md).
- **Want tasks to arrive automatically?** [Set up a webhook, schedule or polling rule](automations.md).
- **Organizing a backlog?** [Connect dependent tickets](dependencies.md) and [design a team pipeline](design.md).
- **Different workflows for the same repo?** [Add a second factory](team.md#add-a-factory-to-an-existing-project) and [draft a blueprint](setup.md#describe-your-workflow) from a description.
- **Managing several projects?** [Open a team dashboard](team.md) or [keep one project running on a VPS](self-hosting.md).
- **In a terminal?** [Check commands and flags](cli.md).
- **Moving or retiring a project?** [Manage project data and backups](maintenance.md).
- **Stuck?** [Find the next step](troubleshooting.md).
