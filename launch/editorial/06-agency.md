# The problem with giving an agency ten AI teams

Imagine you’ve got two client projects open.

Same starter kit. Same footer component. Same developer doing the maintenance.

Two completely different rules about who gets to change the copy.

Now you want to give an agent the support email for one of those clients.

Which repo is it in? Whose account is signed in? Can it read anything from the other project? Who will see the evidence it collects?

I’d want those answers long before I asked how fast it could make the change.

## What I’d actually reuse

The part I’d share across ten clients is the checklist.

Confirm which client this is. Find the source of the approved copy. Identify the destination. Show the smallest possible diff. Tell me who needs to sign off.

That fits in a Tiny Dept. blueprint. The client’s credentials, files and history stay in that client’s environment.

Multiple factories inside one project are handy for different workflows. They share people and resources. If clients need isolation, give them separate workspaces and separate access to machines, credentials and data as appropriate.

My first test would involve two fake clients with different support addresses.

Then I’d hand the task to the person covering for me on Friday and ask them where the change is going.

If they have to call me, I’ve got more work to do.

https://tinydept.dev/playbooks/agency
