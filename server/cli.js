import { dockerProbe, loginCommand } from './isolation.js'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { homedir } from 'node:os'
const exec = promisify(execFile)
export const restricted = ['--restricted', '--safe-mode', '--strict-mcp-config']
export const names = { codex: 'Codex', claude: 'Claude Code' }
export function binary(cli) {
  if (cli === 'codex') return process.env.FOUNDRY_CODEX || 'codex'
  if (cli === 'claude') return process.env.FOUNDRY_CLAUDE || 'claude'
  throw Error('Unknown CLI')
}
// Authentication and inference see the same limited environment. Do not inherit
// API keys, provider endpoints, OAuth overrides or Tiny Dept. webhook credentials.
export function environment(cli) {
  const keys = [
    'PATH',
    'HOME',
    'USER',
    'LANG',
    'TMPDIR',
    'SHELL',
    'TERM',
    'SystemRoot',
    cli === 'codex' ? 'CODEX_HOME' : cli === 'claude' ? 'CLAUDE_CONFIG_DIR' : 'GH_CONFIG_DIR',
  ]
  const env = Object.fromEntries(keys.filter((k) => process.env[k]).map((k) => [k, process.env[k]]))
  return env
}
export function workerProfile(workspace) {
  return workspace && (workspace.id !== 'default' || workspace.isolated) ? workspace.id : undefined
}
export async function probe(cli, profile) {
  const name = names[cli]
  const login = profile
    ? loginCommand(profile, cli)
    : cli === 'codex'
      ? 'codex login'
      : 'claude auth login'
  const result = { name, login, ready: false, account: null }
  try {
    const args = cli === 'codex' ? ['login', 'status'] : [...restricted, 'auth', 'status', '--json']
    const { stdout, stderr } = profile
      ? await dockerProbe(profile, cli, args)
      : await exec(binary(cli), args, {
          env: environment(cli),
          cwd: homedir(),
          timeout: 8000,
          maxBuffer: 65536,
        })
    if (cli === 'codex') {
      if (/^Logged in using ChatGPT\b/im.test(stdout + '\n' + stderr)) result.account = 'ChatGPT'
    } else {
      const status = JSON.parse(stdout)
      if (
        status.loggedIn &&
        status.authMethod === 'claude.ai' &&
        status.apiProvider === 'firstParty' &&
        !status.apiKeySource
      ) {
        const type = String(status.subscriptionType || '')
        result.account =
          {
            max: 'Claude Max',
            pro: 'Claude Pro',
            team: 'Claude Team',
            enterprise: 'Claude Enterprise',
            ultra: 'Claude Ultra',
          }[type] || 'Claude.ai'
      }
    }
    result.ready = !!result.account
    result.message = result.account || 'Account login required'
  } catch (e) {
    if (
      e.code === 1 &&
      /Not logged in|"loggedIn":\s*false/i.test(String(e.stdout) + ' ' + String(e.stderr))
    ) {
      result.message = 'Account login required'
      return result
    }
    result.message = profile
      ? e.message
      : e.code === 'ENOENT'
        ? 'CLI not installed'
        : e.killed
          ? 'Login check timed out'
          : 'Check CLI version and sign-in'
  }
  return result
}

const statuses = new Map()
export async function runnerStatus(force = false, profile) {
  const item = statuses.get(profile)
  if (!force && item && Date.now() < item.until) return item.promise
  const promise = Promise.all(Object.keys(names).map(async (k) => [k, await probe(k, profile)])).then(
    Object.fromEntries,
  )
  statuses.set(profile, { promise, until: Date.now() + 30000 })
  return promise
}
export async function command(cli, model, write, profile, bridge, designing = false) {
  const status = await probe(cli, profile)
  if (!status.ready) {
    statuses.delete(profile)
    throw Error(
      status.name +
        ' · ' +
        status.message +
        '. Open CLI sign-ins in the dashboard as the runner owner. No API key fallback.',
    )
  }
  const tools = write ? 'Read,Glob,Grep,Edit,Write' : 'Read,Glob,Grep'
  const choice = model ? ['--model', model] : []
  // Nested bubblewrap is unavailable under Docker's default seccomp profile.
  // Use the external worker boundary only inside a verified Docker session.
  const args =
    cli === 'codex'
      ? [
          'exec',
          '--ignore-user-config',
          '--ephemeral',
          ...(designing
            ? ['--skip-git-repo-check', '--disable', 'shell_tool', '--disable', 'unified_exec']
            : []),
          '--json',
          '--sandbox',
          profile ? 'danger-full-access' : write ? 'workspace-write' : 'read-only',

          ...(bridge
            ? [
                '-c',
                'mcp_servers.foundry.url=' + JSON.stringify(bridge.url),
                '-c',
                'mcp_servers.foundry.required=true',
                '-c',
                'mcp_servers.foundry.default_tools_approval_mode="approve"',
              ]
            : []),
          ...choice,
          '-',
        ]
      : [
          ...(bridge
            ? [
                '--restricted',
                '--strict-mcp-config',
                '--mcp-config',
                JSON.stringify({ mcpServers: { foundry: { type: 'http', url: bridge.url } } }),
                '--setting-sources',
                '',
                '--settings',
                '{"disableAllHooks":true}',
              ]
            : restricted),
          '--print',
          '--verbose',
          '--output-format',
          'stream-json',
          '--no-session-persistence',
          '--disable-slash-commands',
          '--permission-mode',
          'dontAsk',
          '--tools',
          designing ? '' : tools,
          ...(designing && !bridge
            ? []
            : [
                '--allowedTools',
                [
                  ...(designing ? [] : [tools]),
                  ...(bridge?.names || []).map((n) => 'mcp__foundry__' + n),
                ].join(','),
              ]),
          ...choice,
        ]
  if (profile) return { exe: cli, args, account: status.account }
  return { exe: binary(cli), env: environment(cli), args, account: status.account }
}
