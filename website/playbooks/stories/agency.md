If you’re responsible for ten client sites, the scariest part of a routine footer change is probably the name in the other browser tab.

The sites share a starter kit. They use similar components. One client lets you update copy directly. Another has to sign off on every word. You’ve just spent the morning in both repositories.

Before I’d automate anything here, I’d draw ten boxes on paper and write down who’s allowed to see inside each one.

## Copy the process, leave the data behind

Start with two imaginary clients. Cedar wants an updated support link. Olive needs a legal disclaimer. The same engineer maintains both.

| Decision | Cedar | Olive |
| --- | --- | --- |
| Who supplies the wording? | Support lead | Client counsel |
| What can an agent do? | Propose a small patch | Identify affected pages only |
| What earns approval? | Link works on mobile and desktop | Client confirms exact wording and placement |

I’d run the Cedar blueprint below in a dedicated project. For Olive, I’d keep the first pass read-only. An engineer can make the approved copy change through the client’s existing process.

The only thing I’d carry between the two is a reviewed YAML file with generic instructions. Search it for client names, paths, tools and internal links before sharing it. The starter on this page gives Patch edit access. For a read-only review, use the [review desk](/playbooks/pr-review) with the proposed wording and a trusted diff instead.

## Decide where to draw the line

Multiple factories in one project share workspace membership, runner capacity and provider accounts. They’re a handy way to give **the same team** different queues. For clients who must stay apart, use distinct workspaces and appropriate separation of machines, credentials, storage and provider sessions. A selector in the sidebar can’t enforce that policy.

For each client, start in its own trusted checkout. Check the Git origin and signed-in identity. Create a fresh factory, add only that client’s [Knowledge sources](/docs/design#connect-repositories-and-knowledge) and leave integrations disconnected until you’ve reviewed the first patch.

## Test the handoff before onboarding client three

Try a harmless exercise with two dummy projects. Give each a different fictional support address. Ask for the current support address and a source file. Ask who can authorize a change. Inspect the source list, effective access and proposed destination yourself. An agent giving the right answer is only a smoke test.

Now hand the ticket to somebody covering for you. Can they tell which project they’re in, whose approval is missing and where the patch will go without asking in Slack?

If they can, save that checklist alongside the blueprint. That’s the part of a ten-client agency I’d want to scale.
