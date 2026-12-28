import { lstatSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

function regular(path) {
  return lstatSync(path, { throwIfNoEntry: false })?.isFile()
}
function manifest(path) {
  if (!regular(path)) return {}
  if (lstatSync(path).size > 1024 * 1024) throw Error('Project manifest exceeds 1 MB.')
  try {
    return JSON.parse(readFileSync(path, 'utf8')) || {}
  } catch {
    throw Error('Cannot parse the project manifest.')
  }
}

// All launchers are selected from constants. Project scripts run only inside
// the offline sandbox. Explicitly configured commands always take precedence.
export function nativePlan(folder, command) {
  const has = (name) => regular(join(folder, name))
  const pkg = manifest(join(folder, 'package.json'))
  const deps = { ...pkg.dependencies, ...pkg.devDependencies }
  const scripts = pkg.scripts || {}
  const requested = /^(npm|yarn|pnpm|bun)@/.exec(pkg.packageManager)?.[1]
  const locks = [
    ['pnpm', 'pnpm-lock.yaml'],
    ['yarn', 'yarn.lock'],
    ['bun', 'bun.lock'],
    ['bun', 'bun.lockb'],
    ['npm', 'package-lock.json'],
    ['npm', 'npm-shrinkwrap.json'],
  ].filter(([, file]) => has(file))
  if (!requested && new Set(locks.map(([tool]) => tool)).size > 1)
    throw Error('Multiple package managers detected. Set packageManager in package.json.')
  const tool = requested || locks[0]?.[0] || 'npm'
  const locked = locks.some(([name]) => name === tool)
  const frozen = locked ? ['--frozen-lockfile'] : []
  const modernYarn = /^yarn@(?:[2-9]|\d\d)/.test(pkg.packageManager) || has('.yarnrc.yml')
  const install = {
    npm: ['npm', locked ? 'ci' : 'install', '--ignore-scripts', '--no-audit', '--no-fund'],
    pnpm: ['pnpm', 'install', '--ignore-scripts', ...frozen],
    yarn: modernYarn
      ? ['yarn', 'install', '--mode=skip-build', ...(locked ? ['--immutable'] : [])]
      : ['yarn', 'install', '--ignore-scripts', '--non-interactive', ...frozen],
    bun: ['bun', 'install', '--ignore-scripts', ...frozen],
  }
  const installs = []
  if (has('composer.json'))
    installs.push([
      'composer',
      'install',
      '--no-interaction',
      '--no-plugins',
      '--no-scripts',
      '--prefer-dist',
    ])
  if (
    has('package.json') &&
    (locked || Object.keys(deps).length || pkg.workspaces || pkg.optionalDependencies)
  )
    installs.push(install[tool])
  const scriptsRun = tool + ' run '
  let framework = 'Node.js'
  let start
  if (has('artisan') && has('composer.json')) {
    framework = 'Laravel'
    start = 'php artisan serve --host=127.0.0.1 --port="$PORT" --no-reload'
  } else if (deps.next) {
    framework = 'Next.js'
    start = 'node_modules/.bin/next dev --hostname 127.0.0.1 --port "$PORT"'
  } else if (deps.vite) {
    framework = 'Vite'
    start = 'node_modules/.bin/vite --host 127.0.0.1 --port "$PORT" --strictPort'
  } else if (deps.nuxt || deps.astro) {
    framework = deps.nuxt ? 'Nuxt' : 'Astro'
    start = 'node_modules/.bin/' + framework.toLowerCase() + ' dev --host 127.0.0.1 --port "$PORT"'
  } else if (scripts.start || (has('server.js') && has('package.json'))) start = tool + ' start'
  else if (scripts.dev) start = scriptsRun + 'dev'
  else if (has('server.js')) start = 'node server.js'
  else if (has('index.js')) start = 'node index.js'
  else if (has('index.html')) {
    framework = 'Static HTML'
    start = 'python3 -m http.server "$PORT" --bind 127.0.0.1'
  }
  return { command: command || start, framework, tool, installs }
}
