import { test } from 'node:test'
import assert from 'node:assert/strict'
import { matchesRun, replayable } from '../src/delivery.js'
import { filesFromPatch } from '../src/diff.js'
import { addBlockers } from '../server/blockers.js'

test('run number queries do not pick up GitHub issue numbers', () => {
  const r = { number: 11, title: 'GitHub #1', agentNames: ['Scout'], stages: ['Triage'] }
  for (const q of ['#1', 'Run #1', 'run 1']) assert.equal(matchesRun(r, q), false)
  for (const q of ['#11', 'RUN #11', ' run 11 ', 'Scout', 'Triage', 'GitHub #1'])
    assert.ok(matchesRun(r, q))
  assert.ok(replayable({ status: 'Completed', base: 'abc' }))
  assert.equal(replayable({ status: 'Completed', base: 'abc', reviewOnly: true }), false)
})
test('large patches retain every file, including paths with spaces, deletes and binary data', () => {
  const raw = [
    'diff --git a/one file b/one file',
    '--- a/one file',
    '+++ b/one file\t',
    '@@ -1 +1 @@',
    '-old',
    '+' + 'x'.repeat(100001),
    '+++ another',
    'diff --git a/old b/old',
    'deleted file mode 100644',
    '--- a/old',
    '+++ /dev/null',
    '@@ -1 +0,0 @@',
    '-one',
    'diff --git a/test.png b/test.png',
    'GIT binary patch',
    'literal 0',
    '',
  ].join('\n')
  const files = filesFromPatch(raw)
  assert.deepEqual(
    files.map((f) => f.name),
    ['one file', 'old', 'test.png'],
  )
  assert.equal(files[0].added, 2)
  assert.equal(files[1].mode, 'Deleted')
  assert.ok(files[2].binary)
  assert.equal(files.flatMap((f) => f.lines).join('\n') + '\n', raw)
  assert.equal(
    filesFromPatch('diff --git a/old b/new name\nrename from old\nrename to new name\n')[0].name,
    'new name',
  )
})
test('cancelled dependencies require explicit manual release', () => {
  const parent = { id: 'p', number: 1, status: 'Cancelled' },
    run = { id: 'r', number: 2, status: 'Queued' },
    f = { runs: [parent, run] }
  const add = (until) =>
    addBlockers(f, run, [{ run: 1, reason: 'Needs upstream review', until }], 'Owner')
  for (const mode of ['completed', 'merged']) assert.throws(() => add(mode), /manual confirmation/)
  add('confirmed')
  assert.equal(run.status, 'Blocked')
})
