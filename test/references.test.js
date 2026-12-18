import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PDFDocument, createCanvas } from '@napi-rs/canvas'
import { prepareReferences } from '../server/references.js'
import { referenceIssue } from '../src/referenceRules.js'

test('readable Word text, visual PDF pages, paged text and image references', async () => {
  // Minimal Word archive containing just word/document.xml.
  const doc = Buffer.from(
    'UEsDBBQAAAAIAPtKkV2knB6EegAAAKYAAAARAAAAd29yZC9kb2N1bWVudC54bWxFzjEOwjAMBdCrVB0YccXAEEInLhKS0FaqY8s2CtyepgixPMv6+rJ9dYniE3Ox7oVrUVev/WzGDkDjnDHokTiXLXuQYLBtlQkqSWKhmFWXMuEKp2E4A4al9KOv7k7p3SY3pGHj7XfmEJAvXSHL6qElTdnl3W8b/p+NH1BLAQIUAxQAAAAIAPtKkV2knB6EegAAAKYAAAARAAAAAAAAAAAAAACAAQAAAAB3b3JkL2RvY3VtZW50LnhtbFBLBQYAAAAAAQABAD8AAACpAAAAAAA=',
    'base64',
  )
  const pdf = new PDFDocument()
  pdf.beginPage(300, 250).fillText('Example text', 20, 20)
  pdf.endPage()
  pdf.beginPage(300, 250).fillRect(50, 50, 12, 12)
  pdf.endPage()
  const c = createCanvas(40, 40)
  const [word, pages, text, jpg, webp] = await prepareReferences([
    new File([doc], 'notes.docx'),
    new File([pdf.close()], 'design.pdf'),
    new File(['x'.repeat(11999) + '🎉'], 'brief.txt'),
    new File([c.toBuffer('image/jpeg')], 'a.jpeg'),
    new File([c.toBuffer('image/webp')], 'b.webp'),
  ])
  assert.equal(word.pages[0].text, 'Document & notes')
  assert.equal(pages.pages.length, 2)
  assert.match(pages.pages[0].text, /Example text/)
  assert.ok(pages.pages.every((p) => p.image.length > 200))
  assert.equal(text.pages[1].text, '🎉')
  assert.ok(jpg.pages[0].image.length && webp.pages[0].image.length)
})
test('reject unsupported, oversized, corrupted and unsafe references', async () => {
  for (const name of ['../notes.md', 'x.svg', 'x.exe', 'file.txt\n.md', 'file.pdf']) {
    await assert.rejects(prepareReferences([new File(['not a PDF'], name)]))
  }
  const valid = { name: 'brief.md', size: 5 * 1024 * 1024 }
  assert.ok(referenceIssue([valid, valid, valid]))
  assert.ok(referenceIssue([{ ...valid, size: valid.size + 1 }]))
  assert.ok(referenceIssue(Array(7).fill({ ...valid, size: 1 })))
  assert.ok(referenceIssue([{ ...valid, size: 0 }]))
})
