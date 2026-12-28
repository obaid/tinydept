import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { randomBytes, createHash } from 'node:crypto'
import { dirname, join } from 'node:path'
import { homedir, userInfo } from 'node:os'
import { createInterface } from 'node:readline/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { issueKey } from './auth.js'
import {
  deployment,
  privateFile,
  savePrivate,
  serverConfig,
  controlRequest,
  configureRunner,
} from './deployment.js'
import { initFolder } from './project-folder.js'
import { currentVersion } from './releases.js'

function run(bin, args, options = {}) {
  return execFileSync(bin, args, { encoding: 'utf8', stdio: 'pipe', timeout: 30000, ...options })?.trim()
}
function available(bin, ...args) {
  try {
    return run(bin, args) || true
  } catch {
    return false
  }
}
function live(bin, ...args) {
  run(bin, args, { stdio: 'inherit', timeout: 0 })
}
function system(...args) {
  live('systemctl', '--user', ...args)
}
async function confirm(prompt) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) return false
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  try {
    return /^y(es)?$/i.test((await rl.question(prompt + ' [y/N] ')).trim())
  } finally {
    rl.close()
  }
}

export function checkOrigin(origin) {
  if (!origin) return ''
  if (!URL.canParse(origin) || !origin.startsWith('https://') || new URL(origin).origin !== origin)
    throw Error(
      'Use an exact HTTPS origin like https://factory.example.com without a path or trailing slash.',
    )
  return origin
}

function connectInfo({ origin, port, native }) {
  if (native) console.log('Agents · Native · owner only · runs as the service user')
  console.log('Dashboard · ' + (origin || 'http://127.0.0.1:' + port))
  if (origin)
    console.log(
      'Point your HTTPS proxy at 127.0.0.1:' + port + ' and preserve the original Host header.',
    )
  else
    console.log(
      'On your laptop, replace YOUR_VPS with its SSH hostname or IP.\n  ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:' +
        port +
        ':127.0.0.1:' +
        port +
        ' ' +
        userInfo().username +
        '@YOUR_VPS',
    )
}
function pairingInfo({ origin, port }) {
  console.log('Owner setup · ' + (origin || 'http://127.0.0.1:' + port) + '/pair')
  console.log(
    'Approve only a code received directly from the owner with npx tinydept deploy approve CODE.',
  )
  console.log('The owner chooses a private passphrase in the paired browser.')
}
function resetOwner(paths) {
  const { token, record } = issueKey('Owner', 'admin')
  savePrivate(paths.accounts, [{ ...record, claimUntil: Date.now() + 20 * 60000 }])
  console.log(
    '\nOne-time owner setup code · expires in 20 minutes\n' +
      token +
      '\nEnter it on the sign-in screen. Save the access key shown in your browser privately.\n',
  )
}

function dependencies(native) {
  const checks = [
    ['Git', available('git', '--version')],
    ['tar', available('tar', '--version')],
  ]
  if (!native)
    checks.push(['Docker engine', available('docker', 'version', '--format', '{{.Server.Version}}')])
  for (const [name, version] of checks)
    console.log(
      (version ? '✓ ' : '× ') +
        name +
        (version ? ' · ' + String(version).split('\n')[0] : ' unavailable'),
    )
  console.log(
    available('gh', '--version')
      ? '✓ GitHub CLI installed'
      : '· GitHub CLI is optional. Install it in the setup wizard.',
  )
  return checks.filter(([, v]) => !v).map(([name]) => name)
}
async function prepareHost(opts) {
  const missing = dependencies(opts.native)
  if (missing.length && !opts.check && process.platform === 'linux' && existsSync('/usr/bin/apt-get')) {
    const packages = []
    if (missing.includes('Git')) packages.push('git')
    if (missing.includes('tar')) packages.push('tar')
    if (missing.includes('Docker engine') && !available('docker', '--version'))
      packages.push('docker.io')
    if (
      packages.length &&
      (opts['install-deps'] ||
        (await confirm(
          'Install ' + packages.join(', ') + ' from this server’s apt repositories using sudo?',
        )))
    ) {
      live('sudo', '/usr/bin/apt-get', 'update')
      live('sudo', '/usr/bin/apt-get', 'install', '-y', ...packages)
      if (packages.includes('docker.io')) live('sudo', 'systemctl', 'enable', '--now', 'docker')
      if (!dependencies(opts.native).length) return
    }
  }
  if (opts.native && missing.length)
    throw Error('Install the missing tools first. ' + missing.join(', '))
  if (missing.includes('Docker engine') && available('docker', '--version'))
    throw Error(
      'This account cannot reach Docker. Start Docker or configure rootless Docker. On a dedicated VPS, a trusted administrator can grant root-equivalent access with sudo usermod -aG docker "$USER". Reconnect after the user manager restarts, then run deploy again.',
    )
  if (missing.length)
    throw Error(
      'Install the missing tools and make Docker available to this account. Docker group membership grants root-level access. See the self-hosting guide.',
    )
}

