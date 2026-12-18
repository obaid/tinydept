// Decode outside the scheduler. A run keeps the original for download and
// bounded, inert pages for model tools. No document links are followed.
import { parentPort, workerData } from 'node:worker_threads'
import { fileType } from '../src/referenceRules.js'

async function word(data) {
  const { default: zip } = await import('yauzl')
  const { SaxesParser } = await import('saxes')
  const archive = await new Promise((resolve, reject) =>
    zip.fromBuffer(data, { lazyEntries: true }, (e, z) => (e ? reject(e) : resolve(z))),
  )
  try {
    if (archive.entryCount > 1000) throw Error()
    const stream = await new Promise((resolve, reject) => {
      archive.on('error', reject)
      archive.on('end', () => reject(Error()))
      archive.on('entry', (e) => {
        if (e.fileName !== 'word/document.xml') return archive.readEntry()
        if (e.uncompressedSize > 4000000) return reject(Error())
        archive.openReadStream(e, (err, s) => (err ? reject(err) : resolve(s)))
      })
      archive.readEntry()
    })
    const parser = new SaxesParser({ xmlns: true })
    let text = '',
      reading = false,
      bytes = 0
    parser.on('doctype', () => {
      throw Error()
    })
    parser.on('opentag', (t) => {
      reading = t.local === 't'
      if (t.local === 'tab') text += '\t'
      if (t.local === 'br') text += '\n'
    })
    parser.on('text', (value) => {
      if (reading) text += value
    })
    parser.on('closetag', (t) => {
      reading = false
      if (t.local === 'p') text += '\n'
    })
    stream.setEncoding('utf8')
    for await (const chunk of stream) {
      if ((bytes += Buffer.byteLength(chunk)) > 4000000) throw Error()
      parser.write(chunk)
    }
    parser.close()
    return text.trim()
  } finally {
    archive.close()
  }
}
async function* decode(name, data) {
  const ext = fileType(name)
  if (ext === 'pdf') {
    if (!data.subarray(0, 5).equals(Buffer.from('%PDF-'))) throw Error()
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
    const { createCanvas } = await import('@napi-rs/canvas')
    const task = getDocument({
      data: new Uint8Array(data),
      isEvalSupported: false,
      useWorkerFetch: false,
      maxImageSize: 24000000,
      verbosity: 0,
    })
    try {
      const doc = await task.promise
      if (doc.numPages > 20) throw Error('Keep PDFs to 20 pages or fewer.')
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i)
        const v = page.getViewport({ scale: 1 })
        const viewport = page.getViewport({ scale: Math.min(2.5, 1800 / Math.max(v.width, v.height)) })
        const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height))
        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise
        const text = (await page.getTextContent()).items
          .map((x) => x.str)
          .join(' ')
          .slice(0, 12000)
        yield { image: canvas.toBuffer('image/jpeg', 88), text }
        page.cleanup()
      }
    } finally {
      await task.destroy()
    }
    return
  }
  if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
    const { imageSize } = await import('image-size')
    const { type, width, height } = imageSize(data)
    if (type !== (ext === 'jpeg' ? 'jpg' : ext) || !width || !height || width * height > 24000000)
      throw Error()
    const { createCanvas, loadImage } = await import('@napi-rs/canvas')
    const image = await loadImage(data)
    const scale = Math.min(1, 2048 / Math.max(width, height))
    const c = createCanvas(Math.ceil(width * scale), Math.ceil(height * scale))
    const ctx = c.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.drawImage(image, 0, 0, c.width, c.height)
    yield { image: c.toBuffer('image/jpeg', 92) }
    return
  }
  const text = ext === 'docx' ? await word(data) : new TextDecoder('utf-8', { fatal: true }).decode(data)
  if (!text.trim() || text.includes('\0')) throw Error('Provide readable text or export as PDF.')
  if (text.length > 240000) throw Error('Keep documents under 240,000 characters.')
  for (let offset = 0; offset < text.length;) {
    let end = Math.min(offset + 12000, text.length)
    if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--
    yield { text: text.slice(offset, end) }
    offset = end
  }
}

let total = 0,
  count = 0
const results = []
for (const { name, data } of workerData) {
  try {
    const pages = []
    for await (const page of decode(name, Buffer.from(data))) {
      total += (page.image?.length || 0) + (page.text?.length || 0)
      if (++count > 24 || total > 16 * 1024 * 1024)
        throw Error('Use fewer files or shorter documents (24 pages total).')
      pages.push(page)
    }
    if (!pages.length) throw Error()
    results.push(pages)
  } catch (e) {
    const hint = /^(Keep |Provide |Use fewer )/.test(e.message)
      ? e.message
      : 'Check the format and remove any password protection.'
    parentPort.postMessage({ error: 'Cannot read ' + name + '. ' + hint })
    break
  }
}
if (results.length === workerData.length) parentPort.postMessage({ results })
