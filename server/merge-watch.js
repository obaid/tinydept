import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { readPull, event, githubCredentials } from './github.js'
import { removeBlocker } from './blockers.js'

const exec = promisify(execFile)
const due = new WeakMap()
const busy = new WeakSet()
export const checkingMerge = (r) => busy.has(r)

// Resolve all merge edges together so the pinned base contains every prerequisite.
// Don't move a local branch or invalidate a pending human PR review while polling.
export async function checkMerges(f, r, save, read = readPull) {
  const edges = r.blockers
  const required = edges.filter((b) => b.until === 'merged')
  if (!required.length || r.status !== 'Blocked' || r.base || required.length !== edges.length) return
  const current = () => r.status === 'Blocked' && !r.base && r.blockers === edges
  const wait = (message) => {
    if (current() && r.mergeWait !== message) {
      r.mergeWait = message
      save(f, r)
    }
  }
  const parents = required.map((b) => f.runs.find((p) => p.id === b.id))
  const missing = parents.findIndex((p) => !p?.pr || p.shipping)
  if (missing >= 0) return wait('Waiting for run #' + required[missing].run + ' to publish a linked PR.')
  const branch = parents[0].branch
  if (!branch || parents.some((p) => p.branch !== branch))
    return wait('The PRs need the same target branch.')
  const merges = []
  const observed = []
  try {
    for (const parent of parents) {
      const p = await read(f, parent)
      if (!current()) return
      const name = 'Run #' + parent.number
      if (!p.matches || p.head !== parent.publishCommit)
        return wait(name + ' PR no longer matches the published revision.')
      if (p.state !== 'MERGED')
        return wait(
          name + (p.state === 'CLOSED' ? ' PR closed without merging.' : ' PR is awaiting merge.'),
        )
      if (!/^[a-f0-9]{40}$/.test(p.merge)) return wait(name + ' merge commit is not available yet.')
      merges.push(p.merge)
      observed.push({ parent, p })
    }
  } catch {
    return wait('Unable to verify the PR on GitHub. Retrying automatically.')
  }
  const git = async (...args) =>
    (
      await exec('git', ['-C', f.repo, '-c', 'core.hooksPath=/dev/null', ...args], {
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
        timeout: 60000,
      })
    ).stdout.trim()
  let sha
  try {
    await git('check-ref-format', 'refs/heads/' + branch)
    const ref = 'refs/foundry/bases/' + r.id
    await git(
      ...githubCredentials,
      'fetch',
      '--no-tags',
      '--no-write-fetch-head',
      '--no-recurse-submodules',
      'https://github.com/' + f.github + '.git',
      '+refs/heads/' + branch + ':' + ref,
    )
    sha = await git('rev-parse', '--verify', ref + '^{commit}')
    for (const merge of merges) await git('merge-base', '--is-ancestor', merge, sha)
  } catch {
    return wait(
      'Waiting for a verified fetch of ' + branch + ' containing the merge. Retrying automatically.',
    )
  }
  if (!current()) return
  const changed = []
  for (const { parent, p } of observed) {
    if (parent.pull?.state === 'MERGED') continue
    parent.pull = { ...p, synced: Date.now() }
    parent.updated = Math.max(Date.now(), parent.updated + 1)
    event(parent, 'Verified PR merge · ' + p.merge.slice(0, 10), 'Scheduler')
    changed.push(parent)
  }
  r.mergeBase = { sha, branch, merges }
  delete r.mergeWait
  for (const b of required)
    removeBlocker(r, b.run, 'Scheduler · ' + branch + ' @ ' + sha.slice(0, 10), true)
  r.updated = Math.max(Date.now(), r.updated + 1)
  save(f, [r, ...changed])
}

export function watchMerges(f, r, save) {
  if (!r.blockers?.some((b) => b.until === 'merged') || busy.has(r) || due.get(r) > Date.now()) return
  busy.add(r)
  checkMerges(f, r, save)
    .catch(() => console.error('Merge check failed for run', r.number))
    .finally(() => {
      busy.delete(r)
      due.set(r, Date.now() + 30000)
    })
}
