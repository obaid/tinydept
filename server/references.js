import { Worker } from 'node:worker_threads'
import { randomUUID } from 'node:crypto'
import express from 'express'
import { referenceIssue } from '../src/referenceRules.js'

let active = 0
export async function prepareReferences(files) {
  const issue = referenceIssue(files)
  if (issue) throw Error(issue)
  if (active >= 2) throw Error('Other files are processing. Try again in a moment.')
  active++
  try {
    const input = await Promise.all(
      files.map(async (f) => ({ name: f.name, data: await f.arrayBuffer() })),
    )
    const worker = new Worker(new URL('./reference-worker.js', import.meta.url), {
      workerData: input,
      resourceLimits: { maxOldGenerationSizeMb: 256 },
    })
    let timer
    try {
      const results = await new Promise((resolve, reject) => {
        timer = setTimeout(
          () => reject(Error('Reading the references took too long. Try smaller files.')),
          30000,
        )
        worker.once('message', ({ results, error }) => (error ? reject(Error(error)) : resolve(results)))
        worker.once('error', () => reject(Error('Unable to process these references.')))
        worker.once('exit', () => reject(Error('Reference reader stopped. Try smaller files.')))
      })
      return input.map(({ name, data }, i) => ({
        meta: { id: randomUUID(), name, size: data.byteLength, pages: results[i].length },
        data: Buffer.from(data),
        pages: results[i],
      }))
    } finally {
      clearTimeout(timer)
      await worker.terminate()
    }
  } finally {
    active--
  }
}

// Only run submissions accept multipart bodies. The ordinary JSON limit
// remains in force for all other endpoints, including hooks.
export function referenceRoutes(app, db) {
  app.post(
    '/api/:fid/runs',
    express.raw({ type: 'multipart/form-data', limit: '11mb', inflate: false }),
    async (req, res, next) => {
      if (!req.is('multipart/form-data')) return next()
      const form = await new Response(req.body, {
        headers: { 'Content-Type': req.get('Content-Type') },
      }).formData()
      const task = form.get('task')
      if (typeof task !== 'string' || Buffer.byteLength(task) > 512 * 1024) throw Error('Invalid task.')
      req.body = JSON.parse(task)
      const files = form.getAll('file')
      if (!files.length || files.some((f) => typeof f === 'string') || req.body?.benchmark)
        throw Error('Invalid run references.')
      req.uploads = await prepareReferences(files)
      next()
    },
  )
  app.get('/api/:fid/runs/:rid/references/:id', (req, res) => {
    const file = req.r.references?.find((f) => f.id === req.params.id)
    if (!file) return res.sendStatus(404)
    const { data } = db.reference(file.id, 0)
    res
      .attachment(file.name)
      .type('application/octet-stream')
      .set('X-Content-Type-Options', 'nosniff')
      .send(Buffer.from(data))
  })
}
