import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'

export async function checkReferences(url, prompt) {
  assert.match(prompt, /read_reference/)
  assert.doesNotMatch(prompt, /only within a reference/)
  for (const name of ['brief.md', 'design.png']) {
    assert.ok(prompt.includes(name))
    assert.equal(existsSync(name), false)
  }
  async function read(file, page = 1) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: file,
        method: 'tools/call',
        params: { name: 'read_reference', arguments: { file, page } },
      }),
    })
    return (await res.json()).result
  }
  assert.equal((await read(1)).content[0].text, 'only within a reference')
  const image = (await read(2)).content[0]
  assert.equal(image.mimeType, 'image/jpeg')
  assert.ok(image.data.startsWith('/9j/'))
  assert.equal((await read(3)).isError, true)
  assert.equal((await read(1, 2)).isError, true)
}
