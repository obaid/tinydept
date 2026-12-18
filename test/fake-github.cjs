#!/usr/bin/env node
// Runs against the test's local bare Git remote only.
const fs = require('node:fs')
const { execFileSync } = require('node:child_process')
const { join, dirname } = require('node:path')
const root = dirname(dirname(__filename))
const file = join(root, 'pull.json')
const args = process.argv.slice(2)
const [cmd, op] = args
const pull = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null
const save = (p) => fs.writeFileSync(file, JSON.stringify(p))
const answer = (x) => console.log(JSON.stringify(x))
if (cmd === 'pr' && op === 'create') {
  const branch = args[args.indexOf('--head') + 1]
  const headRefOid = execFileSync(
    'git',
    ['--git-dir=' + join(root, 'remote.git'), 'rev-parse', branch],
    { encoding: 'utf8' },
  ).trim()
  if (!args.includes('--draft')) process.exit(5)
  save({
    state: 'OPEN',
    isDraft: true,
    headRefName: branch,
    headRefOid,
    baseRefName: 'main',
    baseRefOid: 'b'.repeat(40),
    isCrossRepository: false,
    author: { login: 'test' },
    mergeStateStatus: 'CLEAN',
    statusCheckRollup: [],
  })
  console.log('https://github.com/example/project/pull/1')
} else if (cmd === 'pr' && op === 'view') answer(pull)
else if (cmd === 'pr' && op === 'ready') save({ ...pull, isDraft: false })
else if (cmd === 'api' && op.startsWith('repos/example/project/pulls?')) answer([])
else if (cmd === 'api' && op.includes('deployments?'))
  answer(
    fs.existsSync(join(root, 'deployed'))
      ? [{ sha: pull.mergeCommit.oid, id: 7, environment: 'Production' }]
      : [],
  )
else if (cmd === 'api' && op.includes('deployments/7/statuses'))
  answer([{ state: 'success', created_at: new Date().toISOString() }])
else if (
  cmd === 'api' &&
  args.includes('repos/example/project/pulls/1/merge') &&
  args.includes('sha=' + pull.headRefOid) &&
  !pull.isDraft
) {
  const sha = 'a'.repeat(40)
  save({ ...pull, state: 'MERGED', mergedAt: new Date().toISOString(), mergeCommit: { oid: sha } })
  answer({ merged: true, sha })
} else process.exit(6)
