import { realpath } from 'node:fs/promises'
import { resolve } from 'node:path'

// Git scans the shared worktrees directory during add/remove. Another checkout
// can be visible there before Git finishes writing its commondir file.
// Serialize only those commands. Agent work and unrelated repositories stay parallel.
export function worktreeCommands(git) {
  const pending = new Map()
  return async (source, ...args) => {
    const common = await realpath(resolve(source, await git(source, 'rev-parse', '--git-common-dir')))
    const previous = pending.get(common) ?? Promise.resolve()
    const operation = previous.then(() => git(source, 'worktree', ...args))
    // Return the error to this caller but let the next command run after a failure.
    const ready = operation.catch(() => {})
    pending.set(common, ready)
    try {
      return await operation
    } finally {
      if (pending.get(common) === ready) pending.delete(common)
    }
  }
}
