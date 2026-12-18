import test from 'node:test'
import assert from 'node:assert/strict'
import {
  issueDependencies,
  sourceIssue,
  canSchedule,
  deliveryStatus,
  needsVideo,
  draftText,
} from '../src/delivery.js'

test('explicit dependencies resolve by repository and issue, never by run number', () => {
  const f = {
    github: 'Org/Repo',
    runs: [
      { number: 4, githubIssue: 'org/repo#42' },
      { number: 42, githubIssue: 'org/repo#50', intake: true },
    ],
  }
  const r = {
    id: 'child',
    intake: true,
    githubIssue: 'org/repo#51',
    prompt:
      'See #50\nDepends on #42, #44 and other/repo#9.\n- Blocked by: https://github.com/org/repo/issues/50\nDepends on org/Repo#42',
  }
  assert.deepEqual(issueDependencies(f, r), [
    { issue: 'org/repo#42', run: 4, reason: '' },
    { issue: 'org/repo#44', run: null, reason: 'No matching run' },
    { issue: 'other/repo#9', run: null, reason: 'Different repository' },
    { issue: 'org/repo#50', run: null, reason: 'Approve its intake first' },
  ])
  assert.equal(sourceIssue(r, f.github), '#51')
  assert.equal(sourceIssue(r, 'other/repo'), '')
  f.runs.push({ number: 6, githubIssue: 'org/repo#42' })
  assert.equal(issueDependencies(f, r)[0].run, null)
})
test('only human intake may precede a scheduled check', () => {
  const r = {
    status: 'Blocked',
    blockedFrom: 'Queued',
    history: [{ user: true, approvedGroup: 'Intake' }],
  }
  assert.equal(canSchedule(r), true)
  for (const extra of [
    { base: 'abc' },
    { firstStarted: 99 },
    { worktree: '/tmp' },
    { history: [{ step: 0 }] },
  ])
    assert.ok(!canSchedule({ ...r, ...extra }))
})
test('draft evidence stays bound to the current tree and closing an issue is opt-in', () => {
  const plan = { video: true, steps: 'click Start', path: '/' }
  const r = {
    hasPatch: true,
    title: 'GitHub #5 · Update',
    previewTree: 'b',
    config: { agents: [{ stage: 'Ship' }], requireVideo: true },
    history: [{ step: 0, text: 'PR title: Open\n\nFixes #3' }],
    evidence: [{ tree: 'a', stage: 'Manual review', plan, error: 'stale error' }],
  }
  assert.ok(needsVideo(r))
  assert.doesNotMatch(draftText(r), /stale error|Fixes|PR title/)
  r.evidence.push({ tree: 'b', stage: 'Verify', by: 'Lens', plan })
  r.history[0].text = '# Pull request: A nested title\n\n## Summary\nDescription'
  assert.ok(!needsVideo(r))
  assert.doesNotMatch(draftText(r), /nested title/)
  assert.match(draftText(r), /## Summary/)
  assert.match(draftText(r), /Agent · Lens.*Passed/)
  r.evidence.push({ tree: 'b', stage: 'Manual review', plan, error: 'expected Stop' })
  assert.match(draftText(r), /Reviewer.*FAILED/)
  assert.ok(needsVideo(r))
  assert.equal(deliveryStatus(r), 'Local patch')
  r.pr = 'https://github.com/Org/Repo/pull/5'
  assert.equal(deliveryStatus(r), 'Draft awaiting approval')
  r.pull = { state: 'MERGED', matches: true }
  assert.equal(deliveryStatus(r), 'Merged')
})
