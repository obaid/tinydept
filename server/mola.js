import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { setTimeout as sleep } from 'node:timers/promises'
import { stripVTControlCharacters } from 'node:util'
import { createGzip } from 'node:zlib'
import { Writable, compose } from 'node:stream'
import { z } from 'zod'
import { exportSnapshot } from './snapshot.js'
import { visualCheck } from './schema.js'
import { environmentFor, verificationEnvironments } from '../src/groups.js'

const cloudURL = 'https://cloud.mola.sh/api/v1'
const playwright = createRequire(import.meta.url)('playwright/package.json').version
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
const credential = async (path) => (await readFile(path, 'utf8').catch(() => '')).trim()
const queues = new Map()

export function verificationTarget(r, agent) {
  const id = environmentFor(r.config, agent)
  if (id === 'runner') return
  if (!r.verificationAccess?.includes(id))
    throw Error(
      'Confirm ' + verificationEnvironments[id] + ' as the owner in Settings and start a new run.',
    )
  return id
}

async function connection(provider) {
  const cloud = provider === 'mola-cloud'
  const label = verificationEnvironments[provider]
  if (!cloud && provider !== 'mola-core') throw Error('Unknown verification environment.')
  const port = cloud
    ? undefined
    : z.coerce
        .number()
        .int()
        .min(1)
        .max(65535)
        .parse(process.env.TINYDEPT_MOLA_CORE_PORT || 4141)
  const url = cloud ? cloudURL + '/computers' : 'http://127.0.0.1:' + port + '/v1/machines'
  const setup = cloud
    ? 'Run npx mola-cloud login on the runner or set MOLA_TOKEN with computer read and write access.'
    : 'Start npx mola-core start on the runner and check MOLA_HOME and the Core port.'
  let token
  if (cloud) {
    const file = join(
      process.env.XDG_CONFIG_HOME || join(homedir(), '.config'),
      'mola-cloud',
      'credentials.json',
    )
    token = process.env.MOLA_TOKEN
    if (!token) {
      try {
        token = JSON.parse(await credential(file))[cloudURL]?.access_token
      } catch {}
    }
  } else token = await credential(join(process.env.MOLA_HOME || join(homedir(), '.mola'), 'token'))
  if (!token) throw Error(label + ' is not connected. ' + setup)
  return async (
    path = '',
    { body, method = body ? 'POST' : 'GET', signal, key, timeout = 15000, allowMissing = false } = {},
  ) => {
    const deadline = AbortSignal.timeout(timeout)
    try {
      const response = await fetch(url + path, {
        method,
        redirect: 'error',
        signal: signal ? AbortSignal.any([deadline, signal]) : deadline,
        headers: {
          Authorization: 'Bearer ' + token,
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(key && cloud ? { 'Idempotency-Key': key } : {}),
        },
        body: body && JSON.stringify(body),
      })
      if (response.status === 404 && (method === 'DELETE' || allowMissing)) {
        await response.body?.cancel()
        return null
      }
      if (!response.ok) {
        await response.body?.cancel()
        const hint = [401, 403].includes(response.status)
          ? setup
          : [402, 409, 422, 429, 503].includes(response.status)
            ? 'Check computer limits, capacity and account permissions.'
            : 'Check the Mola service and retry.'
        const error = Error(label + ' returned HTTP ' + response.status + '. ' + hint)
        error.molaStatus = response.status
        throw error
      }
      if (method === 'DELETE') {
        await response.body?.cancel()
        return response.status
      }
      const chunks = []
      let size = 0
      for await (const part of response.body) {
        if ((size += part.length) > 3000000) throw Error(label + ' response too large.')
        chunks.push(part)
      }
      return JSON.parse(Buffer.concat(chunks).toString()).data
    } catch (e) {
      signal?.throwIfAborted()
      if (e.message.startsWith(label + ' ')) throw e
      throw Error(label + (deadline.aborted ? ' request timed out. ' : ' unavailable. ') + setup)
    }
  }
}

