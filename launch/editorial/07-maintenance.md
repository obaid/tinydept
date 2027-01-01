# Before you let an agent clean up old code

You know that helper everyone’s afraid to delete?

The API does the same thing now. The person who wrote it left two years ago. The ticket it references has a screenshot that no longer loads.

A coding agent could delete that helper in seconds.

I’d give it a different first ticket.

## Tell me who would notice

Imagine it’s a helper on a feedback board that handles deleted requests. The new API never sends deleted records. Sounds redundant.

Except somebody may have a saved ID sitting in their browser from six months ago.

Give the agent a synthetic example. One good ID, one missing ID. Ask it to trace the path from that old record to what somebody sees on screen.

Then let it change exactly one thing. Add a test that captures what happens today.

Read the test and ask whether that’s still what you want to happen.

If it is, merge the test. Make the cleanup a second ticket that depends on the first PR landing. Now the agent doing the cleanup starts with the test in its worktree.

If the answer is “actually, this is a bug,” you’ve got a much better ticket than “clean up old code.”

Either way, the next person to open that file has a fighting chance.

Here’s the test-first workflow I’d use in Tiny Dept.

https://tinydept.dev/playbooks/maintenance
