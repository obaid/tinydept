If you’re trying to get a team to try coding agents, I’d start by taking away the ability to write code.

Pick a pull request you already understand. Ideally one where the diff looks good and you know a surprising way to break it. Give the agents the same chance you give a colleague on review.

For me that would be a pair of buttons. Previous and Next. A reviewer can read the code, see the correct disabled state at both ends and move on. A keyboard user gets to the end and loses their place.

## Bring one change to review

This is a manual review desk. Tiny Dept.’s GitHub issues poller watches issues. Opening a PR by itself won’t start this workflow.

Use a dedicated checkout of a trusted branch. Confirm that the revision Tiny Dept. uses is the PR head. Attach the reviewed diff as a Markdown reference to **New run**, along with the base and head commit IDs and a short explanation of the intended behavior. Strip secrets from the attachment.

A clean worktree at a PR head can have zero local changes. That’s why I’d bring the diff. If the checkout and the attached revision disagree, stop there. Keep untrusted contributions in your usual isolated review environment.

## Give the two reviewers different questions

Scout identifies what changed and checks the revision. Then two desks open at once.

- **Lens** gets “What would prove the behavior changed?” I want a starting state, an action, the expected result, and evidence for what actually happened. A test name alone tells me very little.
- **Echo** gets “Who can no longer finish the task?” I want the control that had focus, the control that received it, and what a person could do next.

Both read the same patch. Neither can edit the checkout. I’d have an engineer try the most serious finding in their existing PR preview. A suggested browser check stays a suggestion until somebody runs it.

## Decide what earns a comment

Here’s an example I’d put on a PR.

> Open a three-item queue. Tab to Next and press Enter twice. At item three, Next disables and focus returns to the document. Pressing Enter again does nothing. Move focus to Previous and repeat the test in reverse.

The author can reproduce that in under a minute. “Please consider keyboard accessibility” can sit in review for a week.

For the first five PRs, keep a tally of findings you reproduced, findings you dismissed and bugs a person caught after the agents finished. Publish the useful comments yourself. Keep CI and your required human reviewers in place.

If the reviewers both keep giving you the same list, retire one of them. Two opinions are only useful if somebody thinks to press Enter again.

[See the actual keyboard miss in Relay.](/playbooks/solo-founder#queue)
