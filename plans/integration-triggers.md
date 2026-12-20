# Run Tiny Dept. from a ticket or a thread

0.5.0 implements shared decisions and Linear conversations. Jira and Slack conversations are planned. The [integration guide](../docs/integrations.md) covers what works today.

## The experience

Move a Linear issue to Ready for development. Scout asks what a first-time visitor should see. Ask a follow-up, answer the question and approve the spec in Linear. Lens posts the checks for the exact revision. The designated operator authorizes a draft, and Tiny Dept. replies with the GitHub PR link. The team reviews and merges in GitHub.

The same flow should work in Jira and in one Slack thread. Each run has one original conversation. An optional Slack notification about a Linear issue links back to Linear. It cannot create another run or collect a second approval.

## What ships in each phase

| Order | Existing trigger in 0.4.0 | Proposed next step |
| --- | --- | --- |
| 1. Shared decisions | GitHub issue polling with optional labels and issue commands | Reuse the GitHub decision logic and keep existing GitHub commands and pending approvals working through upgrades. |
| 2. Linear | Team and issue status | Add an optional label filter and handle questions, changes and approvals in issue comments. |
| 3. Jira Cloud | Project and work item status | Add optional labels, then handle decisions in comments with verified authors and visibility. |
| 4. Slack | Human app mention in a selected channel | Keep one run per thread. Support explicit mentions for follow-ups and buttons for decisions. |

## One setup flow

1. **Settings → Integrations** verifies the account, workspace and available read and write operations. Show which identity posts replies. Let the local operator link a verified provider identity to their GitHub publishing identity.
2. **Automations** selects the scope, trigger and optional labels. Preview matching items and explain why each matched. Save the initial matches as a baseline. Leave existing rules unchanged on upgrade.
3. Choose **Inbox only**, **Post updates** or **Manage in conversation**. Keep the last option off by default. Explain who can see the content and whose subscription will run the agents. Keep a working Inbox fallback.
4. Start with the linked operator. Allow named teammates to answer or review only after explicit opt-in. Only the linked operator can authorize the exact draft revision. Keep merge rights in GitHub.

## Implementation and safety

- Use the [shared decision logic](../server/conversations.js). Keep the [run action handler](../server/index.js) authoritative for both Inbox and external decisions. Each integration translates incoming messages, verifies identities and formats outgoing replies.
- Store the project, provider workspace, stable ticket or thread ID, event ID and actor ID. Keep an audit link to the source. Deduplicate overlapping polling and webhook deliveries. Save a pending reply before sending and reconcile it on retry. One inaccessible ticket must not stall other runs.
- Verify current access on each decision. Reject stale revisions, edited commands, bot messages and quoted commands. The first valid decision wins. An ordinary comment adds context. Asking a question keeps the run paused. Never let a workflow status change approve a patch.
- Send concise summaries. Keep credentials, private Inbox discussions and raw logs local. Stop accepting decisions on disconnect or loss of access. Show the last successful sync and a recovery action when delivery fails.

### Provider details

**Linear first.** Reuse the GraphQL connection. Apply [label filters](https://linear.app/developers/filtering) to intake and [paginate](https://linear.app/developers/pagination) comments for active issues with backoff. Continue following the issue by ID when it leaves the intake status. Test moving a ticket to In progress without retriggering it.

**Jira Cloud next.** Start with [Atlassian CLI comment listing](https://developer.atlassian.com/cloud/acli/reference/commands/jira-workitem-comment-list/). Verify account IDs, timestamps and [comment visibility](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-comments/) against real responses. If the CLI cannot prove the author or audience, keep decisions in the Inbox until the REST integration can. Never copy restricted comments into a broader conversation.

**Slack last.** Keep [Socket Mode](https://docs.slack.dev/apis/events-api/using-socket-mode/). Route a new top-level [app mention](https://docs.slack.dev/reference/events/app_mention/) to intake and a mention in a linked thread to that run. Require an explicit mention for free text and use [interactive actions](https://docs.slack.dev/reference/interaction-payloads/block_actions-payload/) for approvals. Persist each event before acknowledging it, then process it asynchronously. Show a disconnected state and explain how to retry a missed mention.

## Release test for each provider

Use a dedicated test space and a new task on Relay. Record one uninterrupted run from the source ticket through a draft PR without using the dashboard after setup. Include a clarification, read-only follow-up, requested change, restart at a gate, rejected stale approval and successful approval. Confirm one worktree, one run, one draft and a matching tested commit. Verify that duplicates, lost permissions and concurrent Inbox decisions cannot produce a second action. Keep live-provider results separate from fixture tests.
