import { build } from 'vite'
import react from '@vitejs/plugin-react'
import { cp, readdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
process.chdir(import.meta.dirname)
const { version } = JSON.parse(await readFile('../package.json', 'utf8'))
const artifact = 'v' + version + '.tgz'
const pkg = 'https://tinydept.dev/' + artifact
await build({
  root: import.meta.dirname,
  configFile: false,
  publicDir: false,
  plugins: [react()],
  define: { __CLI__: JSON.stringify('npx ' + pkg), __VERSION__: JSON.stringify(version) },
  build: { rolldownOptions: { input: [resolve('index.html'), resolve('docs.html')] } },
})
const copy = (from, to) => cp(from, 'dist/' + to, { recursive: true })
for (const file of await readdir('../docs'))
  if (file.endsWith('.md') && file !== 'README.md')
    await copy('dist/docs.html', 'docs/' + file.slice(0, -3) + '.html')
for (const file of ['favicon.svg', 'mark.svg']) await copy('../public/' + file, file)
for (const file of (await readdir('../launch/assets')).filter((x) => x.endsWith('LICENSE.txt')))
  await copy('../launch/assets/' + file, file)
await copy('../docs/images', 'images')
await copy('../launch/Tiny-Dept-Launch.mp4', 'launch.mp4')
await copy('../release/direct/' + artifact, artifact)
await copy('../release/direct/' + artifact + '.sha256', artifact + '.sha256')
await copy('office.png', 'office.png')
await writeFile(
  'dist/_headers',
  (await readFile('_headers', 'utf8')).replaceAll('__ARCHIVE__', artifact),
)
await writeFile(
  'dist/404.html',
  '<!doctype html><html lang="en"><title>Missing desk · Tiny Dept.</title><h1>Desk not found.</h1><a href="/">Return to Tiny Dept.</a></html>',
)
