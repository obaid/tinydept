# Your backlog called. It wants a night shift.

I keep thinking about the person who wakes up to 20 AI-generated PRs.

Congratulations. You’re now the full-time reviewer of a team that worked all night.

Here’s the assignment I’d actually give an overnight agent.

“Find one test we skipped that protects something a user can do. Tell me what we’ve stopped checking and how to reproduce the risk. If nothing looks important, say so.”

One finding. No edits. No commits. No new tickets until somebody reads it.

## How I’d try it

I’d make a separate read-only factory in Tiny Dept. and run the task once by hand.

Can I find the exact line it’s talking about? Has the test been replaced somewhere else? Would I spend an hour fixing it?

If the answer’s interesting, I’d put that same task on a 24-hour schedule on an always-on machine. The timer starts when you save. You’ll find the reports in the app. Scheduled runs use your provider quota.

On Friday I’d look at how many mornings I learned something new.

If it told me about the same skipped test five times, I probably owe it an apology. It did its job on Monday.

Here’s the read-only blueprint.

https://tinydept.dev/playbooks/night-shift
