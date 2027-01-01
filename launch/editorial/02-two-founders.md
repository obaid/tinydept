# Two founders, three tickets and a missing login

“Can we ship voting today?”

“Yeah, right after sign-in.”

I love how much engineering is packed into those last three words.

Imagine my cofounder opens a ticket for sign-in and I open one for voting. Two agents pick them up. Both get a clean Git worktree. Neither sees a user table.

An hour later we could have two perfectly reasonable definitions of a user.

## What does “after” actually mean?

Does voting need a decision on how sessions work? Does it need a draft PR it can read? Or does it need that code on main?

In this case I need the code on main.

Here’s the experiment I’d run in Tiny Dept.

Open sign-in first. Say it’s GitHub issue #82. Once it has a run, put `Depends on #82` on its own line in the voting issue. Check the proposed dependency and approve the wait for the merge.

Now open a third ticket. Improve empty search results.

That’s the interesting one.

Search should start while voting waits. Voting shouldn’t even have a checkout yet. After you review and merge sign-in, the voting worktree should start with that code already in it.

I’d ask the voting agent one question before it edits a file.

“Show me what you’re going to use to find the signed-in member.”

If the answer is a helper that just landed in the other PR, you’ve got a handoff.

I wrote up the setup and the little three-ticket test here.

https://tinydept.dev/playbooks/two-founders
