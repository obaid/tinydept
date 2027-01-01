The quickest way to ruin a perfectly good typo fix is to send it through the release process for a billing change.

You can make every stage optional, add a paragraph of exceptions to every prompt and hope the agents figure it out. Or you can give the typo its own front door.

Here’s how I’d split one product team’s work as it grows. All five desks serve the same repository and the same trusted group of people.

## Draw the queues first

| Factory | First task | Where a person steps in |
| --- | --- | --- |
| Product | Add a saved view | Agree on scope, then try the patch |
| Documentation | Fix a stale install command | Try the command in a clean checkout |
| Review | Check one trusted PR revision | Reproduce a finding before posting it |
| Reliability | Investigate a skipped test | Decide whether to open a ticket |
| Release | Turn supplied merged changes into release notes | Check omissions before publishing |

The important column is the last one. Each queue ends with a different decision. Five copies of the same workflow would just give you five places to look for it.

## Add one desk

Leave the product pipeline alone. Open **All factories → New factory** in that project. Call the second one Documentation. Use the accompanying blueprint there. Scout finds the claim, Patch edits the docs and Lens checks that the documented behavior agrees with the code.

Pick a stale command. Start the documentation task manually. While it waits for review, go back to Product and start an unrelated task. Open **All factories**, then **For you**. Can you find both decisions? Copy the full run link when you ask for help. Both queues can have a Run #1.

Before connecting automations, write down which queue owns each event. If two factories watch overlapping labels, the same issue can get picked up twice. I’d keep manual intake on the new desk until the boundary is obvious.

## Retire a queue too

A separate factory brings a second history, a second set of rules and another place to check permissions. Concurrency limits apply per factory. They still share runner resources and provider accounts. A queue that looks quiet can be waiting on a very busy machine.

Try pausing Documentation after its first week. If nobody misses it, [archive it when idle](/docs/team#manage-a-factory). If your technical writer asks where the short review went, you’ve just found the reason to keep it.

Start with two. Earn the other three.
