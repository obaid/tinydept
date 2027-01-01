We had a ticket on Relay, our test feedback board, that should have been boring. When a user opens their saved requests and there’s nothing there, give them a helpful message.

Scout wanted to know whether we should replace the zero counts or leave them on screen with instructions.

I had a question of my own. What if I’d saved something and somebody else deleted it?

That entire conversation happened in a GitHub issue. So did the decision to build it and the decision to open a draft PR.

## Two very different kinds of empty

Think about what you’d want to read as the user.

- You’ve never saved a thing. “Here’s how to save your first request” makes sense.
- You saved three things. They’re all gone. “Here’s how to save your first request” is infuriating.

We agreed to replace the counters only when there were no saved IDs. If the references were still there, keep the counts for deleted items.

This is why I like keeping product decisions on the ticket. Six months from now, the person tempted to simplify that condition can find the reason we added it.

## How the conversation worked

In our supervised 0.4.0 test, we watched one label on a private repository. After setup, every operator decision went through a new issue comment. We used the same connected GitHub account for our commands and the agent replies.

Here’s a shortened example of the exchange you can try. Use the **current reference on your own issue** in place of each example ID. Send each command as its own comment and wait for the matching decision.

1. `/dept approve I1234ABCD` lets the run start. Read the intake before you do this.
2. `/dept ask Scout What if every saved request was deleted?` asks for more information. The run stays paused.
3. `/dept answer Q1234ABCD Replace counters only when there are no saved IDs.` resolves that question.
4. `/dept approve A1234ABCD` accepts the spec once you agree with it.
5. `/dept approve P1234ABCD` authorizes a draft for the reviewed revision after the checks and reviews. This one is for the operator. Read the diff in GitHub before you merge anything.

We restarted the process with the spec waiting for approval. The decision survived. Patch changed two files, Lens and Echo reviewed the result, and Comet returned a draft link to the issue.

## The part you won’t see in a green badge

All 30 tests passed locally and again on the fetched draft commit. We compared the file tree with the reviewed version. GitHub had no CI checks on this PR. We separately checked phone and desktop widths, Escape, the deleted case and an error response in Chrome.

The progress comment briefly said “Publishing draft” **after** the PR existed. We fixed that timing bug and checked that the same comment recovered without a duplicate PR. A separate test isolation problem also surfaced after the draft. We kept its fix separate from the tree we’d approved.

## Set up a single queue

In a local project, [connect GitHub](/docs/integrations#run-a-project-from-github) and verify Git can push. Configure required tests and draft delivery. Keep review routing on **Team** and restrict commands to the verified operator for your first trial. Assigned reviews need the dashboard.

In **Automations → GitHub issues · Local polling**, choose **Specific labels**, pick a dedicated label, and enable both status updates and managing runs from comments. Save, then create one fresh issue. Keep the runner online.

My first check would be `/dept status`. My second would be a follow-up. Make sure the agent can answer you without treating curiosity as permission to start coding.
