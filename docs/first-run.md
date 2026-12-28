# Create your first run

Choose a change you can demonstrate in under a minute. Before creating the run, write down what a person does, what goes wrong today, and what they should see instead.

## Write a task an agent can verify

Open **Runs → New run**. Adapt this example to a screen that exists in your project. Replace the example with your own behavior if your app has no feedback board.

```text
Keep the selected feedback request open after refresh.

Today I open the second request, refresh, and land on the first.
Restore the same request on this device after refresh.
If it no longer exists, show the request list without an error.

Keep the existing layout. Do not change sign-in or voting.
Check desktop and phone widths. Show which request is selected
before and after refresh. Report any checks you could not run.
```

**Attach files** accepts a brief, a design or a screenshot. You can also drop files or paste an image. Explain which part matters, such as “Match the spacing in the screenshot. Keep our existing wording.” Treat private customer data and credentials as off limits.

You can attach six files, up to 5 MB each and 10 MB combined. Use PNG, JPEG, WebP, PDF, DOCX, plain text, Markdown, CSV, JSON or YAML. Use PDF for a Word document whose layout matters. Workspace members can download the originals, and agents may send the content they read to the selected provider. **Command activity** shows which references an agent opened.

## Create the run

1. Check the repository shown above the task.
2. If this change needs another ticket's code, use **Add blocker** before submitting. Choose [When the PR merges](dependencies.md).
3. Select **Create run**. The factory uses each agent's saved provider and model. A queued run starts automatically when capacity is available and its blockers clear.

Go to **Overview → Team office → Work board** to [follow the agents](review.md#watch-the-team-work). Open the run to see the current stage, agent and live activity. **Command activity** shows recorded actions, including tool calls. Stage reports show what the agents concluded. Save the full run link if you'll return later.

## When to use Advanced options

Leave this section closed for an ordinary task. The available choices depend on your project and permissions.

- **Queue multiple tasks** — Enter one independent task per line, up to 12. Each gets its own run and checkout. Attachments and blockers apply to every task. A multiline specification would become multiple runs, so use a single task for that.
- **Review for improvements only** — In a project that allows proposals, [ask for one read-only review](review.md#ask-an-agent-to-find-the-next-task). A proposed follow-up waits in the Inbox for your approval.
- **Run with** — Switch every stage and scorer for one run. Use **Default** or **Use stage settings** to return to the saved assignments. Batches use the factory settings.
- **Skip optional stages** — Use this only if the team marked a stage optional and its output is unnecessary for this task. A matching [approval rule](design.md#save-project-memory-and-approval-rules) makes the protected stage mandatory.

Collapsing Advanced options keeps your choices. Check the summary and the number of runs on the button before submitting.

## Recognize the first checkpoint

Open [Today](review.md#start-with-today) or **Inbox → For you** to see which questions and approvals need you. Check **All** for reviews assigned to someone else. If Scout asks whether selection should sync between devices, answer that question before the team spends time building account sync.

[Review the run and decide what happens next](review.md).
