import test from 'node:test'
import assert from 'node:assert/strict'
import { startWorker, volume } from '../server/isolation.js'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const exec = promisify(execFile)
const docker = async (...args) => (await exec('docker', args, { timeout: 10000 })).stdout.trim()
test('isolated workers cannot see another workspace, host storage or the default network', async () => {
  const ids = [crypto.randomUUID(), crypto.randomUUID()]
  const repo = await mkdtemp(join(tmpdir(), 'foundry-volumes-'))
  const workers = []
  try {
    await exec('git', ['init', repo])
    for (const id of ids) {
      await writeFile(join(repo, 'marker'), id)
      const w = await startWorker(id, 'claude', repo, new AbortController().signal)
      workers.push(w)
      const [details] = JSON.parse(await docker('inspect', w.name))
      assert.equal(details.HostConfig.NetworkMode, 'none')
      assert.equal(details.HostConfig.ReadonlyRootfs, true)
      assert.deepEqual(details.HostConfig.CapDrop, ['ALL'])
      assert.equal(details.Config.User, '1000:1000')
      assert.equal(details.Mounts.filter((m) => m.Type === 'bind').length, 0)
      assert.deepEqual(
        details.Mounts.filter((m) => m.Type === 'volume').map((m) => m.Name),
        [volume(id, 'claude')],
      )
      assert.equal(await docker('exec', w.name, 'cat', 'marker'), id)
      await assert.rejects(docker('exec', w.name, 'touch', 'new-file'))
      await assert.rejects(docker('exec', w.name, 'chmod', '777', '/work/marker'))
      await docker(
        'exec',
        w.name,
        'sh',
        '-ec',
        'test ! -e /home/node/marker && cp marker /home/node/marker',
      )
      await docker(
        'exec',
        w.name,
        'node',
        '-e',
        `const socket=require('net').connect(8760,'127.0.0.1',()=>socket.write('CONNECT host.docker.internal:443 HTTP/1.1\\r\\n\\r\\n'));socket.on('data',()=>process.exit(2));socket.on('end',()=>process.exit(0))`,
      )
    }
    assert.equal(await docker('exec', workers[0].name, 'cat', '/home/node/marker'), ids[0])
    assert.equal(await docker('exec', workers[1].name, 'cat', '/home/node/marker'), ids[1])
  } finally {
    await Promise.all(workers.map((w) => w.close()))
    await Promise.all(ids.map((id) => docker('volume', 'rm', '-f', volume(id, 'claude'))))
    await rm(repo, { recursive: true, force: true })
  }
})
