# Should a typo and a billing change go through the same engineering process?

They’re in the same repo.

That’s about where the similarities end.

A typo in the install guide needs somebody to try the command. A change to billing needs decisions about money, eligibility, rollback and what to do for existing customers.

I used to think about the software factory for a project. Now I think about which factories belong in that project.

## Here’s how I’d split one team

Product takes a feature from issue to reviewed patch.

Documentation corrects one claim and asks somebody to try it.

Review gets a trusted diff and has no permission to edit it.

Reliability investigates a skipped test and tells on-call whether it’s worth a ticket.

Release turns the merged changes you give it into notes for a human to check.

Each desk makes a different person’s next decision easier.

You can run those as separate factories in one Tiny Dept. project. They share resources, so I’d start with just two. Keep the existing product pipeline and add a documentation factory.

Put one task through each. Make sure the writer can find the docs review, the engineer can find the product review and a single issue doesn’t trigger both.

If you’re still sending every typo through the product spec queue next week, I’d love to know why.

https://tinydept.dev/playbooks/five-factories
