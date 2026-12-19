import semver from 'semver'
import pkg from '../package.json' with { type: 'json' }

export const currentVersion = pkg.version
const registry = 'https://registry.npmjs.org/tinydept/latest'
const minute = 60_000

// Only stable, canonical versions may appear in a suggested shell command.
function stable(value) {
  return typeof value === 'string' && semver.valid(value) === value && !semver.prerelease(value)
}

export function createReleaseCheck({
  request = fetch,
  now = Date.now,
  disabled = process.env.FOUNDRY_UPDATE_CHECK === '0',
} = {}) {
  let latest = null,
    checkedAt = null,
    attemptedAt = null,
    failed = false,
    pending
  function state() {
    return {
      current: currentVersion,
      latest,
      checkedAt,
      disabled,
      failed,
      checking: !!pending,
      available: !!latest && semver.gt(latest, currentVersion),
      canCheck: !disabled && !pending && (attemptedAt === null || now() - attemptedAt >= minute),
    }
  }
  async function lookup() {
    try {
      const res = await request(registry, { redirect: 'error', signal: AbortSignal.timeout(4000) })
      if (!res.ok) throw Error('Registry unavailable')
      const data = await res.json()
      if (data.name !== 'tinydept' || !stable(data.version)) throw Error('Unexpected package metadata')
      latest = data.version
      checkedAt = now()
      failed = false
    } catch {
      // Keep the last known release through transient network failures.
      failed = true
    }
  }
  function check(manual = false) {
    if (pending) return pending
    const interval = manual ? minute : failed ? 15 * minute : 360 * minute
    if (disabled || (attemptedAt !== null && now() - attemptedAt < interval)) return
    attemptedAt = now()
    pending = lookup().finally(() => {
      pending = null
    })
    return pending
  }
  return { state, check }
}

export const releases = createReleaseCheck(pkg.tinydeptDirect ? { disabled: true } : {})

export function reopenMessage(address, identity) {
  const running = identity.version
  const known = typeof running === 'string' && semver.valid(running) === running
  const latest = identity.latest
  const target = stable(latest) && semver.gt(latest, currentVersion) ? latest : currentVersion
  const lines = [
    'Already running · ' + address,
    'Tiny Dept. ' + (known ? 'v' + running : 'version unknown') + ' · Launcher v' + currentVersion,
  ]
  if (running === undefined) lines.push('An older instance is running. It predates version reporting.')
  else if (!known) lines.push('The running instance reported an unrecognized version.')
  else if (semver.lt(running, target))
    lines.push('An older instance is running. Tiny Dept. v' + target + ' is available.')
  else return lines.join('\n')
  lines.push('Reopening the existing dashboard without restarting it.')
  if (identity.update && stable(latest) && known && semver.gt(latest, running)) {
    lines.push('To upgrade, select Update available → Update and restart in the dashboard.')
    return lines.join('\n')
  }
  lines.push(
    'To switch versions, wait for active work to finish, then press Ctrl+C in the original terminal.',
    pkg.tinydeptDirect ? 'From this project, run: npx https://tinydept.dev/v' + currentVersion + '.tgz' : 'From this project, run: npx tinydept@' + target,
  )
  return lines.join('\n')
}