export function workerTag(pkg) {
  const hash = createHash('sha256')
  for (const file of ['Dockerfile', 'entry.mjs']) hash.update(readFileSync(join(pkg, 'worker', file)))
  return 'tinydept-worker:' + hash.digest('hex').slice(0, 16)
}

function prepareWorker(pkg, opts) {
  const image = process.env.FOUNDRY_WORKER_IMAGE || workerTag(pkg)
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_.:/@-]*$/.test(image)) throw Error('Invalid Docker image.')
  if (!available('docker', 'image', 'inspect', image, '--format', '{{.Id}}')) {
    if (process.env.FOUNDRY_WORKER_IMAGE)
      throw Error('Install your configured FOUNDRY_WORKER_IMAGE first.')
    if (opts.check) {
      console.log('· Deployment will build the bundled agent image.')
      return image
    }
    console.log('Building Docker worker · Claude Code + Codex')
    live('docker', 'build', '-t', image, join(pkg, 'worker'))
  }
  const versions = run('docker', [
    'run',
    '--rm',
    '--pull=never',
    '--network=none',
    '--cap-drop=ALL',
    '--security-opt=no-new-privileges',
    '--read-only',
    '--tmpfs=/tmp:rw',
    image,
    'sh',
    '-c',
    'claude --version && codex --version',
  ])
  console.log('✓ Worker · ' + versions.split('\n').join(' · '))
  return image
}

// Use the exact launcher package (including its compiled assets), independent
// of npm exec's evictable cache. Never run package lifecycle scripts here.
export function installRuntime(pkg, paths) {
  const runtime = mkdtempSync(join(paths.dir, 'release-' + currentVersion + '-'))
  const env = { PATH: process.env.PATH, HOME: homedir(), npm_config_ignore_scripts: 'true' }
  try {
    const archive = run('npm', ['pack', '--quiet', '--ignore-scripts', '--pack-destination', runtime], {
      cwd: pkg,
      env,
    })
    if (!/^[\w.-]+\.tgz$/.test(archive)) throw Error('Unable to stage the server package.')
    const file = join(runtime, archive)
    writeFileSync(join(runtime, 'package.json'), '{"private":true}')
    run(
      'npm',
      [
        'install',
        '--prefix',
        runtime,
        '--no-fund',
        '--no-audit',
        '--ignore-scripts',
        '--omit=dev',
        file,
      ],
      { cwd: runtime, env, timeout: 240000, stdio: 'inherit' },
    )
    rmSync(file)
    const name = JSON.parse(readFileSync(join(pkg, 'package.json'))).name
    const child = join(runtime, 'node_modules', name)
    if (
      !existsSync(join(child, 'dist', 'index.html')) ||
      run(process.execPath, [join(child, 'bin/tinydept.js'), '--version'], { cwd: runtime, env }) !==
        currentVersion
    )
      throw Error('The installed service failed its version check.')
    return child
  } catch (error) {
    rmSync(runtime, { recursive: true, force: true })
    throw error
  }
}

function escapeUnit(str) {
  if (!str || /[\x00-\x1f\x7f]/.test(str)) throw Error('Unsupported character in service path.')
  return str.replaceAll('%', '%%').replaceAll('\\', '\\\\').replaceAll('"', '\\"')
}

