# X thread

## 1

I asked an agent to “update the hero landing page.”

It checked the pricing claims against the code and wrote a spec to fix them.

Good catch. But we’d made it all the way to a spec without anybody asking whether I wanted a redesign.

## 2

I know the obvious answer. Write better tickets.

I also know who’s writing the tickets here. 😅

So I gave one agent a job. Read my messy issue and ask me the question that would change what we build.

## 3

That agent is Scout.

Quill writes the spec. Patch edits in a separate worktree. Lens and Echo review the change in parallel. Comet writes up the PR.

At some point I gave them a pixel art office and called it Tiny Dept.

## 4

We tested it on ten real GitHub issues in our test app.

Ten draft PRs. Zero merges during the trial.

One patch passed 29 tests and both reviewers. Then I hit Enter at the end of a queue and lost keyboard focus.

Here’s a recreation of the bug and the fix.

## 5

I still want a say in what gets built and a chance to try it before it goes out.

What I’d happily give up is copying feedback from one chat into the next.

I wrote up how the whole thing works and included the blueprint.

https://tinydept.dev/playbooks/solo-founder

# LinkedIn

One of my favorite moments building Tiny Dept. was finding a bug that two of my own agents had just missed.

We were testing it on Relay, a little feedback app. We opened ten GitHub issues, let the agents work on up to three at a time, and reviewed each change before it went into a draft PR.

One ticket was a pair of buttons. Previous and Next.

The patch passed 29 tests. Both reviewers signed off.

I put the mouse away, pressed Next until I got to the end of the queue and lost my place. The button disabled itself and my keyboard focus went back to the page.

I knew exactly what I wanted changed. Getting that sentence back to the agent working on the right patch, with the right context, turned out to be one of the most interesting parts of building this whole product.

When I’m working on a side project, I’m the person who files a vague issue, the person who has to clarify it, and the person who has to live with the result.

I built Tiny Dept. because I wanted a little engineering department around each project. I still want to make the product decisions. I’d love to spend less time reconstructing what happened between them.

I’m writing a series about how I’d set this up for different teams. I’m starting with a team of one.

You can try the keyboard bug and the fix in the first article and take the starter workflow for your own repo.

https://tinydept.dev/playbooks/solo-founder

Where would you want an agent to stop and ask you first?
