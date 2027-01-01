If I spent a morning with your team, I’d ask you to show me the last ticket that went backwards.

The happy path is probably already on a whiteboard. The interesting part is the message that showed up just before release.

“Wait. Has anyone checked what the old mobile client does with that response?”

That message tells me who knows something important, where that knowledge lives and when the team needs it.

## Start with a description you’d actually say out loud

In a new factory, choose [Describe your workflow](/docs/setup#describe-your-workflow). Type a note or dictate one. I’d start with something like this.

> We maintain a web app and an API. The web repo is the one we edit. The API team owns its contract. Ask which client versions matter before writing a spec. Have a person approve that spec. If the work requires changing the API, stop and give me a separate ticket for that team. We test the web patch and check keyboard access before we let anyone publish.

Read the draft the way you’d read a new colleague’s understanding of your team. Which part did they guess? Can the editor start before a person agrees? Does the reviewer have permission to change the thing they’re reviewing?

You can compare the draft against the starter on this page. Use one or the other in a fresh factory. Saving a second definition can replace the first.

## Turn nouns into permissions

Keep the web app as `primary`. In **Knowledge → Add repository**, connect an up-to-date, trusted local checkout of the API. Start with no access to it. Then give just the stages that need the contract read access.

| Stage | Web | API | Decision |
| --- | --- | --- | --- |
| Triage and Spec | Read | Read | Can the web team do this alone? |
| Implement | Write | Read | Prepare the web patch |
| Verify | Read | Read | Compare the patch to the contract |
| Accessibility and Ship | Read | None | Check the UI and summarize the evidence |

Attach the client support policy to Spec. Leave customer data, credentials and unrelated repos out. Check the resulting [access matrix](/docs/design#connect-repositories-and-knowledge). A generated YAML file can’t connect these sources for you.

## Try a request you should refuse

Ask for a web screen that needs a field missing from the API. I’d expect to get a question or a proposed API ticket before I see an edit. Reject the spec if it invents a field. Then try a screen using an existing field and inspect the web-only diff.

Tiny Dept. runs previews and automatic checks on the primary repo. If you later allow changes to linked repos, plan separate checks and manual delivery for the whole run.

That original message about mobile clients has a home now. Next time somebody rotates off the team, the question should still get asked.