export async function probeMachine(provider) {
  const api = await connection(provider)
  await api()
  return { connected: true }
}

// A new allocation can race capacity release even after the old VM disappears.
// Only retry an explicit Cloud 503, using the same idempotency key throughout.
// Never replay guest commands or switch providers to work around capacity.
async function allocate(api, body, key, cloud, signal) {
  const delays = [2000, 5000, 10000, 20000]
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted()
    try {
      return await api('', { body, key, timeout: 60000 })
    } catch (error) {
      if (!cloud || error.molaStatus !== 503 || attempt >= delays.length) throw error
      await sleep(delays[attempt], undefined, { signal })
    }
  }
}

async function removeMachine(api, path, provider, name) {
  let pending = false
  let failures = 0
  const deadline = Date.now() + 60000
  while (Date.now() < deadline) {
    try {
      if (!pending) {
        const status = await api(path, { method: 'DELETE', timeout: 30000 })
        if (status !== 202) return
        pending = true
      }
      // Cloud acknowledges DELETE before releasing the disk and compute slot.
      // Keep the provider queue locked until the original computer is gone.
      const vm = await api(path, { allowMissing: true })
      if (vm === null || vm?.status === 'deleted') return
    } catch {
      if (++failures >= 3) break
    }
    await sleep(1500)
  }
  throw Error(
    'Could not confirm deletion of ' +
      verificationEnvironments[provider] +
      ' computer ' +
      name +
      '. Check the provider and remove it if it still exists.',
  )
}

// One fresh VM per check. Queue independently for Core and Cloud, including teardown.
// Creation is bounded but never cancelled mid-request so a cancelled run still gets the ID.
export async function withMachine(provider, signal, work, prepare) {
  const previous = queues.get(provider) || Promise.resolve()
  let release
  const lock = new Promise((resolve) => {
    release = resolve
  })
  const next = previous.then(() => lock)
  queues.set(provider, next)
  next.then(() => {
    if (queues.get(provider) === next) queues.delete(provider)
  })
  try {
    signal?.throwIfAborted()
    if (signal) {
      let cancel
      const cancelled = new Promise((_, reject) => {
        cancel = () => reject(signal.reason)
        signal.addEventListener('abort', cancel, { once: true })
      })
      try {
        await Promise.race([previous, cancelled])
      } finally {
        signal.removeEventListener('abort', cancel)
      }
    } else await previous
    signal?.throwIfAborted()
    const cloud = provider === 'mola-cloud'
    const api = await connection(provider)
    const input = await prepare?.()
    const key = randomUUID()
    const name = 'td-' + key.slice(0, 18)
    const body = cloud
      ? { name, auto_stop_minutes: 30, ttl_minutes: 15, on_expire: 'delete', external_id: key }
      : { name }
    const created = await allocate(api, body, key, cloud, signal)
    const id = z
      .string()
      .regex(/^[a-zA-Z0-9_-]{1,128}$/)
      .parse(created?.id)
    const path = '/' + id
    try {
      const stop = AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(360000)])
      for (let i = 0; ; i++) {
        stop.throwIfAborted()
        const vm = await api(path, { signal: stop })
        if (vm.status === 'ready') break
        if (i >= 80 || ['error', 'failed', 'stopped', 'deleted'].includes(vm.status))
          throw Error(verificationEnvironments[provider] + ' computer did not become ready.')
        await sleep(1500, undefined, { signal: stop })
      }
      const action = (body) =>
        api(path + '/actions', { body, signal: stop, timeout: body.action === 'exec' ? 130000 : 30000 })
      return await work(action, stop, input)
    } finally {
      await removeMachine(api, path, provider, name)
    }
  } finally {
    release()
  }
}

async function archive(repo, tree, signal) {
  const buffers = []
  let size = 0
  const dest = new Writable({
    write(chunk, _, done) {
      if ((size += chunk.length) > 32 * 1024 * 1024)
        return done(Error('Mola snapshot exceeds 32 MiB compressed.'))
      buffers.push(chunk)
      done()
    },
  })
  await exportSnapshot(repo, tree, compose(createGzip(), dest), signal)
  return Buffer.concat(buffers)
}

