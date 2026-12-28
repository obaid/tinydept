// Host execution is a decision made by this machine's owner, never by a
// blueprint, imported project, ticket, agent, or run configuration.
import { existsSync, mkdirSync, readFileSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { z } from 'zod'
import { deployment, nativeServer, privateFile, savePrivate } from './deployment.js'

const settings = z
  .object({
    enabled: z.boolean(),
    install: z.boolean(),
    variables: z.string().max(8192),
  })
  .strict()

export function previewVariables(text) {
  const result = {}
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue
    const pair = /^([A-Z][A-Z0-9_]{0,63})=([^\0]*)$/.exec(line)
    if (!pair) throw Error('Enter preview variables as NAME=value, one per line.')
    const [, key, value] = pair
    if (
      /^(PATH$|HOME$|USER$|SHELL$|PORT$|HOST|CI$|IFS$|ENV$|SHLVL$|CDPATH$|TMP|LD_|DYLD_|BASH|XDG_|NODE_(?!ENV$)|NPM_|YARN_|BUN_|PNPM_|COREPACK_|COMPOSER_|PHP_|GIT_|SSH_|PLAYWRIGHT_|TINYDEPT_|FOUNDRY_)/.test(
        key,
      )
    )
      throw Error('Reserved preview variable: ' + key)
    if (key in result) throw Error('Duplicate preview variable: ' + key)
    result[key] = value
  }
  return result
}

export function nativeProblem() {
  if (process.platform !== 'linux') return 'Native previews require Linux.'
  if (process.getuid() === 0) return 'Run Tiny Dept. as a regular user, not root.'
  if (!existsSync('/usr/bin/bwrap'))
    return 'Install Bubblewrap with npx tinydept install-browser --native --install-deps.'
  const probe = spawnSync(
    '/usr/bin/bwrap',
    ['--unshare-all', '--die-with-parent', '--ro-bind', '/', '/', '--', '/bin/true'],
    { stdio: 'ignore', timeout: 4000 },
  )
  if (probe.status !== 0)
    return 'Bubblewrap cannot create private Linux namespaces. Check user namespace support or use Docker.'
  return ''
}

let host
export function configurePreviews(root, eligible) {
  host = undefined
  checked = 0
  if (!root || (process.platform !== 'linux' && !nativeServer())) return
  const { dir } = deployment(root)
  const file = join(dir, 'preview-settings.json')
  let state = { enabled: false, install: true, variables: '' }
  if (eligible() && privateFile(dir, true) && privateFile(file)) {
    state = settings.parse(JSON.parse(readFileSync(file, 'utf8')))
    previewVariables(state.variables)
  }
  host = { dir, file, state, eligible }
}

let probe,
  checked = 0
export function previewSettings() {
  if (!host?.eligible()) return
  if (!checked || Date.now() - checked > 30000) {
    probe = nativeProblem()
    checked = Date.now()
  }
  return {
    ...host.state,
    problem: probe,
    docker:
      !nativeServer() &&
      (existsSync('/usr/bin/docker') ||
        existsSync('/usr/local/bin/docker') ||
        !!process.env.DOCKER_HOST),
  }
}

export function preparePreviewSettings(input, actor) {
  if (!actor.owner || actor.control || !host?.eligible())
    throw Error('Only the owner of a private Linux project can enable native previews.')
  const next = settings.parse(input)
  previewVariables(next.variables)
  checked = 0
  if (next.enabled && previewSettings().problem) throw Error(probe)
  const { dir, file } = host
  if (!privateFile(dir, true)) mkdirSync(dir, { recursive: true, mode: 0o700 })
  if (realpathSync(dir) !== dir || !privateFile(dir, true))
    throw Error('Use a private server directory without symlinks.')
  return () => {
    savePrivate(file, next)
    host.state = next
  }
}

export function nativePolicy() {
  if (host?.eligible() && host.state.enabled) {
    const { problem } = previewSettings()
    if (problem) throw Error(problem)
    return { ...host.state, dir: host.dir }
  }
  if (nativeServer() || (host?.eligible() && !previewSettings().docker))
    throw Error('Enable native previews and tests in Settings → Previews for this trusted project.')
  return null
}
