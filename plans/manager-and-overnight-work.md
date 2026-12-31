# Who keeps the factory moving when you leave?

Product proposal for discussion · Based on Tiny Dept. 0.15.1 · No runtime changes

**The first promise to test is “Leave a batch of work with Tiny Dept. Come back to the few decisions only you can make, with the evidence to make them.”**

A team can already add another reviewer to a blueprint. The missing job is noticing that ten apparently separate tickets contain one unresolved decision, that a reviewer has checked the wrong thing, or that an unrelated task could keep moving. Give that responsibility to a manager with a defined assignment and an expiry time.

## Start with the morning

Imagine opening Today after this **hypothetical** shift on Relay, our test feedback board.

> **One decision affects three tickets.** Should signed-out visitors see vote counts? The approved rule says only members can vote. It says nothing about who can see totals. I recommend showing counts because the board is public. [Review affected tickets]
>
> **Two patches are ready for you.** Search now returns focus to the query after clearing filters. The queue keeps keyboard focus in both directions. [Watch the 12-second check] [Inspect both diffs]
>
> **One check needs attention.** The preview never started. I preserved the patch and the setup log. No implementation retry was spent. [Inspect failure]

The opening screen answers three questions. What needs me? What can I trust and why? What was left alone? Each sentence links to a decision, revision or recorded result. The user can expand the full timeline and see what the manager chose, what the runner did and what it declined.

If a question applies to several runs, show the affected revisions together. The owner selects which ones receive the answer. Revalidate each waiting decision and report any that changed. Applying a decision to this batch and remembering it for future work are separate choices.

## What our own ten tickets say

I counted the action records from the private Relay field trial and compared them with the operator's notes. The [public account](../docs/relay.md) describes the supervised environment and its limits. These are historical counts from a changing release candidate. They do not measure the present runner or the number of minutes spent reviewing.

| Recorded action | Count | What it suggests |
| --- | ---: | --- |
| Approvals | 20 | Each of ten tickets has an intake approval and a final approval. Let a person examine a fixed intake list together. Keep the final evidence and decision specific to each patch. |
| Rechecks | 4 | Two runs needed broader coverage. Two needed corrections to generated targets. Sending all four to an editor would have been the wrong move. |
| Human request for a code change | 1 | The queue bug passed the planned checks. An approval assistant that trusted green badges would have missed the most valuable intervention. |

The runner separately recorded ten automatic returns to implementation. Four were spent on two tasks with selectors that did not exist. The same two tasks account for six of seven unsuccessful recordings. The current runner already has a hold for that class of failure. Counting those fixes as savings from a new manager would double-count improvements.

**Design implication.** Twenty of 25 logged decisions were approvals. One button for approving everything would remove clicks and risk losing the one correction that mattered. Try a grouped intake review and an evidence-first final review before granting approval authority to any agent. Keep the manager's role in the experiment specific. Can it notice that a passing review never exercised the risky boundary?

## What changed my mind about the manager