// Stock Omarchy computers need not ship with Node. Pin one runtime on both
// architectures, verifying the vendor archive before execution inside the VM.
const nodeSetup = `set -eu
case "$(uname -m)" in
  aarch64|arm64) arch=arm64; sum=1d72b6c0f94bed300f455af7a57c373b1b899cf6768c51176b336a200db5de31 ;;
  x86_64) arch=x64; sum=e18f625c59096773a08eabc889e41a9b44a265478ca3ad36441b66f8216dde17 ;;
  *) exit 1 ;;
esac
curl --retry 2 --max-time 30 -fsS "https://nodejs.org/dist/v24.24.0/node-v24.24.0-linux-$arch.tar.xz" -o node.tar.xz
echo "$sum  node.tar.xz" | sha256sum -c -
mkdir runtime
tar -xJf node.tar.xz -C runtime --strip-components=1
rm node.tar.xz
runtime/bin/node --version`
async function execute(action, command, phase) {
  const r = await action({ action: 'exec', command, timeout: 115 })
  if (r.timed_out || r.truncated || r.exit_code !== 0)
    throw Error(
      phase +
        (r.timed_out
          ? ' timed out after 115 seconds.'
          : ' failed. Check the default Mola image, Node, npm and network access.'),
    )
}

async function upload(action, dir, file, bytes) {
  const parts = []
  for (let start = 0; start < bytes.length; start += 600000) {
    const path = dir + '/' + file + '.part' + parts.length
    await action({
      action: 'write_file',
      path,
      content: bytes.subarray(start, start + 600000).toString('base64'),
    })
    parts.push(path)
  }
  await execute(
    action,
    'cd ' +
      dir +
      ' && cat ' +
      parts.join(' ') +
      ' | base64 -d > ' +
      file +
      " && echo '" +
      digest(bytes) +
      '  ' +
      file +
      "' | sha256sum -c - && rm " +
      parts.join(' '),
    'Snapshot transfer',
  )
}

async function read(action, path) {
  const result = await action({ action: 'read_file', path })
  if (result.truncated) throw Error('Incomplete Mola result.')
  return typeof result.content_base64 === 'string'
    ? Buffer.from(result.content_base64, 'base64').toString()
    : result.content
}

const fileInfo = z.object({
  size: z.number().int().positive().max(24000000),
  digest: z.string().regex(/^[0-9a-f]{64}$/),
})
async function download(action, dir, kind, info) {
  const { size, digest: expected } = fileInfo.parse(info)
  const parts = []
  for (let i = 0; i < Math.ceil(size / 450000); i++) {
    const text = await read(action, dir + '/' + kind + '-' + i)
    if (!text || text.length > 600000) throw Error('Invalid Mola evidence block.')
    parts.push(Buffer.from(text, 'base64'))
  }
  const file = Buffer.concat(parts)
  if (
    file.length !== size ||
    digest(file) !== expected ||
    !file.subarray(0, 4).equals(Buffer.from(kind.startsWith('png') ? '89504e47' : '1a45dfa3', 'hex'))
  )
    throw Error('Mola returned invalid ' + kind + ' evidence.')
  return file
}

