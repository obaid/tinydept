# We gave coding agents ten real GitHub issues. Here’s where we had to step in.

The number that looks great in a launch video is ten draft PRs out of ten tickets.

The number I actually care about is how many times someone had to send work back.

We tested an early build of Tiny Dept. on Relay, a feedback board we maintain for testing. We picked changes that touched different files and ran up to three at a time. A person approved intake and reviewed each draft.

Ten automatic returns to implementation. Four reviewer rechecks. Seven failed browser attempts out of 39 recorded attempts. Two restarts during which we recovered five active runs.

And one little Next button.

## What passed

The queue change passed 29 tests and two agent reviews.

Then we tried it with a keyboard. When Next disabled itself at the end of the queue, focus went back to the page.

We sent it back to Patch. We checked it in both directions before authorizing the draft.

For each PR, we compared the tree we reviewed with the one we tested and the one that turned up in GitHub. Then we combined the changes in another checkout.

98 tests passed together.

We merged zero PRs during that trial. We didn’t deploy anything. We also didn’t measure how long the same work would have taken a person.

I’d love to see more field reports include those details. If you try this with your own team, tell me about the ticket that looked finished and still went backwards.

Here are the ten tickets, the results and the starter blueprint.

https://tinydept.dev/playbooks/ten-tickets
