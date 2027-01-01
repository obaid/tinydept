import { mkdir, writeFile, readFile, appendFile, unlink } from 'node:fs/promises'
import { resolve } from 'node:path'
import { runnerImport } from 'vite'
import { metadata } from '../metadata.mjs'
import { playbooks } from './catalog.mjs'
import { starter } from './blueprint.mjs'

export async function buildPlaybooks(version) {
  const {
    module: { shelf, article },
  } = await runnerImport(resolve('playbooks/pages.jsx'), { configFile: false })
  const shell = await readFile('dist/playbook.html', 'utf8')
  await unlink('dist/playbook.html')
  await mkdir('dist/playbooks', { recursive: true })
  await mkdir('dist/examples', { recursive: true })
  const origin = 'https://tinydept.dev'
  const license = 'For [personal, noncommercial use only](' + origin + '/docs/license.md).'
  const index = ['', '## [Factory Playbooks](' + origin + '/playbooks)', '', license, '']
  const page = (path, title, summary, body, card) => {
    const html = metadata(shell, path, title + ' · Tiny Dept.', summary, {
      path: '/social/playbooks/' + card + '.png',
      alt: title,
    })
      .replace('<div id="edition"></div>', () => body)
      .replace(
        '</head>',
        '<link rel="alternate" type="text/markdown" href="' + origin + path + '.md"></head>',
      )
    return writeFile('dist' + path + '.html', html)
  }
  await page(
    '/playbooks',
    'Factory Playbooks',
    'Ten stories and practical guides to building a software factory, with starter blueprints for your repo.',
    shelf(playbooks),
    'index',
  )
  for (const [i, book] of playbooks.entries()) {
    const path = '/playbooks/' + book.slug
    const body = await readFile('playbooks/stories/' + book.slug + '.md', 'utf8')
    const bundle = starter(book)
    const next = playbooks[(i + 1) % playbooks.length]
    await page(path, book.title, book.summary, article(book, body, bundle, version, next), book.slug)
    const yamlPath = '/examples/' + book.slug + '.yaml'
    await writeFile('dist' + yamlPath, bundle.yaml)
    const markdown =
      [
        '# ' + book.title,
        book.type + ' · ' + book.audience + ' · By Obaid Ahmed',
        body
          .replace('<!-- queue -->', '[Try the interactive queue](' + path + '#queue)')
          .replaceAll('](/', '](' + origin + '/')
          .trimEnd(),
        '## Try it in your repo',
        license,
        '[Starter blueprint for Tiny Dept. ' +
          version +
          '](' +
          origin +
          yamlPath +
          '). Review it in Blueprint → Definition in a new factory. The example uses Claude Code. Configure provider, tests and integrations separately.',
        '### Practice ticket',
        book.task,
        '### Optional setup prompt for a coding agent',
        bundle.prompt,
      ].join('\n\n') + '\n'
    await writeFile('dist' + path + '.md', markdown)
    index.push('- [' + book.title + '](' + origin + path + '.md) — ' + book.audience + ' · ' + book.type)
    await appendFile('dist/llms-full.txt', '\n---\n\n' + markdown)
  }
  await writeFile('dist/playbooks.md', index.join('\n').trim().slice(1) + '\n')
  await appendFile('dist/llms.txt', index.join('\n') + '\n')
}