export function serviceUnit(root, pkg) {
  const node = process.execPath
  const path = [dirname(node), '/usr/local/bin', '/usr/bin', '/bin'].join(':')
  const command = [node, join(pkg, 'bin/tinydept.js'), 'deploy', 'serve']
    .map((v) => '"' + escapeUnit(v).replaceAll('$', '$$$$') + '"')
    .join(' ')
  return [
    '[Unit]',
    'Description=Tiny Dept. project server',
    'StartLimitIntervalSec=0',
    '',
    '[Service]',
    'Type=exec',
    'WorkingDirectory=' + escapeUnit(root),
    'Environment="PATH=' + escapeUnit(path) + '"',
    'ExecStart=' + command,
    'Restart=on-failure',
    'RestartSec=10s',
    'TimeoutStopSec=25s',
    'KillMode=mixed',
    'UMask=0077',
    'NoNewPrivileges=yes',
    '',
    '[Install]',
    'WantedBy=default.target',
    '',
  ].join('\n')
}
async function prepareService(opts) {
  if (
    process.platform !== 'linux' ||
    !available('systemctl', '--user', 'show', '--property=Version', '--value')
  )
    throw Error(
      'Use an SSH login with a Linux systemd user manager, or use deploy --foreground with your own supervisor.',
    )
  const user = userInfo().username
  // Some minimal Debian images provide a user manager without a session
  // bus. The installed unit also checks Docker on every boot in its own context.
  if (
    !opts.native &&
    existsSync('/run/user/' + process.getuid() + '/bus') &&
    !available(
      'systemd-run',
      '--user',
      '--pipe',
      '--wait',
      '--collect',
      '--quiet',
      'docker',
      'version',
      '--format',
      '{{.Server.Version}}',
    )
  )
    throw Error(
      'The systemd user service cannot reach Docker. After changing group membership, restart your user manager or reboot the VPS when safe and try again.',
    )
  if (available('loginctl', 'show-user', user, '-p', 'Linger', '--value') !== 'yes') {
    if (opts.check) return console.log('· Enable lingering so the service starts at boot.')
    if (
      opts['enable-linger'] ||
      (await confirm(
        'Enable loginctl lingering for ' + user + ' to keep services running after logout and reboot?',
      ))
    ) {
      if (!available('loginctl', 'enable-linger', user)) live('sudo', 'loginctl', 'enable-linger', user)
    } else
      throw Error(
        'Enable lingering with sudo loginctl enable-linger "$USER" or use deploy --foreground.',
      )
  }
  console.log('✓ systemd user services available after logout')
}

function active(marker) {
  if (!existsSync(marker)) return false
  const { pid } = JSON.parse(readFileSync(marker))
  if (!Number.isInteger(pid) || pid < 1) throw Error('Invalid instance marker.')
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return e.code !== 'ESRCH'
  }
}

async function ready(paths, config) {
  for (let n = 0; n < 100; n++) {
    try {
      const id = await controlRequest(paths.socket, 'project/identity')
      if (id.root === config.root && id.version === config.version) return
    } catch {}
    await delay(400)
  }
  throw Error('Service has not reported ready. Check npx tinydept deploy logs.')
}

export function configureServer(paths, config) {
  if (!privateFile(paths.accounts) || !privateFile(join(paths.dir, 'credentials.key')))
    throw Error('Restore the server account file and credentials key from backup.')
  configureRunner(paths, config)
  if (config.native) {
    for (const dir of [process.env.CODEX_HOME, process.env.CLAUDE_CONFIG_DIR]) {
      if (!privateFile(dir, true)) mkdirSync(dir, { mode: 0o700 })
    }
  }
  process.env.FOUNDRY_ACCOUNTS = paths.accounts
  process.env.FOUNDRY_ORIGIN = checkOrigin(config.origin)
}