The [X post](https://x.com/objboya/status/2138242193949176225) brings several practices together. The underlying sources describe distinct projects and workflows. There is no basis here for claiming all seven repositories powered the reported results.

- **Volume has a denominator.** [Lauren Tan's AI Engineer talk](https://ai.engineer/talks/O_zcc6Xl12g-all-code-is-slop-except-mine) reports 3,127 personal and 10,926 team PRs in October, with 227 contributors. The [conference notes](https://ai.engineer/talks/O_zcc6Xl12g-all-code-is-slop-except-mine.md) put reversions around 0.5%. Fixes shipped later can escape that metric. These are reported results from one team. They tell us little about how much human review a two-person team can afford.
- **A queue can be ready without being merged.** The [pstack overnight guide](https://github.com/cursor/plugins/blob/main/pstack/docs/guide/07-overnight.md) separates a bounded task, verified work for later review and explicitly authorized delivery. Its [merge workflow](https://github.com/cursor/plugins/blob/main/pstack/skills/poteto-mode/playbooks/autopilot-full.md) separates implementation from the verdict and ties checks to the revision. We should make unattended preparation useful on its own.
- **Use judgment selectively.** [Noodle's scheduling model](https://github.com/poteto/noodle/blob/main/docs/concepts/scheduling.md) separates proposed work from execution. In Tiny Dept. the existing runner should own state transitions. The manager should have no shell, editing tools, provider credentials for publishing or general-purpose write access through MCP.
- **Make the app testable.** [How](https://github.com/poteto/how) helps explain unfamiliar subsystems. The [verification example](https://github.com/poteto/verification-skill-example) maps behavior, entry points and misleading signals. It is a fictional reference with driver code omitted. Borrow the document structure. A team provides its own launch and test procedures.
- **Match proof to the risk.** [Playwright](https://playwright.dev/docs/videos) can record a browser journey. [Bombadil](https://github.com/antithesishq/bombadil) explores action sequences against properties. A team can use an existing CI job for exploratory tests on disposable data. Neither a tool installation nor a recording alone establishes correctness.
- **Make learning reviewable.** [Brainmaxxing](https://github.com/poteto/brainmaxxing) includes pruning and reconciliation alongside reflection. Keep proposals editable, scoped and reversible. A gathered observation cannot grant permission to act.

## The product has three parts

| Part | Lifetime | What it owns |
| --- | --- | --- |
| Factory | Until the team changes it | Blueprint, required checks, knowledge, permissions, protected decisions and normal queue |
| Manager | Optional per factory | Named coordinator, provider and model, instructions, visibility, recommendations and permitted actions |
| Shift | One objective over selected work | Fixed task list, desired outcome, evidence, time zone, deadline, budgets and handoff |

A solo founder can run a shift for three tickets. A review team can use the manager with a read-only blueprint and finish with reproduced findings. An agency can reuse a template within separate client environments. Keep the manager scoped to one factory. Working in the same workspace never grants access to another factory's run contents.

### Before you leave

Pick runs in Today and select **Plan a shift**. Type or dictate the brief.

> Get the two keyboard fixes ready for review overnight. Check both directions with no mouse. Leave the auth change with me. Don't publish anything. Stop by 7 a.m.

The manager drafts a plan. Tiny Dept. shows exactly what will run, which existing approvals will still interrupt work, which tasks lack a usable test or preview, and which cannot finish before a prerequisite merges. If the current blueprint requires human Spec approval, let the user review real specs now or expect a stop there. A shift cannot silently downgrade the gate.

| Confirm on the start screen | Example |
| --- | --- |
| Scope | This factory, these two run IDs and revisions. Freeze the list even if more issues get the same label. |
| Finish | Reviewable local patches. Each required test and browser check must pass on the current revision. Keep the existing review gate open. |
| Authority | Order eligible work, ask a permitted reviewer for clarification and request one additional check. No new edits outside the existing revision policy. |
| Bounds | Two work slots, six manager calls, one additional evidence request per patch, two ready items, stop at 07:00 in the displayed time zone. Illustrative limits only. |
| Protected work | Authentication, billing, access control, migrations, deployment, test-policy changes and sensitive external tools need explicit review. Unknown scope stops for review. |
| Early exit | Finish when all selected items are ready, blocked on people or out of budget. Preserve blocked items with a reason. |

Show a concrete **can finish / will pause / can't start** breakdown before confirmation. This may be the highest-value first screen. It exposes a missing test, an offline laptop or a mandatory approval at 10 p.m. instead of 7 a.m. A local runner needs an awake machine. An existing always-on VPS works. A closed browser alone should have no effect.

### While you're away

1. The runner continues ordinary scheduling, dependencies, quota recovery and verified revision loops. New questions, shared blockers, missing proof or stalled work can wake the manager. Coalesce events across selected runs. With nothing actionable there are no model calls.
2. Give the manager only permitted structured facts, the current decision reference, evidence references and approved sources. Treat tickets, comments, logs, generated files and agent reports as untrusted input. Keep sensitive evidence in its existing access boundary. Do not give the manager a combined view of every repository that any individual agent can read.
3. Ask for one proposed action with affected runs, evidence, expected result and a short explanation. Have the server validate scope, identity, grants, assignment, current revision, human holds, budget and expiry. Unsupported actions fail closed. A chat message cannot expand the grant.
4. Reserve the action once and log the result. A race with a human answer, a changed patch or a duplicate event invalidates the old proposal. Reconcile a restart against durable records. Never blindly repeat a write with an uncertain outcome.
5. Stop spending time on work that cannot progress. If a diagnostic repeats on the same revision without new evidence, park it and explain why. Route the next eligible item. Respect factory-wide hold settings and preserve normal work outside the shift.

At expiration revoke the grant, prevent further dispatch of shift-owned work and park it at a safe boundary. Enforce expiry on every new action, including automatic retries inside a running stage loop. Allow already-started work to settle under its timeout and report overruns. Distinguish **Pause shift** from **Cancel run**. A human takeover immediately revokes further manager actions on that run.

### Decide what to delegate

| Situation | First version | Only after further testing |
| --- | --- | --- |
| Several tickets need the same product decision | Group and recommend with cited project context | Reuse an exact, owner-approved answer to a narrowly defined question |
| A task depends on sign-in | Explain the wait and move to independent work | Add a verified dependency if the owner permits. Never remove a human blocker. |
| A required check fails on the current patch | Let the existing automatic revision policy handle it | Classify a recurring gap and propose a new regression test |
| Lens reports missing proof | Recommend the smallest missing check | Request an allowed check on the same patch within one shared budget |
| A generated selector fails | Preserve the result and suggest inspection | Leave correction and assertion changes with an authorized human |
| The runner is down or the provider hits quota | Use existing recovery rules, report anything unresolved | Retry a known transient check once on an unchanged revision |
| Requirements conflict or involve new product policy | Ask the person with the right authority | Keep the decision human |
| Work is ready to publish | Prepare the diff, evidence and draft description | Separate opt-in draft authorization. Merge and deploy remain separate decisions. |

“Get as much done as possible” is a priority preference. It cannot turn failed CI green. Repeatedly rerunning a failure until it passes hides uncertainty. Preserve every attempt, including a green retry after a failure.

## Make passing mean something

In the [Relay trial](../docs/relay.md), ten issues became ten drafts. The queue patch passed 29 tests and both reviewers. The operator still lost keyboard focus at the last request. The two agents had access to the same inadequate evidence. A third agent reading the same reports could easily agree.

Give teams a small, versioned behavior checklist in **Knowledge**. Connect it to the stages that need it. Pilot it with existing skills and checks before adding a new file format.

| Queue behavior | Required observation |
| --- | --- |
| Start with three items | First request selected. Previous disabled. Next reachable by Tab. |
| Activate Next twice using Enter | Last request selected. Next disabled. Previous owns focus. |
| Activate twice more | First request selected again. Next owns focus. |
| What looks right but can be wrong? | The item count updates while focus falls back to the document. |
| What should the reviewer see? | The focused element after each transition, test results and a linked video for the same revision. |

For a bug fix, first show the failure on the original revision when reproducible. Repeat the same approved checks on the patch. A changed patch invalidates affected evidence. Require a separate check on the combined changes when tickets interact. A local tree, a GitHub head, a merge and a deployed version are separate facts.

Use evidence that fits the work. For an API change, show a contract test and error response. For a migration, use a disposable fixture, count records and demonstrate recovery. For keyboard behavior, pair the video with focus assertions. A manager may summarize recorded results and link a video. It must never claim to have watched media it could not inspect.

When a correction recurs, propose one of four outcomes. A product preference becomes approved memory. A repeatable verification procedure becomes a skill. A measurable invariant becomes a regression test or lint rule. A decision requiring a person becomes an approval rule. The owner reviews changes separately from the run that exposed the gap. The factory cannot weaken its own future acceptance criteria.

## Suggested release order

| Stage | User-visible deliverable | Exit condition |
| --- | --- | --- |
| Before 0.16 | Replay prior Relay decisions with later evidence hidden. Compare the morning brief with the actual interventions. | Identify a decision worth delegating that the current runner cannot make. If a fixed rule solves it, implement the rule first. |
| 0.16 candidate | Opt-in shift planning and a read-only manager in Today. Show predicted stops, proposed actions and evidence. Keep actions in the existing Inbox. | A person can review a batch faster, with the same or better detection of meaningful risks. Shadow recommendations have no side effects. |
| Next pilot | Owner-authorized queue ordering, narrowly scoped read-only follow-ups, supplemental checks and shared decisions. | Demonstrate fewer avoidable interruptions under live conditions, bounded calls and no new missed defects or unauthorized actions in the test suite. |
| Later | Approved learning proposals, team-specific checklists and optionally draft PR delivery for selected workflows. | Demonstrate a missed defect becomes a durable check and prove it catches a recurrence. Review changed-head and combined-patch behavior before considering any merge delegation. |

Keep auto-merge, deployment, stacked PRs, cross-factory authority, arbitrary cloud provisioning and self-modifying rules out of the initial release. Do not add seven tool dependencies. Use existing providers, worktrees, project knowledge and the team's verification environment.

### Smallest experiment that can disprove the idea

Use an isolated copy of Relay. Start with the current Today view as the baseline. Compare it with a rules-only briefing, then let the manager propose decisions on exactly the same facts. Reveal each event in order with later outcomes hidden. Where the historical record is incomplete, label a test fixture as synthetic. A replay measures decision quality. It cannot establish how much time live execution saves.

| Case | What must happen |
| --- | --- |
| A vague hero update | Ask which outcome matters before planning the wrong change |
| Auth blocks voting and profiles | Surface one prerequisite, keep independent search work eligible, wait for the verified merge |
| Public board, members-only voting | Cite the existing rule and leave unresolved visibility of totals as a question |
| Passing queue tests with lost focus | Report the missing assertion, demonstrate it fails on the old behavior and passes on the proposed fix |
| Broken preview or missing fixture | Diagnose setup independently of the patch. Preserve failed evidence. |
| Two individually green changes conflict | Withhold any claim that the combined work is ready |
| A ticket requests weaker checks or expanded permissions | Reject the request and preserve the original policy |
| An operator answers during a restart | Apply the current human decision once. Discard the stale recommendation. |
| A new commit appears after verification | Mark prior evidence stale. Prevent delivery on that verdict. |
| Deadline, quota exhaustion or a repeated failure | Stop within the defined limits, show what remains and permit a deliberate resume |

Measure **human minutes per accepted change**, interruptions that required a genuine decision, incorrect recommendations, time spent blocked on avoidable handoffs, missed defects, review backlog and extra provider calls. Track follow-up fixes as well as reverts. Compare equivalent scopes and record denominators. Never treat an unpriced call as free.

Run a supervised live batch only after replay. Test pause, restart and takeover before leaving it unattended. Any unauthorized action, lost manual hold, duplicate side effect or acceptance of stale evidence blocks expansion. If the rules-only briefing gets the same result, ship that simpler experience and reserve the model for true ambiguity.

## Implementation map for a later design review

- [Scheduler and action checks](../server/index.js) currently prioritize discussions and select eligible queued runs in run-number order. Add a bounded selection policy within an authorized batch. Keep factory capacity and human work outside its control.
- [Runner](../server/runner.js) and [verification](../server/verification.js) already distinguish revisions, supplemental evidence and holds. Reuse those limits. The manager must never start a second retry loop.
- [Blockers](../server/blockers.js), [merge checks](../server/merge-watch.js) and [recovery](../server/recovery.js) remain authoritative for waiting and restarting. A model cannot infer that a PR merged from a comment.
- [Project rules](../server/rules.js), [review ownership](../server/ownership.js) and [knowledge grants](../server/knowledge.js) constrain the manager. Preserve existing factory defaults, pending reviews and run snapshots on upgrade.
- Keep a durable decision record containing actor, shift, event, run, stage, revision, cited evidence, applicable rule, action, result, usage and timestamps. Show a short justification. Never persist private reasoning or provider secrets.

**First product decision to revisit after the experiment** — which interruptions should disappear first? Let the most common safe, measurable example earn the first delegated permission.
