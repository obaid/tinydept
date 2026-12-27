// Simulate the official CLIs in the disposable pairing test, with no outbound requests.
const { existsSync, writeFileSync } = require('node:fs')
const { join, basename } = require('node:path')
const home = process.env.HOME
const args = process.argv.slice(2)
const tool = basename(__filename)
const gh = tool === 'gh'
const provider = gh ? 'github' : tool === 'codex' || args.includes('codex') ? 'codex' : 'claude'
if (['claude', 'codex'].includes(tool)) {
  const dir = process.env[tool === 'codex' ? 'CODEX_HOME' : 'CLAUDE_CONFIG_DIR']
  if (
    !dir?.startsWith(join(home, '.local/share/tinydept/servers/')) ||
    basename(dir) !== tool ||
    !existsSync(dir)
  )
    process.exit(11)
}
const state = join(home, provider + '-approved')
if (tool === 'docker' && args[0] !== 'run') {
  console.log('fixture-worker')
  process.exit(0)
}
if (args.some((arg) => arg.includes('--version'))) {
  console.log(provider + ' 1.2.3')
  process.exit(0)
}
if (gh && args.join(' ') === 'auth login --help') {
  console.log('--clipboard')
} else if (gh && args[0] === 'api') {
  if (!existsSync(state) || !existsSync(join(process.env.GH_CONFIG_DIR || home, 'hosts.yml')))
    process.exit(1)
  console.log('test-operator')
} else if (args.includes('status')) {
  const signed = existsSync(state)
  if (provider === 'codex') console.error(signed ? 'Logged in using ChatGPT' : 'Not logged in')
  else
    console.log(
      JSON.stringify({
        loggedIn: signed,
        authMethod: 'claude.ai',
        apiProvider: 'firstParty',
        subscriptionType: 'max',
      }),
    )
  process.exit(signed ? 0 : 1)
} else if (args.includes('login')) {
  console.error('private terminal output')
  if (gh) {
    if (
      args.join(' ') !==
      'auth login --web --clipboard=false --hostname github.com --git-protocol https --skip-ssh-key'
    )
      process.exit(8)
    console.error('! First copy your one-time code: GH12-ABCD')
    console.error('Open this URL to continue in your web browser: https://github.com/login/device')
  } else if (provider === 'codex') {
    console.log('https://auth.openai.com/codex/device\nABCD-12345')
  } else {
    console.log('https://claude.ai/oauth/authorize?fixture=true')
    process.stdin.once('data', (line) => {
      if (line.toString().trim() !== 'test-code#state') process.exit(1)
      writeFileSync(state, 'ok')
      process.exit(0)
    })
    return
  }
  setInterval(() => {
    if (!existsSync(state)) return
    if (gh) writeFileSync(join(process.env.GH_CONFIG_DIR, 'hosts.yml'), 'simulated')
    process.exit(0)
  }, 100)
} else process.exit(1)
