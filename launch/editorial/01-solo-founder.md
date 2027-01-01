# I built myself a tiny engineering department

I build a lot of things. Probably too many things.

I’ll be using one of my own apps, see something that bugs me, open a GitHub issue and go back to work.

A few weeks later I’ll open that same issue and think… what did I even mean by this?

Here’s one I actually gave an agent.

“Update the hero landing page.”

The agent went through the code, compared the pricing copy to what the product actually offered and came back with a spec to fix the claims.

Honestly, pretty good catch.

But we were already at the spec stage and nobody had asked me if I wanted to redesign the thing.

## So I started giving the agents jobs

I wanted someone to ask me that question before anybody started writing a spec.

And once we agreed on the job, I wanted someone to make the change, someone to try it and a way to send it back without opening a new chat and explaining the whole thing again.

That’s how I ended up with a little engineering department in my repo.

Scout asks the annoying questions. Quill writes the spec. Patch works in a separate Git worktree. Lens and Echo review the same change in parallel. Comet writes up the PR.

Yes, I named them. They also have a tiny office. I may have gotten a little carried away with that part.

## Here’s where it got interesting

We opened ten actual GitHub issues on Relay, a little feedback app we use to test Tiny Dept.

One of them was for a queue. Previous and Next. That patch passed 29 tests. Both reviewers were happy.

I got to the last item using the keyboard and pressed Enter one more time.

Nothing.

Next had disabled itself. Focus had gone back to the page. Now I had to find my way back to the controls.

The feedback was one sentence.

“When I get to the last item, put me on Previous, and when I get back to the first, put me on Next.”

We checked it in both directions before opening the draft.

I’m much more interested in that last bit than how quickly an agent can write two buttons.

How do I get a piece of feedback to the right person, on the right version of the code, and make sure the next change gets checked for the same problem?

That’s what I’m building Tiny Dept. for.

I recreated the bug so you can switch between the original behavior and the fix. The playbook has the starter blueprint, too.

https://tinydept.dev/playbooks/solo-founder

If you gave your side project its own tiny engineering department, what’s the first job you’d give it?
