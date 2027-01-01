export const playbooks = [
  {
    slug: 'solo-founder',
    title: 'I built myself a tiny engineering department',
    audience: 'Solo founders',
    type: 'Founder story',
    agent: 'Scout',
    summary:
      'I asked an agent to update a homepage and got a spec for a different job. Here’s where I ask my agents to stop now.',
    task: 'Let me recover from an empty search using only the keyboard. Ask where focus should land before making a change.',
    brief:
      'Ask about one unresolved product decision before scoping the work. For keyboard changes test the entire round trip, including the last item. Record the focused control after each transition.',
    limit: 1,
  },
  {
    slug: 'two-founders',
    title: 'Two founders, three tickets and a missing login',
    audience: 'Two-person startups',
    agent: 'Quill',
    summary:
      'Build sign-in and improve search in parallel. Give voting a fresh worktree only when sign-in lands.',
    task: 'Scope member sign-in for the voting flow. Identify the session contract the voting ticket will need.',
    brief:
      'Name the exact session interface and where it lives. Flag dependencies on unmerged code. Never invent a second authentication mechanism. Include signed-out behavior and a second session in the acceptance tests.',
    limit: 2,
  },
  {
    slug: 'pr-review',
    title: 'Give a pull request two extra sets of eyes',
    audience: 'Review teams',
    agent: 'Echo',
    summary: 'Start with a trusted PR, a pinned revision and two reviewers who can’t edit the code.',
    task: 'Review the attached diff against the supplied base and head. Find one reproducible behavior risk and check keyboard navigation.',
    brief:
      'Use only the supplied PR diff and trusted checkout. Report missing revisions or mismatches before analyzing. Do not run contributed scripts or post comments.',
    roles: {
      Scout:
        'Call git_checkout. Compare the current revision with the provided head. Ask for missing evidence or a corrected checkout. Identify the changed paths and the intended behavior.',
      Lens: 'Review the supplied diff for behavioral regressions. Give file and line, a starting state, steps, expected and actual behavior. Mark proposed checks as unverified.',
      Echo: 'Trace keyboard focus, announcements and disabled controls through the supplied diff. Give the keyboard steps to reproduce each concern. Label static findings.',
    },
  },
  {
    slug: 'github-issues',
    title: 'We took a GitHub issue all the way to a draft PR',
    audience: 'GitHub teams',
    type: 'Field report',
    agent: 'Comet',
    summary:
      'One question, three approvals and a surprise about deleted requests. Every decision happened in the issue.',
    task: 'Clarify what the empty saved list should show. Ask about deleted items before proposing the smallest change.',
    brief:
      'Keep decisions legible in an issue thread. Separate no records, deleted records and service errors. Never include logs, secrets or private paths in outward-facing text. Leave posting to the approved integration.',
  },
  {
    slug: 'night-shift',
    title: 'What I’d put on the night shift',
    audience: 'On-call teams',
    agent: 'Lens',
    summary:
      'Wake up to one skipped test worth investigating. Decide whether it deserves a ticket over coffee.',
    task: 'Inspect skipped tests. Report one user-visible risk with file and line evidence or say no suitable case was found.',
    brief:
      'Read tracked files only. Never edit or execute project code, contact external services or create tickets. Limit the report to one actionable finding.',
    roles: {
      Scout:
        'Call git_checkout and report the revision. Look for skipped or disabled tests on a user-visible path. Hand the strongest candidate and its file location to Lens.',
      Lens: 'Check whether another test covers this path. Report evidence, confidence and the smallest safe reproduction a human can try. If there is no useful gap, say so.',
    },
  },
  {
    slug: 'agency',
    title: 'Ten clients, one checklist',
    audience: 'Agencies',
    agent: 'Scout',
    summary:
      'Reuse a review process across client projects while keeping their data, credentials and approvals apart.',
    task: 'Check the support link against the approved address for this project. Ask for the authorized URL before editing.',
    brief:
      'Work exclusively within this client checkout. Confirm project identity, source of copy and authorized destination first. Never use another client as a reference. Limit the proposed edit to the approved link.',
  },
  {
    slug: 'maintenance',
    title: 'The test I’d write before deleting old code',
    audience: 'Maintainers',
    agent: 'Patch',
    summary:
      'Capture the behavior a returning user depends on before a five-minute cleanup quietly breaks it.',
    task: 'Trace the handling of old saved IDs. Propose a characterization test for a missing ID. Change tests only after approval.',
    brief:
      'Capture observed behavior using synthetic fixtures. Only modify tests. Do not change production code or remove workarounds. Identify a counterexample that the new test should detect.',
    omit: ['Echo'],
  },
  {
    slug: 'five-factories',
    title: 'One company, five factories',
    audience: 'Growing teams',
    agent: 'Quill',
    summary:
      'Give a typo a shorter route than a billing change. Start with a second factory for documentation.',
    task: 'Find one stale installation command in our docs. Compare it with the code and propose a one-page correction.',
    brief:
      'Documentation only. Never modify the executable or change its behavior. Report the relevant source and evidence.',
    roles: {
      Scout:
        'Call git_checkout. Locate one stale instruction, trace the current command definition and cite both locations. Clarify ambiguous version targets.',
      Patch:
        'Correct just the agreed documentation. Leave an uncommitted patch. Provide a fresh-checkout verification procedure.',
      Lens: 'Check the diff against implementation and supported versions. Flag missing prerequisites and distinguish a proposed command from one actually tested.',
    },
  },
  {
    slug: 'existing-process',
    title: 'Show me the last ticket that went backwards',
    audience: 'Multi-repo teams',
    agent: 'Lens',
    summary:
      'Turn a real handoff between web and API teams into a blueprint with explicit repository permissions.',
    task: 'Check whether the API contract supports the requested web screen. Flag missing fields before any edit.',
    brief:
      'The web checkout is primary. Treat the API as read-only. Confirm supported client versions and contract evidence. If an API change is required, ask for a separate ticket and stop for a decision. Never fabricate a field.',
  },
  {
    slug: 'ten-tickets',
    title: 'We gave ten real tickets to coding agents',
    audience: 'Engineering leads',
    type: 'Field report',
    agent: 'Echo',
    summary:
      'Ten draft PRs, 98 tests on the combined changes and one bug both reviewers missed. Here’s where we stepped in.',
    task: 'Review a keyboard queue transition end to end. Record focus at both boundaries and add regression coverage for the agreed behavior.',
    brief:
      'Keep each independent ticket scoped to one feature. Flag shared paths and prerequisites. Check keyboard behavior at both ends of a list. Tie each report to the current patch and explain what still needs human review.',
    limit: 3,
  },
].map((book, index) => ({
  type: 'Practical guide',
  number: String(index + 1).padStart(2, '0'),
  ...book,
}))
