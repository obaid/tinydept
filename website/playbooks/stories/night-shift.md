There’s a version of the night shift that sounds great at 11 p.m. You close the laptop with a long backlog and wake up to 20 pull requests.

Now picture yourself at 8 a.m. You have 20 pull requests to review.

I’d give the night shift a much smaller assignment. Find **one** thing worth doing tomorrow and show me why.

## Give it a beat

Take a team with a growing test suite and a busy on-call rotation. A test started failing intermittently last week. It got skipped so a release could go out. Nobody’s quite sure whether it’s still skipped.

Make a separate factory called Test review. Give Scout and Lens a read-only checkout and no external tools. Start manually with the same brief you’d eventually save on a schedule.

> Look for disabled or skipped tests in our checkout. Pick one that protects a user-visible path. Show me the file, the exact line, the behavior at risk and the smallest way to reproduce it. If you find nothing, say so. Don’t edit anything.

I’d want a morning report that reads like this hypothetical example.

> The test that rejects a second vote from the same member is skipped. The controller still checks the session. I couldn’t tell from the code whether two simultaneous requests can both get through. Try two requests from one account against a disposable board.

That gives whoever is on call a decision they can make over coffee. It also leaves them free to say the test covers a feature we’re retiring.

## Put the report on a timer

1. Check that the run finished with a useful report and no patch. Close out the review. Check which commit it inspected.
2. On an always-on runner, open **Automations → New automation → Schedule**. Save the same task with a 24-hour interval. Review the next run time.
3. Check **Runs** after the first scheduled occurrence. Confirm the report in the Inbox and compare the inspected revision with your intended branch. Keep the checkout current through your normal process.

[Schedules](/docs/automations#schedule-a-recurring-task) count hours from setup. They queue work automatically, consume agent quota and can catch up once after downtime. A closed laptop can’t run a night shift. There’s no automatic morning digest or end-of-shift cutoff in this recipe.

## Give it a week

Keep a tiny log. Did the report teach us something new? Did we open a ticket? Did it repeat yesterday’s finding?

If you get the same answer three mornings in a row, disable the schedule. You’ve got a ticket now. Go fix it.
