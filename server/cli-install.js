import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { createWriteStream, existsSync } from 'node:fs'
import { chmod, mkdir, mkdtemp, rename, rm, symlink, unlink } from 'node:fs/promises'
import { homedir } from 'node:os'
import { delimiter, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { promisify } from 'node:util'
import { binary, environment, runnerStatus, workerProfile } from './cli.js'
import { dockerProbeArgs } from './isolation.js'
import { privateFile } from './deployment.js'
import checksums from './cli-checksums.json' with { type: 'json' }

const exec = promisify(execFile)
const worker = new URL('../worker/', import.meta.url)
const versions = { codex: '0.172.0', claude: '2.1.348', github: '2.108.0' }
const commands = { codex: 'codex', claude: 'claude', github: 'gh' }
const tools = () =>
  join(process.env.TINYDEPT_SERVER_DIR || join(homedir(), '.local/share/tinydept'), 'tools')
const privateGh = () =>
  process.env.TINYDEPT_SERVER_DIR && join(process.env.TINYDEPT_SERVER_DIR, 'github')

// The system CLI takes precedence. No shell profile changes, npm scripts or sudo.
export function enableTools() {
  const dir = tools()
  if (privateFile(dir, true) && privateFile(join(dir, 'bin'), true)) {
    const bin = join(dir, 'bin')
    if (!process.env.PATH.split(delimiter).includes(bin)) process.env.PATH += delimiter + bin
  }
  const gh = privateGh()
  if (gh && privateFile(gh, true) && existsSync(join(gh, 'hosts.yml'))) process.env.GH_CONFIG_DIR = gh
}

export async function githubLoginEnv() {
  const env = {
    ...environment('github'),
    GH_PROMPT_DISABLED: '1',
    GH_NO_UPDATE_NOTIFIER: '1',
    NO_COLOR: '1',
  }
  const folder = privateGh()
  if (folder) {
    await mkdir(folder, { mode: 0o700, recursive: true })
    privateFile(folder, true)
    env.GH_CONFIG_DIR = folder
  } else {
    for (const key of ['GH_CONFIG_DIR', 'XDG_CONFIG_HOME', 'DBUS_SESSION_BUS_ADDRESS'])
      if (process.env[key]) env[key] = process.env[key]
  }
  return env
}

// Newer gh versions may copy the device code onto the host's clipboard.
// Only the owner in the sign-in dialog should decide whether to copy it.
export async function githubLoginArgs(env) {
  const help = await exec('gh', ['auth', 'login', '--help'], { env, cwd: homedir(), timeout: 4000 })
    .then(({ stdout }) => stdout)
    .catch(() => '')
  return [
    'auth',
    'login',
    '--web',
    ...(help.includes('--clipboard') ? ['--clipboard=false'] : []),
    '--hostname',
    'github.com',
    '--git-protocol',
    'https',
    '--skip-ssh-key',
  ]
}

// Only reviewed, versioned native archives. Digests from npm dist.integrity and
// github.com/cli/cli release assets. Keep the coding CLIs aligned with the worker.
export function archive(provider, os = process.platform, arch = process.arch) {
  const target = os + '-' + arch
  const digest = checksums[target]?.[provider]
  if (!digest || !Object.hasOwn(versions, provider)) return
  const version = versions[provider]
  const url = 'https://registry.npmjs.org/'
  if (provider === 'github') {
    const file =
      'gh_' +
      version +
      '_' +
      (os === 'linux' ? 'linux' : 'macOS') +
      '_' +
      (arch === 'x64' ? 'amd64' : 'arm64')
    return {
      digest,
      version,
      exe: file + '/bin/gh',
      url:
        'https://github.com/cli/cli/releases/download/v' +
        version +
        '/' +
        file +
        (os === 'linux' ? '.tar.gz' : '.zip'),
    }
  }
  if (provider === 'claude') {
    const name = 'claude-code-' + target
    return {
      digest,
      version,
      exe: 'package/claude',
      url: url + '@anthropic-ai/' + name + '/-/' + name + '-' + version + '.tgz',
    }
  }
  const triple =
    (arch === 'x64' ? 'x86_64' : 'aarch64') + (os === 'linux' ? '-unknown-linux-musl' : '-apple-darwin')
  return {
    digest,
    version,
    exe: 'package/vendor/' + triple + '/bin/codex',
    url: url + '@openai/codex/-/codex-' + version + '-' + target + '.tgz',
  }
}

export async function download(spec, file, report) {
  const response = await fetch(spec.url, { signal: AbortSignal.timeout(600000) })
  if (!response.ok || !response.body || !response.url.startsWith('https://'))
    throw Error('Download failed')
  const sha512 = spec.digest.startsWith('sha512-')
  const hash = createHash(sha512 ? 'sha512' : 'sha256')
  let size = 0
  await pipeline(
    response.body,
    async function* (stream) {
      for await (const bytes of stream) {
        size += bytes.length
        if (size > 300 * 1024 * 1024) throw Error('Download too large')
        hash.update(bytes)
        report('Downloading · ' + Math.floor(size / 1048576) + ' MB')
        yield bytes
      }
    },
    createWriteStream(file, { flags: 'wx', mode: 0o600 }),
  )
  const actual = sha512 ? 'sha512-' + hash.digest('base64') : 'sha256:' + hash.digest('hex')
  if (actual !== spec.digest) throw Error('Checksum mismatch')
}

async function cliVersion(provider, profile, file) {
  const docker = profile && provider !== 'github'
  const { stdout } = await exec(
    docker ? 'docker' : file || (provider === 'github' ? 'gh' : binary(provider)),
    docker ? dockerProbeArgs(profile, provider, ['--version']) : ['--version'],
    { cwd: homedir(), timeout: 15000, maxBuffer: 32768, ...(!docker && { env: environment(provider) }) },
  )
  return stdout.match(/\b\d+\.\d+\.\d+\b/)?.[0] || ''
}

async function installNative(provider, report) {
  const spec = archive(provider)
  if (!spec) throw Error('Unsupported platform')
  const dir = tools()
  await mkdir(dir, { mode: 0o700, recursive: true })
  privateFile(dir, true)
  const bin = join(dir, 'bin')
  await mkdir(bin, { mode: 0o700, recursive: true })
  privateFile(bin, true)
  const staging = await mkdtemp(join(dir, provider + '-'))
  try {
    const file = join(staging, 'archive')
    await download(spec, file, report)
    report('Verified download · unpacking…')
    // macOS ships bsdtar, which also handles GitHub's zip format.
    await exec('/usr/bin/tar', ['-xf', file, '-C', staging], {
      env: { PATH: '/usr/bin:/bin' },
      timeout: 120000,
    })
    await unlink(file)
    const exe = join(staging, spec.exe)
    await chmod(exe, 0o700)
    if ((await cliVersion(provider, null, exe)) !== spec.version) throw Error('Wrong CLI version')
    const link = join(staging, 'activate')
    await symlink(exe, link)
    await rename(link, join(bin, commands[provider]))
  } catch (e) {
    await rm(staging, { recursive: true, force: true })
    throw e
  }
  enableTools()
}

async function installWorker(report) {
  report('Building Docker worker · Codex + Claude Code…')
  await exec('docker', ['build', '-t', 'foundry-worker:1', '.'], {
    cwd: worker,
    timeout: 900000,
    maxBuffer: 8 * 1024 * 1024,
  })
}

// One bounded install at a time. A closed tab can reconnect to a running job.
// Browser input never supplies a URL, package, destination, image or arguments.
export function installRoutes(app, project, signingIn) {
  const path = '/api/workspaces/:wid/cli-tools'
  let job
  app.use(path, (req, res, next) => {
    if (!req.actor.owner || req.workspace.id !== 'default' || !project)
      return res.status(403).json({ error: 'Only the project owner can manage tools.' })
    next()
  })
  async function inspect(profile) {
    const result = {}
    await Promise.all(
      Object.keys(versions).map(async (key) => {
        let missing = false
        const version = await cliVersion(key, profile).catch((e) => {
          missing = e.code === 'ENOENT'
          return ''
        })
        const host = !profile || key === 'github'
        const supported = archive(key) && (key === 'github' || binary(key) === key)
        result[key] = { version, install: host && missing && supported ? versions[key] : null }
      }),
    )
    if (
      profile &&
      !result.codex.version &&
      !result.claude.version &&
      !process.env.FOUNDRY_WORKER_IMAGE
    ) {
      const available = await exec('docker', ['version', '--format', '{{.Server.Version}}'], {
        timeout: 8000,
      }).catch(() => null)
      if (
        available &&
        !(await exec('docker', ['image', 'inspect', 'foundry-worker:1'], { timeout: 8000 }).catch(
          () => null,
        ))
      )
        result.worker = { install: true }
    }
    return result
  }
  app.get(path, async (req, res) => {
    if (req.query.progress === '1' || job?.running) return res.json({ job })
    const tools = await inspect(workerProfile(req.workspace))
    res.json({ tools, job })
  })
  app.post(path, (req, res) => {
    const key = req.body?.provider
    const profile = workerProfile(req.workspace)
    if (
      typeof key !== 'string' ||
      (!Object.hasOwn(versions, key) && key !== 'worker') ||
      Object.keys(req.body).length !== 1 ||
      (profile ? ['codex', 'claude'].includes(key) : key === 'worker')
    )
      return res.status(400).json({ error: 'Choose an available tool.' })
    if (job?.running || signingIn())
      return res.status(409).json({ error: 'Finish the current installation or sign-in first.' })
    job = { provider: key, running: true, message: 'Checking installation…' }
    const report = (message) => {
      job.message = message
    }
    async function run() {
      const status = await inspect(profile)
      if (!status[key]?.install) throw Error('Unavailable')
      if (key === 'worker') await installWorker(report)
      else await installNative(key, report)
      report('Checking installed version…')
      const keys = key === 'worker' ? ['codex', 'claude'] : [key]
      for (const target of keys)
        if (!(await cliVersion(target, profile))) throw Error('Verification failed')
      await Promise.all([runnerStatus(true, profile), project.refreshTools()])
      report('Installed and verified')
    }
    run()
      .catch((error) => {
        job.failed = true
        report(
          error.message === 'Checksum mismatch'
            ? 'Download failed its integrity check. Nothing was installed.'
            : key === 'worker'
              ? 'Worker setup failed. Check Docker access, disk space and network, then retry.'
              : 'Installation failed. Check disk space, network and permissions, then retry.',
        )
      })
      .finally(() => {
        job.running = false
      })
    res.status(202).json({ job })
  })
  return () => !!job?.running
}
