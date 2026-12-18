# Review work in the Inbox

Use **Runs** to see everything in progress. Use **Inbox** when you want to know which decision will move a ticket forward. A run can pause several times. Each pause has a different purpose.

## Decide what kind of response to give

| You see | Next action | What happens |
| --- | --- | --- |
| A question you understand | **Send answers** | Saves your decisions and reruns the current stage or parallel group with them. |
| An assumption you want to challenge | **Ask agent** | Starts a read-only conversation. The original decision stays open. |
| A spec or patch that needs work | Write feedback and select **Request changes** | Returns to the most recent editing group, or repeats the current group if no editing stage has run. |
| A result you accept | **Approve** | Advances past the current gate. Publishing requires its own authorization. |
| A ticket waiting on another | **Review blocking run** | Opens the prerequisite so you can see what it needs. |

**Ask agent** uses the selected agent’s account and consumes a runner slot. In a parallel review, choose the person you want to ask. The conversation is visible to workspace members. Put your final decision in the answer or review action so subsequent agents can act on it.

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

## Review the patch

Open the run and inspect **Review changes**, each agent's report and any [visual evidence](verification.md). Use these questions to make your decision.

- Does the change stay inside the agreed scope?
- Which checks actually ran? Which were only suggested?
- Does the evidence cover the latest patch and the original failure?
- If you approve, will the next action publish anything?

If you need a GitHub pull request, read [Ship and follow up](shipping.md) before choosing the approval button. **Activity** gives the timeline across runs. Open one run for its full history.
