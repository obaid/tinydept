import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import test from 'node:test'
import { sections, portableMarkdown, setupPrompts } from '../src/guideContent.js'

const files = ['.', 'compat', 'docs', 'docs/reference', 'launch', 'website'].flatMap((dir) =>
  readdirSync(dir)
    .filter((name) => name.endsWith('.md'))
    .map((name) => join(dir, name)),
)
const read = (file) => readFileSync(file, 'utf8')
const fences = /^([ \t]*)```(\w*)\n([\s\S]*?)^\1```[ \t]*$/gm
const pages = new Map(files.map((file) => [file, read(file).replace(fences, '')]))
const githubId = (heading) =>
  heading
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N} _-]/gu, '')
    .replaceAll(' ', '-')

test('documentation files, links, section anchors and README assets resolve', () => {
  for (const [file, text] of pages) {
    for (const [, url] of text.matchAll(/(?:\]\(|(?:href|src|srcset)=")([^")\s]+)/g)) {
      const message = file + ' → ' + url
      const asset = url.match(/^https:\/\/tinydept\.dev\/(images\/.+)$/)
      if (asset) assert.ok(statSync('docs/' + asset[1]).size > 0, message)
      assert.doesNotMatch(url, /^mailto:/i, message)
      if (/^https?:/.test(url)) {
        const link = new URL(url)
        assert.ok(link.protocol === 'https:' || link.hostname === '127.0.0.1', message)
        continue
      }
      const [target, id] = decodeURIComponent(url).split('#')
      const path = target ? relative('.', resolve(dirname(file), target)) : file
      assert.ok(!path.startsWith('..') && statSync(path, { throwIfNoEntry: false })?.isFile(), message)
      if (id) {
        const headings = Array.from(pages.get(path).matchAll(/^#+ (.+)$/gm), (m) => githubId(m[1]))
        assert.ok(headings.includes(id), message)
      }
    }
  }
})

test('the package and user guides point to the Community License', () => {
  const manifest = JSON.parse(read('package.json'))
  assert.equal(manifest.license, 'SEE LICENSE IN LICENSE')
  assert.equal(JSON.parse(read('package-lock.json')).packages[''].license, manifest.license)
  assert.ok(manifest.files.includes('LICENSE'))
  const terms = read('LICENSE').replace(/\s+/g, ' ')
  assert.match(terms, /share Tiny Dept\. for noncommercial purposes/)
  assert.match(terms, /distribute original or modified copies/)
  assert.match(terms, /retain your rights in your contributions/)
  assert.match(read('README.md'), /CONTRIBUTING\.md#submit-a-pull-request/)
  assert.match(read('README.md'), /\]\(LICENSE\)/)
  assert.match(read('docs/license.md'), /https:\/\/tinydept\.dev\/license\.txt/)
})

test('guide examples have valid shell syntax, JSON and npm script names', () => {
  for (const file of files) {
    const { scripts } = JSON.parse(
      read(file.startsWith('launch/') ? 'launch/package.json' : 'package.json'),
    )
    const source = read(file)
    assert.doesNotMatch(pages.get(file), /^[ \t]*```/m, file + ' has an unmatched fence')
    for (const [, indent, language, body] of source.matchAll(fences)) {
      const snippet = body.replaceAll(new RegExp('^' + indent, 'gm'), '')
      if (language === 'json') JSON.parse(snippet)
      if (language !== 'sh') continue
      const check = spawnSync('bash', ['-n'], { input: snippet, encoding: 'utf8' })
      assert.equal(check.status, 0, file + ' ' + (check.error || check.stderr))
      for (const [, name, prefix] of snippet.matchAll(
        /^\s*npm run ([\w:-]+)(?: --prefix ([\w-]+))?/gm,
      )) {
        const target = prefix ? JSON.parse(read(join(prefix, 'package.json'))).scripts : scripts
        assert.ok(Object.hasOwn(target, name), file + ' uses missing npm script ' + name)
      }
    }
  }
})

test('agent setup prompts match the README and cover the shipped guide', () => {
  const prompts = setupPrompts(read('docs/agent-setup.md'))
  assert.match(prompts.local, /npx tinydept --no-open/)
  assert.match(prompts.vps, /npx tinydept deploy --native --check/)
  assert.match(prompts.vps, /npx tinydept deploy --native --pair/)
  assert.match(prompts.vps, /npx tinydept deploy --check/)
  assert.match(prompts.vps, /npx tinydept deploy --pair/)
  assert.match(prompts.vps, /npx tinydept deploy approve CODE/)
  assert.match(prompts.team, /npx tinydept team --no-open/)
  assert.doesNotMatch(prompts.team, /npx tinydept status/)
  for (const [mode, prompt] of Object.entries(prompts)) {
    assert.ok(read('README.md').includes('```text\n' + prompt + '\n```'))
    if (mode !== 'team') assert.ok(prompt.includes('npx tinydept status'))
  }
  const chapters = sections.flatMap(([, items]) => items.map(([name]) => name + '.md'))
  assert.deepEqual(
    chapters.sort(),
    readdirSync('docs')
      .filter((f) => f.endsWith('.md'))
      .sort(),
  )
})

test('copying Markdown preserves terminal examples and resolves guide links', () => {
  const contact =
    '[Feedback](https://github.com/obaid/tinydept/issues/new/choose) [Dashboard](http://127.0.0.1:4173)'
  assert.equal(portableMarkdown(contact, 'docs/feedback.md'), contact)
  assert.equal(
    portableMarkdown('![Today](images/today.webp)', 'docs/review.md'),
    '![Today](https://tinydept.dev/images/today.webp)',
  )
  const example = '```sh\necho "[link](sample.md)"\n```'
  const source = '[Setup](setup.md#walk-through-setup) [Here](#local-setup)\n' + example
  assert.equal(
    portableMarkdown(source, 'docs/agent-setup.md'),
    '[Setup](https://tinydept.dev/docs/setup.md#walk-through-setup) [Here](https://tinydept.dev/docs/agent-setup.md#local-setup)\n' +
      example,
  )
})
