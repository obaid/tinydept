import { metadata } from './metadata.mjs'
import { build } from 'vite'
import { buildGuide } from './guide-build.mjs'
import { buildPlaybooks } from './playbooks/build.mjs'
import react from '@vitejs/plugin-react'
import { cp, readdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
process.chdir(import.meta.dirname)
const { version } = JSON.parse(await readFile('../package.json', 'utf8'))
const artifact = 'v0.3.0.tgz'
await build({
  root: import.meta.dirname,
  configFile: false,
  publicDir: false,
  plugins: [react()],
  define: { __CLI__: JSON.stringify('npx tinydept'), __VERSION__: JSON.stringify(version) },
  build: {
    rolldownOptions: { input: [resolve('index.html'), resolve('docs.html'), resolve('playbook.html')] },
  },
})
const copy = (from, to) => cp(from, 'dist/' + to, { recursive: true })
await writeFile(
  'dist/index.html',
  metadata(
    await readFile('dist/index.html', 'utf8'),
    '/',
    'Tiny Dept. | Run a shift with Claude Code or Codex',
    'Turn GitHub issues into draft PRs. Assign agents, choose which tests block approval and review the code and browser recordings before you ship.',
  ),
)
await buildGuide(version)
await buildPlaybooks(version)
for (const file of ['favicon.svg', 'mark.svg']) await copy('../public/' + file, file)
for (const file of (await readdir('../launch/assets')).filter((x) => x.endsWith('LICENSE.txt')))
  await copy('../launch/assets/' + file, file)
await copy('../docs/images', 'images')
await copy('../server/factory-loop.yaml', 'examples/factory-loop.yaml')
await copy('../launch/Tiny-Dept-Launch.mp4', 'launch.mp4')
await import('./preserve.mjs')
await copy('social', 'social')
// Preserve incoming links to the previous preview.
await copy('social/preview.png', 'office.png')
await writeFile(
  'dist/_headers',
  (await readFile('_headers', 'utf8')).replaceAll('__ARCHIVE__', artifact),
)
await writeFile(
  'dist/404.html',
  '<!doctype html><html lang="en"><title>Missing desk · Tiny Dept.</title><h1>Desk not found.</h1><a href="/">Return to Tiny Dept.</a></html>',
)
