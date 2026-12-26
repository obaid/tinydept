import { execFile, fork } from 'node:child_process'
import { existsSync, realpathSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import semver from 'semver'

const exec = promisify(execFile)
const name = 'tinydept'
const endpoint = 'https://registry.npmjs.org/'

// Run npm outside the checkout, without project/user configuration, lifecycle
// scripts or inherited tokens. Never accept a package name, URL or flags from HTTP.
export async function installUpdate(version, current, directory, signal) {
  if (!/^\d+\.\d+\.\d+$/.test(version) || !semver.valid(version) || !semver.gt(version, current))
    throw Error('Invalid update version')
  const response = await fetch(endpoint + name + '/latest', {
    redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
  })
  if (!response.ok) throw Error('Registry unavailable')
  const data = await response.json()
  if (
    data.name !== name ||
    data.version !== version ||
    !/^sha512-[A-Za-z0-9+/]{86}==$/.test(data.dist?.integrity)
  )
    throw Error('Registry release changed or integrity missing')
  const env = { PATH: process.env.PATH, HOME: directory, TMPDIR: directory }
  writeFileSync(join(directory, 'package.json'), '{"private":true}')
  await exec(
    'npm',
    [
      'install',
      '--prefix',
      directory,
      '--registry=' + endpoint,
      '--ignore-scripts',
      '--engine-strict',
      '--no-fund',
      '--no-audit',
      '--fetch-retries=1',
      name + '@' + version,
    ],
    { cwd: directory, env, signal, timeout: 120000, killSignal: 'SIGKILL' },
  )
  const pkg = join(directory, 'node_modules', name)
  const lock = JSON.parse(readFileSync(join(directory, 'package-lock.json')))
  const installed = JSON.parse(readFileSync(join(pkg, 'package.json')))
  if (
    installed.name !== name ||
    installed.version !== version ||
    lock.packages['node_modules/' + name]?.integrity !== data.dist.integrity ||
    !existsSync(join(pkg, 'server/index.js')) ||
    !existsSync(join(pkg, 'dist/index.html'))
  )
    throw Error('Installed package did not match the release')
  const { stdout } = await exec(process.execPath, [join(pkg, 'bin/tinydept.js'), '--version'], {
    cwd: directory,
    env,
    signal,
    timeout: 10000,
  })
  if (stdout.trim() !== version) throw Error('Launcher check failed')
  return { pkg, version, directory }
}

// Keep the foreground CLI (and its instance marker) alive across restarts.
// Exactly one dashboard child owns the project database at a time.
export function supervise(initial, onReady) {
  let child,
    stopping = false,
    first = true
  const clean = (build) => {
    if (!build?.directory) return
    try {
      rmSync(build.directory, { recursive: true, force: true })
    } catch {
      console.warn('Could not remove temporary installation:', build.directory)
    }
  }
  function stop() {
    stopping = true
    child.kill('SIGTERM')
  }
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  function launch(build, fallback, restored = false) {
    const controller = new AbortController()
    const worker = fork(new URL('./dashboard.js', import.meta.url), [build.pkg], {
      stdio: 'inherit',
      env: { ...process.env, FOUNDRY_SUPERVISED: '1', FOUNDRY_RESTORED: restored ? '1' : '0' },
    })
    child = worker
    let ready = false,
      staged,
      installing = false
    const timeout = setTimeout(() => worker.kill('SIGKILL'), 45000)
    worker.on('message', async ({ type, version, project, port }) => {
      if (stopping || controller.signal.aborted) return
      if (type === 'ready' && !ready) {
        clearTimeout(timeout)
        ready = true
        clean(fallback)
        if (first) onReady(project, port)
        else console.log('Tiny Dept. v' + build.version + (restored ? ' restored.' : ' ready.'))
        first = false
      }
      if (type === 'discard') {
        clean(staged)
        staged = null
      }
      if (type !== 'install' || !ready || installing || staged) return
      installing = true
      let directory
      try {
        directory = mkdtempSync(join(realpathSync(tmpdir()), 'foundry-release-'))
        const next = await installUpdate(version, build.version, directory, controller.signal)
        if (controller.signal.aborted) return clean(next)
        staged = next
        worker.send({ type: 'prepared' })
      } catch (error) {
        clean({ directory })
        if (!controller.signal.aborted) {
          console.error('Tiny Dept. update failed:', error.message)
          if (worker.connected) worker.send({ type: 'failed' })
        }
      } finally {
        installing = false
      }
    })
    worker.once('error', (error) => console.error('Tiny Dept. dashboard:', error.message))
    worker.once('close', (code) => {
      clearTimeout(timeout)
      controller.abort()
      if (!stopping && code === 75 && staged) return launch(staged, build)
      clean(staged)
      clean(build)
      if (!stopping && !ready && fallback) {
        console.error('Update could not start. Restoring Tiny Dept. v' + fallback.version)
        return launch(fallback, null, true)
      }
      if (!ready) clean(fallback)
      process.exitCode = stopping ? 0 : (code ?? 1)
    })
  }
  launch(initial)
}
