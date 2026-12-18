import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { setTimeout as delay } from 'node:timers/promises'
import { worktreeCommands } from '../server/worktrees.js'

const exec = promisify(execFile)
const git = async (dir, ...args) =>
  (await exec('git', ['-c', 'core.hooksPath=/dev/null', '-C', dir, ...args])).stdout.trimEnd()

test(
  'linked checkouts share a worktree queue, other repos can run and failures release the queue',
  {
    timeout: 15000,
  },
  async (t) => {
    const temp = await mkdtemp(join(tmpdir(), 'foundry-git-'))
    t.after(() => rm(temp, { recursive: true, force: true }))
    const primary = join(temp, 'main')
    const linked = join(temp, 'linked')
    const other = join(temp, 'other')
    await git(temp, 'init', '-q', primary)
    await git(temp, 'init', '-q', other)
    await git(
      primary,
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.invalid',
      'commit',
      '-qm',
      'Base',
      '--allow-empty',
    )
    await git(primary, 'worktree', 'add', '--detach', linked, 'HEAD')

    let active = 0
    let peak = 0
    const started = Promise.withResolvers()
    const release = Promise.withResolvers()
    const worktree = worktreeCommands(async (source, command, action, ...args) => {
      if (command !== 'worktree') return git(source, command, action, ...args)
      if (source === other) return 'independent'
      peak = Math.max(peak, ++active)
      try {
        if (action === 'fail') {
          started.resolve()
          await release.promise
          throw Error('checkout failed')
        }
        await delay(15)
        return await git(source, command, action, ...args)
      } finally {
        active--
      }
    })
    const failed = assert.rejects(worktree(primary, 'fail'), /checkout failed/)
    await started.promise
    const paths = Array.from({ length: 6 }, (_, i) => join(temp, 'stage-' + i, 'repo'))
    const additions = paths.map((path, i) =>
      worktree(i % 2 ? linked : primary, 'add', '--detach', path, 'HEAD'),
    )
    try {
      assert.equal(await worktree(other, 'list'), 'independent')
    } finally {
      release.resolve()
    }
    await Promise.all([failed, ...additions])
    await Promise.all(paths.map((path, i) => worktree(i % 2 ? primary : linked, 'remove', path)))
    assert.equal(peak, 1)
    assert.equal((await git(primary, 'worktree', 'list')).split('\n').length, 2)
  },
)
