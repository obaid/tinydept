# The first coding agent I’d give a team would have no write access

Give me a PR from last week. Ideally one you’ve already merged and had to fix.

Don’t tell me what broke.

I’d bring the diff and the exact revision into a trusted checkout and ask two agents to review it independently.

One gets “How would a user prove this feature works?”

The other gets “Who can’t finish the task anymore?”

I’d give both of them read access. Neither gets to edit the code or start commenting on my teammates’ PRs.

## What I’d want back

“Consider accessibility” is an incredibly easy comment to write.

“Tab to Next. Press Enter twice. At the last item, Next disables itself and focus drops back to the document. Now try to get back to the first item.”

That’s a comment I can act on.

It’s also a real example of something both our reviewers missed when we tested Tiny Dept. on Relay. So I’d keep score.

How many findings could we reproduce? How many would we have been embarrassed to post? How many problems did a person find afterwards?

I’d try five PRs manually before wiring up any automation. Tiny Dept.’s GitHub issue poller won’t pick up a PR just because it opened.

If one reviewer never catches anything the other misses, that’s useful too. I’ve just found an agent I can retire.

https://tinydept.dev/playbooks/pr-review