// deploy serve is the installed systemd entry point. It never provisions,
// prompts, updates the worker, or prints an owner setup code to the journal.
export async function deploy({ root, pkg, marker, opts, words, choosePort }) {
  const paths = deployment(root)
  const [action] = words
  if (
    action &&
    (opts.check ||
      opts.native ||
      opts.foreground ||
      opts.pair ||
      opts.port ||
      opts.origin !== undefined ||
      opts.ssh ||
      opts['enable-linger'] ||
      opts['install-deps'])
  )
    throw Error('Deployment options apply to setup only. Run deploy without a service action.')
  if (action === 'list' && words.length === 1) {
    const parent = dirname(paths.dir)
    const entries = existsSync(parent)
      ? readdirSync(parent).filter((name) => /^[a-f0-9]{16}$/.test(name))
      : []
    let found = 0
    for (const entry of entries) {
      const dir = join(parent, entry)
      const file = join(dir, 'server.json')
      if (!privateFile(dir, true) || !privateFile(file)) continue
      const { root: checkout } = JSON.parse(readFileSync(file))
      const instance = deployment(checkout)
      if (instance.dir !== dir) continue
      const config = serverConfig(instance, checkout)
      const connected = await controlRequest(instance.socket, 'project/identity').catch(() => null)
      console.log(
        (connected?.root === checkout ? 'Running' : 'Stopped') +
          ' · ' +
          (config.origin || '127.0.0.1:' + config.port) +
          ' · ' +
          checkout,
      )
      found++
    }
    if (!found) console.log('No deployments for this account.')
    return
  }
  const old = serverConfig(paths, root)
  if (['pair', 'approve', 'cancel-pair'].includes(action)) {
    if (!old) throw Error('Install the server with npx tinydept deploy --pair first.')
    const code = words[1]?.toUpperCase().replace('-', '')
    if (action === 'approve' ? words.length !== 2 || !/^[A-F0-9]{10}$/.test(code) : words.length !== 1)
      throw Error('Use deploy pair, deploy approve CODE or deploy cancel-pair.')
    await controlRequest(paths.socket, 'owner/authorize', { action, code })
    if (action === 'approve')
      return console.log('Browser approved for 10 minutes. Enter the passphrase only in that browser.')
    if (action === 'cancel-pair') return console.log('Browser pairing cancelled.')
    console.log(
      'Browser pairing enabled for 10 minutes. The existing owner credential stays active until replaced.',
    )
    connectInfo(old)
    return pairingInfo(old)
  }
  if (action) {
    if (
      words.length !== 1 ||
      !['serve', 'start', 'stop', 'restart', 'logs', 'status', 'reset-owner'].includes(action)
    )
      throw Error('Unknown deployment action. Try npx tinydept --help.')
    if (!old) throw Error('No server configured in this project. Run npx tinydept deploy first.')
    if (action === 'serve') {
      configureServer(paths, old)
      if (!old.native && !available('docker', 'image', 'inspect', old.image, '--format', '{{.Id}}'))
        throw Error(
          'The service cannot access its Docker worker. Check the service user’s Docker access or stop and redeploy to rebuild the image.',
        )
      return old.port
    }
    if (action === 'status') {
      const id = await controlRequest(paths.socket, 'project/identity').catch(() => null)
      console.log(
        'Tiny Dept. · ' +
          (id?.root === root ? 'Running v' + id.version : 'Stopped') +
          ' · ' +
          paths.unit,
      )
      connectInfo(old)
      if (privateFile(paths.accounts)) {
        const [owner] = JSON.parse(readFileSync(paths.accounts, 'utf8'))
        console.log(
          'Owner sign-in · ' +
            (owner.unclaimed
              ? 'Awaiting pairing'
              : owner.claimUntil
                ? 'Awaiting setup code'
                : owner.passphrase
                  ? 'Passphrase'
                  : 'Access key'),
        )
      }
      return
    }
    if (action === 'reset-owner') {
      if (active(marker) || available('systemctl', '--user', 'is-active', paths.unit))
        throw Error('Stop the server before replacing the owner key. Run npx tinydept deploy stop.')
      resetOwner(paths)
      return
    }
    if (action === 'logs')
      return live('journalctl', '--user', '-u', paths.unit, '-n', '80', '--no-pager')
    if (!old.service)
      throw Error('This is a foreground deployment. Start with deploy --foreground or stop with Ctrl+C.')
    if (action === 'stop') return system('disable', '--now', paths.unit)
    if (action === 'start') system('enable', '--now', paths.unit)
    else system('restart', paths.unit)
    await ready(paths, old)
    connectInfo(old)
    return
  }
  if (old && opts.pair)
    throw Error(
      'A service already exists. Run npx tinydept deploy status first. Use deploy pair only to replace the owner credential.',
    )
  if (process.getuid() === 0) throw Error('Use a dedicated non-root login for the Tiny Dept. service.')
  if (opts.native && old && !old.native)
    throw Error('This service uses Docker. Use a fresh checkout for an owner-only native deployment.')
  opts.native = old ? old.native === true : !!opts.native
  if (opts.native && !old && existsSync(join(dirname(marker), 'foundry.sqlite')))
    throw Error(
      'Use a fresh checkout for a native service. Existing workspace permissions and jobs must stay isolated.',
    )
  if (opts.origin !== undefined && opts.ssh) throw Error('Choose --origin or --ssh.')
  const origin = checkOrigin(opts.ssh ? '' : (opts.origin ?? old?.origin ?? ''))
  const port = Number(opts.port || old?.port || 4173)
  const service = !opts.foreground
  if (!existsSync(join(root, '.git')) || !available('git', 'rev-parse', '--verify', 'HEAD'))
    throw Error('Run deploy inside a trusted Git checkout with a commit. Install Git first.')
  if (paths.dir.startsWith(root + '/') || join(homedir(), '.config/systemd/user').startsWith(root + '/'))
    throw Error('Choose a checkout separate from the account’s service and credential directories.')
  if (Buffer.byteLength(paths.socket) > 100)
    throw Error('Use a shorter home directory for the service account.')
  console.log('\nTiny Dept. v' + currentVersion + ' · Self-hosted setup\n' + root)
  if (!opts.check && active(marker)) {
    if (
      old &&
      (await controlRequest(paths.socket, 'project/identity').catch(() => null))?.root === root
    ) {
      console.log('Already running. Stop the service before changing its configuration or upgrading.')
      connectInfo(old)
      return
    }
    throw Error('Stop the existing dashboard before deploying this checkout.')
  }
  if (!opts.check) await choosePort(port)
  if (opts.native)
    console.log(
      'Native agents run as the service user. Use a dedicated account and trusted project. Team access is disabled.',
    )
  await prepareHost(opts)
  if (service) await prepareService(opts)
  const image = opts.native ? undefined : prepareWorker(pkg, opts)
  if (service || opts.check || opts['install-deps']) {
    const { preparePreviews } = await import('./browser-setup.js')
    try {
      const ready = await preparePreviews({
        native: opts.native,
        check: opts.check,
        installDeps: opts['install-deps'],
        confirm,
        managed: service,
      })
      if (!ready && !opts.check)
        console.warn(
          'Preview tools incomplete. Run npx tinydept install-browser after checking the prerequisites.',
        )
    } catch (e) {
      console.warn(
        'Preview setup incomplete. ' +
          e.message.split('\n')[0] +
          ' Run npx tinydept install-browser --install-deps to retry.',
      )
    }
  }
  if (opts.check) return console.log('Preflight complete. No service was installed.')
  if (old?.service && available('systemctl', '--user', 'is-enabled', paths.unit))
    throw Error('Stop the managed service first with npx tinydept deploy stop.')
  if (old) configureServer(paths, old)
  if (!privateFile(paths.dir, true)) mkdirSync(paths.dir, { recursive: true, mode: 0o700 })
  if (realpathSync(paths.dir) !== paths.dir)
    throw Error('Use a private service directory without symlinks.')
  initFolder(root)
  const config = { root, origin, port, image, native: opts.native, service, version: currentVersion }
  let unit
  if (service) {
    const folder = join(homedir(), '.config/systemd/user')
    mkdirSync(folder, { recursive: true, mode: 0o700 })
    unit = join(folder, paths.unit)
    if (privateFile(unit) && !old) throw Error('A service already exists at ' + unit)
    console.log('Installing a persistent copy of Tiny Dept.…')
    const installed = installRuntime(pkg, paths)
    const temp = unit + '.' + randomBytes(8).toString('hex')
    writeFileSync(temp, serviceUnit(root, installed), { mode: 0o600, flag: 'wx' })
    renameSync(temp, unit)
  }
  if (!old) {
    const key = join(paths.dir, 'credentials.key')
    if (!privateFile(key)) writeFileSync(key, randomBytes(32), { mode: 0o600, flag: 'wx' })
    if (opts.pair) savePrivate(paths.accounts, [{ name: 'Owner', role: 'admin', unclaimed: true }])
    else resetOwner(paths)
  }
  savePrivate(paths.config, config)
  if (service) {
    system('daemon-reload')
    system('enable', '--now', paths.unit)
    await ready(paths, config)
    console.log('✓ Server ready · starts automatically after reboot')
  }
  connectInfo(config)
  if (opts.pair) pairingInfo(config)
  if (!service) {
    configureServer(paths, config)
    return port
  }
}
