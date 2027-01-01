import { molaTests } from './mola.js'
import { nativeTests } from './native-preview.js'
import { nativePolicy } from './preview-settings.js'
import { execFile, spawn } from 'node:child_process'
import { once } from 'node:events'
import { promisify } from 'node:util'
import { randomUUID } from 'node:crypto'
import { stripVTControlCharacters } from 'node:util'
import { loadSnapshot } from './preview.js'
const exec = promisify(execFile)

// The command is the team's saved policy. Never evaluate a model or ticket's command on the host.
export async function runTests(options) {
  if (options.environment && options.environment !== 'runner') return molaTests(options)
  const { repo, tree, command, signal } = options
  const name = 'foundry-test-' + randomUUID()
  const image =
    process.env.FOUNDRY_TEST_IMAGE || process.env.FOUNDRY_PREVIEW_IMAGE || 'node:24-bookworm-slim'
  const start = Date.now()
  const timeout = AbortSignal.timeout(180000)
  const stop = AbortSignal.any([signal, timeout])
  const policy = nativePolicy()
  let output = ''
  try {
    if (policy) return await nativeTests({ repo, tree, command, policy, signal: stop })
    await loadSnapshot({ repo, tree, name, signal: stop, image, lifetime: 210 })
    stop.throwIfAborted()
    const child = spawn('docker', ['exec', '-e', 'CI=true', name, 'sh', '-c', command], {
      stdio: ['ignore', 'pipe', 'pipe'],
      signal: stop,
    })
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding('utf8')
      stream.on('data', (chunk) => {
        output = (output + chunk).slice(-12000)
      })
    }
    const [exit] = await once(child, 'close')
    stop.throwIfAborted()
    if (exit == null || [125, 126, 127, 137].includes(exit))
      throw Error(
        'Test runner stopped. Check the Docker image, dependencies and test command. ' +
          output.slice(-400),
      )
    return {
      tree,
      command,
      image,
      exit,
      output: stripVTControlCharacters(output).slice(-10000),
      at: Date.now(),
      duration: Date.now() - start,
    }
  } catch (e) {
    signal.throwIfAborted()
    throw Error(
      timeout.aborted
        ? 'Tests timed out after 3 minutes. Check your command and retry.'
        : 'Test environment unavailable. ' + e.message,
    )
  } finally {
    if (!policy) await exec('docker', ['rm', '-f', name], { timeout: 10000 }).catch(() => {})
  }
}
