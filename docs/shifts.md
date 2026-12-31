# Plan a shift and review the handoff

Give a manager a small batch of work, a deadline and a clear stopping point. When you return, open **Overview → Today** or **Manager** to see what needs your decision, what passed on each revision and what stayed on hold. Each factory has its own manager history and can have one active or paused shift.

## Start with a small batch

Suppose two tickets change keyboard navigation on a feedback board. A third touches billing. You want to review the keyboard changes together in the morning and handle billing yourself.

1. As the runner owner, open **Manager → Plan a shift**. Type or dictate the outcome. For example, “Check Back and Next with only the keyboard. Show which button has focus at both ends. Leave billing to me.”
2. Choose **Observe** for a read-only assessment of existing runs. Their ordinary schedule continues. Choose **Coordinate** to prioritize selected work, hold sensitive runs and optionally add tasks. Enter each new task on its own line. The brief describes the outcome. It does not create tasks or grant permission.
3. Select the runs. Keep the batch to 20 runs and new tasks combined. New issues arriving later stay outside this shift. A run already in progress may finish work it has started.
4. Keep **Rules only** for your first shift. This uses recorded facts without calling a manager model. For recommendations based on the brief, choose Codex or Claude Code, a model and a manager call limit. The manager uses its configured CLI. The stages keep their own providers.
5. Set **Stop by** within the next 24 hours and check the displayed time zone. For Coordinate, set **Run slots** and **Stop at ready count**. Try two slots and two ready items. The factory’s concurrency limit and review settings still apply.
6. Leave both extra permissions off for the first trial. Add any **Protected paths** as relative prefixes, one per line, such as `src/accounts/`. Use [repository access](design.md#connect-repositories-and-knowledge) to enforce which files agents can reach.
7. Choose **Preview shift**. Check the exact roster, expected approval stops, missing checks and sensitive work. Preview makes no manager calls and creates no runs. If a run or configuration changed, or ten minutes passed, preview again.
8. Choose **Start shift** to confirm. Keep the runner on an awake machine or [a running server](self-hosting.md). You can close the browser. The shift starts now.

To let two patches reach verification before you return, check the blueprint first. A required Spec approval will stop each run at Spec. A factory that reserves slots for pending reviews can also stop new work from starting. Approve only after reading the actual specification.

## Decide what to delegate

| Setting | What happens |
| --- | --- |
| Observe | The manager reports on the selected runs. It cannot create, reorder, ask or recheck. |
| Coordinate | Orders eligible work within the selected batch. Preserves dependencies and leaves unrelated runs in their normal queue. |
| Allow reviewer follow-ups | Can ask the waiting agent for a read-only opinion once per run. The question or approval still needs a person. |
| Allow supplemental checks | Can request one extra browser check per run for missing proof on the same patch when required tests passed and the existing verification policy allows it. The result waits for review. |
| Manager call limit | Caps manager model requests. Failed and discarded calls count. When exhausted, the runner continues eligible work under its existing rules. Stage work, including permitted follow-ups and checks, can still use subscriptions. |

A manager cannot approve work, remove blockers, weaken a check, publish a PR, merge or deploy. A model recommendation alone has no authority. The runner checks current permissions, assignment, revision and deadline before acting. It never treats a shared answer as a standing policy.

Tiny Dept. screens ticket text and known changes for sensitive work such as sign-in, payments, access control, deployments and migrations. It also flags external tool access, linked writes and unknown patch paths. Screening can miss issues. A path found after an edit can stop the next step, but cannot undo that edit. Use appropriate workspaces, grants and approval rules.

## Review the handoff

1. Open **Manager** and choose a shift. Check the reason it stopped. Read the journal for manager calls, actions and refusals. An older handoff is a snapshot. Open the linked run for its current state.
2. Review the changes and evidence for each ready item. A passing result applies to that revision alone. Test the combined change separately if two patches interact. A recorded video still needs someone to judge the behavior it shows.
3. If several runs have the same single open question, compare their context, select the exact recipients, write one answer and send. Only the selected runs receive it. A changed or assigned decision needs a fresh review. After a shift ends, answered runs return to the ordinary queue.
4. For a broken selector, missing preview or failed test, open the [verification results](verification.md) before requesting edits. Use the [Inbox](review.md#send-feedback-back-to-an-agent) for feedback or individual approvals.

**Pause shift** stops new dispatch while the deadline keeps running. **Resume** keeps the original limits. **Stop shift** ends manager authority. A running operation can finish before the next safe stopping point. Check the journal for work that settled late. To continue a parked run, open the shift and choose **Take over**. This returns it to ordinary scheduling, including its existing dependencies and gates. To abandon a task, cancel the run separately.

## Turn a correction into a behavior check

A queue can show the correct count while keyboard focus falls back to the page. Give reviewers a repeatable way to catch that mistake.

1. Open **Knowledge → Behavior checks → Add check**. Choose the stages that need the instructions, such as Verify and Accessibility.
2. Describe the starting state and expected result. For the board, load three requests with the first selected. Reach Next with Tab. Press Enter twice. The last item should be selected, Next disabled and Previous focused.
3. Include the reverse direction. Press Enter twice again. Verify that the first item is selected and Next has focus. Flag the misleading signal that the count alone can be correct.
4. Ask for a focus assertion after each transition and a recording on the same revision. Review and save. Start a new run and inspect its **Run configuration** to see the pinned version.

Checks guide the selected stages. To enforce behavior automatically, add a real regression test to the repository and require the test command in the blueprint. An agent replacing another at a selected stage receives that stage’s instructions. Edit, archive or restore a version for future runs, or choose **Download skill** to reuse the check through **Skills & MCP** in another factory.

Under **Review suggestions**, owners can inspect requested changes and repeated findings from recent runs. Open the sources, edit the proposal and choose a check, a project preference, a regression task draft or a required human decision. You can also dismiss it. An agent cannot approve a permanent rule for itself.
