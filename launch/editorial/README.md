# Inside a Software Factory

These are author drafts for Obaid Ahmed. The numbered essays stand alone as X Articles. The public website versions have longer instructions, working starters and practice tickets. Check that each article URL is live before sharing the corresponding draft.

## Where I’d start

1. Lead with [I built myself a tiny engineering department](01-solo-founder.md). The three-word hero example and the two-button keyboard problem are different incidents. Keep the first-person framing only where it rings true for you.
2. Pair the story with the 27-second keyboard clip. It shows a recreation in the article, recorded in a browser. The original private trial footage stays private. If using the [X thread](01-social.md), attach the clip to post four. The LinkedIn draft is in the same file.
3. Follow with [the GitHub conversation](04-github-issues.md). This is the working example for someone who asks how to run a team without watching the dashboard.
4. Use [the ten-ticket report](10-ten-tickets.md) for readers who ask about failure rates. Keep the number of interventions, the supervised scope and the zero merges.
5. Pick the next guide based on replies. Route cofounders to [dependencies](02-two-founders.md), skeptical reviewers to [read-only QA](03-pr-review.md), on-call teams to [schedules](05-night-shift.md), agencies to [client boundaries](06-agency.md), maintainers to [characterization tests](07-maintenance.md), growing teams to [multiple factories](08-five-factories.md) and platform teams to [repo access](09-existing-process.md).

## A take you can record yourself

Open the solo article and scroll to the blue keyboard example. Keep the Before setting. Tab to Next. Say “I thought this was done. It passed 29 tests and two agents had checked it.” Hit Enter twice. Point out that the focus ring has vanished. Hit Enter once more.

Choose Fixed and repeat. Press Enter twice more to come back. Say “This is the test I want the next person who touches a queue to know about.” Scroll to the starter, open Echo and explain what you’d change in the instructions. End by asking what bug your audience would teach a reviewer to look for.

## Evidence and reuse

The solo story combines the founder’s hero ticket with the separate supervised Relay trial. Articles 04 and 10 describe different runs. The other seven are proposed operating models. There are no customer endorsements, production deployment claims, cost claims or extrapolated time savings.

For a GitHub discussion, invite a reader to try two independent issues and one dependency. Ask for the first moment they had to intervene and the check they added afterwards. Avoid requesting logs or repository links containing private information.

To regenerate the silent clip locally, build the website and run `node launch/editorial/record.mjs` with Playwright Chromium and FFmpeg installed. The recording is saved in the ignored walkthrough folder.