async function run({ environment, repo, tree, signal }, request) {
  const started = Date.now()
  const browser = !!request.plan
  return withMachine(
    environment,
    signal,
    async (action, _stop, snapshot) => {
      const dir = '/tmp/td-' + randomUUID()
      await execute(
        action,
        'umask 077 && mkdir -p ' + dir + '/app && cd ' + dir + ' && ' + nodeSetup,
        'Guest setup',
      )
      await upload(action, dir, 'source.tgz', snapshot)
      for (const name of ['mola-guest.mjs', 'browser-exercise.js'])
        await upload(action, dir, name, await readFile(new URL('./' + name, import.meta.url)))
      await upload(action, dir, 'request.json', Buffer.from(JSON.stringify(request)))
      const cd = 'cd ' + dir + ' && export PATH="$PWD/runtime/bin:$PATH" && '
      await execute(
        action,
        cd +
          'echo \'{"private":true,"type":"module"}\' > package.json && tar --no-same-owner -xzf source.tgz -C app && rm source.tgz' +
          (browser
            ? ' && npm install --ignore-scripts --no-fund --no-audit --fetch-retries=1 --fetch-timeout=25000 playwright-core@' +
              playwright
            : ''),
        'Checking dependencies',
      )
      const setup = Date.now() - started
      await execute(action, cd + 'node mola-guest.mjs', browser ? 'Browser check' : 'Required test')
      const data = JSON.parse(await read(action, dir + '/result.json'))
      if (typeof data.problem === 'string') throw Error('Mola guest · ' + data.problem.slice(0, 220))
      if (!browser)
        return z
          .object({ exit: z.number().int().min(0).max(255), output: z.string().max(10000) })
          .parse(data)
      const meta = z
        .object({
          error: z.string().max(220).optional(),
          failure: z.enum(['check', 'preview', 'timeout']).optional(),
          frames: z
            .array(fileInfo.extend({ width: z.number().int().min(320).max(1920) }))
            .max(32)
            .default([]),
          sizes: z.array(z.number().int().min(320).max(1920)).max(32).optional(),
          omitted: z.number().int().nonnegative().optional(),
          faults: z
            .array(
              z.object({
                step: z.number().int().min(1).max(24),
                method: z.enum(['PATCH', 'POST', 'PUT', 'DELETE']),
                status: z.literal(503),
              }),
            )
            .max(12)
            .optional(),
          widths: z
            .array(
              z.object({
                width: z.number().int().min(320).max(1920),
                problem: z.string().max(120).optional(),
              }),
            )
            .max(32)
            .optional(),
          start: z.number().nonnegative(),
          browser: z.number().nonnegative(),
        })
        .parse(data)
      if (meta.frames.reduce((n, f) => n + f.size, 0) > 24000000)
        throw Error('Layout frames exceed the transfer limit.')
      const frames = []
      for (const frame of meta.frames) {
        const row = meta.widths?.find((w) => w.width === frame.width)
        if (!row || row.frame) throw Error('Unexpected Mola layout screenshot.')
        row.frame = true
        frames.push({
          width: frame.width,
          image: await download(action, dir, 'png-' + frame.width, frame),
        })
      }
      return {
        frames,
        sizes: meta.sizes,
        omitted: meta.omitted,
        faults: meta.faults,
        error: meta.error,
        failure: meta.failure,
        widths: meta.widths,
        timings: { startup: setup, app: meta.start, browser: meta.browser },
        image: await download(action, dir, 'png', data.png),
        video: request.plan.video ? await download(action, dir, 'webm', data.webm) : undefined,
      }
    },
    () => archive(repo, tree, signal || new AbortController().signal),
  )
}

export async function molaTests(options) {
  const { tree, command, environment } = options
  const start = Date.now()
  const { exit, output } = await run(options, { command })
  return {
    tree,
    command,
    environment,
    image: verificationEnvironments[environment],
    exit,
    output: stripVTControlCharacters(output),
    at: Date.now(),
    duration: Date.now() - start,
  }
}

export async function molaCapture(options) {
  const { folder, tree, by, stage, environment, config = {} } = options
  const plan = visualCheck.parse(options.check)
  const { image, video, frames, ...result } = await run(options, {
    command: config.command || 'npm start',
    port: config.port || 3000,
    plan,
  })
  options.signal?.throwIfAborted()
  const id = randomUUID()
  await mkdir(folder, { recursive: true })
  for (const frame of frames) await writeFile(join(folder, id + '-' + frame.width + '.png'), frame.image)
  if (video) await writeFile(join(folder, id + '.webm'), video)
  await writeFile(join(folder, id + '.png'), image)
  return { image, item: { id, by, stage, environment, at: Date.now(), tree, plan, ...result } }
}
