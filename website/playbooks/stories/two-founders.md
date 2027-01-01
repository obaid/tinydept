There’s a conversation that’s very easy to have in a two-person company.

“Can we get voting in today?”

“Sure, right after sign-in.”

You both know what *after* means. Git doesn’t.

Say you open two tickets on a feedback board like Relay. One adds member accounts. The other lets a member vote once on a feature request. A coding agent starts on each. Both get clean worktrees off main. Both see a project without accounts.

I’d bet you can guess how many ideas you’re about to get for representing a user.

## Put the promise in the queue

Start with three tickets. The third one is important.

| Ticket | Who makes the decision | When work can start |
| --- | --- | --- |
| Member sign-in | Engineering founder checks the session contract | Now |
| One vote per member | Product founder decides what guests see | After sign-in merges |
| Better empty search results | Product founder checks the copy | Now |

Give the first two tickets a shared acceptance test. Sign in, vote, refresh, sign out, sign in again. The same member still has one vote. A guest should see the invitation to sign in.

The third ticket means you can actually tell whether the dependency works. Empty search should move while voting waits.

## Run the experiment

1. Connect [GitHub issue intake](/docs/automations). Submit sign-in first and approve its intake. Say the issue is #82. Keep its Tiny Dept. run number separate.
2. Put `Depends on #82` on its own line in the voting issue. In **Inbox → Approvals → Review**, check the proposed link against the sign-in run. Choose **Approve and wait** with the PR merge condition.
3. Let search start. Open **Inbox → Blocked**. Voting should have no checkout and use no execution slot. The two founders can review the guest experience while the code waits.
4. Review the sign-in PR in GitHub. When it’s ready, merge it. Tiny Dept. checks the target branch for the prerequisite before starting voting in a fresh worktree. Ask Scout to identify the actual session helper in that checkout.

Here’s what I’d do if the sign-in PR gets closed. Leave voting blocked, get the two of you back into the same conversation, and decide whether voting still needs accounts. Removing a blocker is a product decision in this case.

## The handoff is the test

Have the person who didn’t implement sign-in try the voting preview. Ask them to refresh after voting, then come back in a second session. Look at the count. Try it as a guest.

If the only reason the demo works is that the two features happen to be running side by side on one founder’s laptop, you’ve found the gap.

The [dependency guide](/docs/dependencies) covers the other case too, when all you need from the first ticket is a decision or a report.
