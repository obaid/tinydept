I build a lot of things. Probably too many things.

I’ll spend a weekend getting something to a point where I can actually use it. Then I’ll use it on Monday, find three things that annoy me, open three issues and go back to the other project I was working on.

Three weeks later, I’m reading an issue I wrote myself and wondering what on earth I meant by “fix the hero.”

Which is funny, because I gave an agent almost exactly that task.

## I said “update the hero”

The agent looked at the copy on the homepage, found claims that didn’t match what the product actually did, and started planning an accuracy fix. A perfectly reasonable thing to do.

But what if I meant a redesign? Those are two completely different tickets.

By the time I got the question, I was already reading a spec for a different job. I could have written a better ticket. I also know myself well enough to know I’m going to write another three-word ticket at some point.

So I wanted somebody to ask me *which problem are we solving?* while the answer still cost one sentence.

That’s the part of having a team I miss when I work on something alone.

## What I put between the issue and the code

I gave the jobs names. Scout gets my vague ticket. Quill turns the conversation into something I can say yes or no to. Patch gets a separate Git worktree and permission to edit it. Lens and Echo read the same change from different angles. Comet writes up what I’m about to review.

That’s my software factory. The interesting bit is where I made it stop.

I want to see the spec before Patch touches the code. I want to try the change before it goes out. In between, I’d love to keep working on whatever I was doing when I spotted the bug.

## The button that convinced me to keep the second stop

We have a little feedback board called Relay that we use to test Tiny Dept. One of the ten tickets we put through it was to move back and forth through a queue of requests.

Both reviewers were happy with the result. Try it yourself. Tab to **Next** and press Enter twice. Then press Enter one more time.

<!-- queue -->

When I got to the last request, Next disabled itself. My keyboard was suddenly talking to the page instead of the queue. I had to go looking for the controls again.

Here’s the feedback I’d send Patch today.

> When Next becomes disabled, move focus to Previous. Do the reverse at the first item. Show me the whole trip using just the keyboard.

Today I can ask Lens a follow-up in the Inbox, open **Review feedback**, edit the answer and click **Send back to Patch**. The same run goes back to implementation.

In the Relay trial, we checked both directions before opening the draft PR. And now I have a sentence worth saving in [project memory](/docs/design#save-project-memory-and-approval-rules) for every other queue in the app.

That’s a much better use of me than copying the same explanation into a fresh chat every time.

## The first ticket I’d give you

Pick a small thing in your own product that bothered you today. Give Scout what you’d normally put in a GitHub issue. Leave one genuine product decision open.

For a list with a search box, I’d use this.

> If I search for something that doesn’t exist, let me get back to my list without using the mouse.

When Scout asks where focus should go after clearing the search, answer it. If the spec quietly made that decision for you, send it back. In the preview, put the mouse away.

The first time you do this, watch the whole thing. You’re learning where you want to be interrupted.

And if you’ve got three old projects sitting on your laptop, please start with one. I’m mostly saying that to myself.

[Here’s what happened to the other nine tickets.](/playbooks/ten-tickets)
