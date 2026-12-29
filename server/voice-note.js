import express from 'express'
import { execFile } from 'node:child_process'
import { statSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir, homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
const exec = promisify(execFile)
const model = join(homedir(), '.cache', 'whisper', 'base.pt')
// Probe on demand only. A command on PATH can refer to a removed interpreter.
const env = { PATH: process.env.PATH, HOME: homedir(), LANG: process.env.LANG }
async function probe() {
  try {
    if (!statSync(model, { throwIfNoEntry: false })?.isFile()) return false
    const opts = { env, cwd: tmpdir(), timeout: 20000 }
    await Promise.all([exec('ffmpeg', ['-version'], opts), exec('whisper', ['--help'], opts)])
    return true
  } catch {
    return false
  }
}
let available
const voiceAvailable = () => (available ??= probe())
const rate = 16000
const limit = rate * 2 * 180
export function wave(pcm) {
  if (!Buffer.isBuffer(pcm) || pcm.length < rate || pcm.length % 2 || pcm.length > limit)
    throw Error('Use a voice note between half a second and three minutes.')
  const h = Buffer.alloc(44)
  h.write('RIFF')
  h.writeUInt32LE(36 + pcm.length, 4)
  h.write('WAVEfmt ', 8)
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20)
  h.writeUInt16LE(1, 22)
  h.writeUInt32LE(rate, 24)
  h.writeUInt32LE(rate * 2, 28)
  h.writeUInt16LE(2, 32)
  h.writeUInt16LE(16, 34)
  h.write('data', 36)
  h.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([h, pcm])
}
export function voiceNotes(app) {
  let busy = false
  app.get('/api/blueprint/voice', async (req, res) => {
    if (!req.actor.owner || req.actor.control) return res.sendStatus(403)
    res.json({ ready: await voiceAvailable() })
  })
  app.post(
    '/api/blueprint/voice',
    async (req, res, next) => {
      if (!req.actor.owner || req.actor.control || !(await voiceAvailable())) return res.sendStatus(403)
      next()
    },
    express.raw({ type: 'application/octet-stream', limit, inflate: false }),
    async (req, res) => {
      if (busy) throw Error('Another note is being transcribed. Try again shortly.')
      const bytes = wave(req.body)
      busy = true
      let dir
      try {
        dir = await mkdtemp(join(tmpdir(), 'tinydept-voice-'))
        await writeFile(join(dir, 'note.wav'), bytes, { mode: 0o600 })
        await exec(
          'whisper',
          [
            'note.wav',
            '--model',
            model,
            '--output_format',
            'txt',
            '--fp16',
            'False',
            '--verbose',
            'False',
            '--threads',
            '2',
          ],
          {
            timeout: 180000,
            maxBuffer: 131072,
            cwd: dir,
            env,
          },
        )
        const transcript = (await readFile(join(dir, 'note.txt'), 'utf8')).trim()
        if (!transcript) throw Error()
        res.set('Cache-Control', 'no-store').json({ transcript })
      } catch {
        throw Error('Could not transcribe this note. Check local Whisper or paste the transcript.')
      } finally {
        busy = false
        if (dir) await rm(dir, { recursive: true, force: true })
      }
    },
  )
}
