My favorite maintenance ticket starts with “I can’t reproduce this anymore.”

Somewhere in an existing codebase there’s a workaround, a ticket that explains half of it and a test that passes because nobody’s dared touch the setup. Removing the workaround looks like a five-minute job.

Here’s the factory I’d build for the person who inherits that ticket.

## Start with the thing you’re afraid to lose

Imagine a feedback board where saved requests live in the browser. A helper filters out deleted items. Somebody wants to simplify the helper because a new API already hides deleted requests.

What happens to the person who saved an item last month?

I’d give Scout the old ticket and ask for the path from a stored ID to the screen. Quill’s first job is to describe what a returning user sees **today**. If there’s no evidence, leave that question open.

## Make the first patch deliberately boring

1. In [Knowledge](/docs/design#assign-knowledge-to-stages), give Triage and Spec the relevant migration note and a sanitized example of the old data format. Keep real customer records out of the task.
2. Approve a test-only change. Ask Patch to capture the old behavior with a fixture containing one live ID and one missing ID. Production files stay untouched.
3. Configure the project’s actual [required test command](/docs/verification#require-tests-on-every-patch). Have Lens explain what would cause the new test to fail. Check the diff yourself. A green test that never reaches the helper won’t tell you much.
4. Decide whether you still want that behavior. A snapshot of a bug is useful evidence. It’s a poor product requirement.

If the behavior is worth preserving, review and merge the test first. Make the cleanup a second ticket that [waits for the first PR](/docs/dependencies). The new worktree should contain the test before Patch removes anything.

## How to tell whether it worked

Ask somebody who missed the original discussion to read just the new test and its name. Can they tell why a user with one deleted request has a different experience from a brand-new user?

If they can, you’ve moved a small piece of institutional knowledge into a place where the next engineer is going to trip over it at exactly the right time.

And if the workaround turns out to be necessary, close the second ticket. Finding out before ripping it out is a perfectly good result.
