# I wanted to run a software factory from a GitHub issue

I love the little office we built in Tiny Dept. I also wanted to see how long I could go without opening it.

So we tried a full ticket on Relay. We set up GitHub once and made every decision on the issue itself.

The request was simple enough. Give people something helpful to read when their saved list is empty.

Scout asked whether to replace the counters or leave the zeroes on screen.

I asked a question back.

“What if I saved three things and they all got deleted?”

## This is the bit I wanted to work

I could ask Scout for its opinion while the run stayed paused. Asking a question didn’t give the agent the go-ahead to start coding.

We settled on a rule. Only hide the counts if the user has no saved IDs. If there’s a record of something being saved and later deleted, keep that information visible.

We approved intake, then the spec, then the draft PR. The runner even restarted while the spec was waiting. The decision was still there.

The draft came back on the same issue. Two files changed. All 30 tests passed locally and again on the fetched draft. GitHub had no CI checks for that PR.

We also found a bug in our own status update. The issue briefly said we were still publishing a PR that already existed.

The thing I’d want to keep forever is the question about deleted requests. The next engineer who touches that conditional can find out why it’s there.

I wrote down the commands and the settings we used.

https://tinydept.dev/playbooks/github-issues
