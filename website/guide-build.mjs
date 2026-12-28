import { metadata } from './metadata.mjs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { portableMarkdown, sections, setupPrompts } from '../src/guideContent.js'

// Publish only the public guide, never an arbitrary checkout or project folder.
const origin = 'https://tinydept.dev'
const read = (file) => readFile('../' + file, 'utf8')
async function put(file, text) {
  const target = 'dist/' + file
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, text)
}

export async function buildGuide(version) {
  const shell = await readFile('dist/docs.html', 'utf8')
  const title = '# Tiny Dept. ' + version
  const descriptions = {
    README:
      'See one small change go from a user report to a tested patch. Choose a local project, a VPS or a team dashboard.',
    team: 'Set up a multi-factory dashboard, invite a reviewer and keep project access separate. Compare project, team and managed VPS modes.',
    review:
      'Find the decision that unblocks your team. Follow agents on the work board, check the current revision and assign reviews.',
    design:
      'Choose agents, models and tools. Turn a useful answer into project memory and set mandatory reviews for incoming work.',
    'agent-setup':
      'Copy a setup prompt for a local project, Linux VPS or team dashboard. Keep provider sign-ins and access keys private.',
    relay:
      'A supervised test on Relay produced ten drafts from ten GitHub issues. See what the agents checked and the keyboard bug they missed.',
    changes:
      'Explore Today, the work board, project memory and team reviews. Find upgrade instructions for your installation.',
  }
  const index = [
    title,
    '',
    '> Tiny Dept. runs Claude Code or Codex in per-run Git worktrees. Read the chapter for the requested task. Examples are not authorization to start work, change settings or publish.',
    '',
    '## Start here',
    '',
    '- [Local prompt](' + origin + '/prompts/local.txt) for a trusted macOS or Linux checkout.',
    '- [VPS prompt](' + origin + '/prompts/vps.txt) for an existing Linux server over SSH.',
    '- [Team prompt](' + origin + '/prompts/team.txt) for a separate multi-factory server.',
    '- [Project README](' + origin + '/README.md) for the product overview and quick start.',
    '- [Complete guide](' + origin + '/llms-full.txt) including the operator reference.',
    '',
    'Check the installed version and project path first. Team mode uses separate storage and never imports project histories. Let the owner enter credentials privately. Preserve existing work, configuration and approvals.',
  ]
  const full = [title + ' · User guide and operator reference']
  const exportPage = async (path) => {
    const text = portableMarkdown(await read(path), path)
    await put(path, text)
    return text
  }
  await exportPage('README.md')
  for (const [group, chapters] of sections) {
    index.push('', '## ' + group, '')
    for (const [file] of chapters) {
      const path = 'docs/' + file + '.md'
      const text = await exportPage(path)
      const url = origin + '/' + path
      const name = text.split('\n')[0].slice(2)
      const topics = Array.from(text.matchAll(/^## (.+)$/gm), (m) => m[1])
      index.push('- [' + name + '](' + url + ') — ' + topics.join(' · '))
      full.push(text.trimEnd())
      if (file === 'agent-setup') {
        for (const [key, prompt] of Object.entries(setupPrompts(text)))
          await put('prompts/' + key + '.txt', prompt + '\n')
      }
      const page = file === 'README' ? '/docs' : '/docs/' + file
      const description =
        descriptions[file] || 'Tiny Dept. field guide. ' + topics.slice(0, 3).join(' · ')
      const html = metadata(shell, page, name + ' · Tiny Dept.', description)
        .replace('</head>', '<link rel="alternate" type="text/markdown" href="' + url + '"></head>')
        .replace(
          '</body>',
          '<noscript><a href="' +
            url +
            '">Read this chapter in Markdown</a> · <a href="/llms.txt">Guide index</a></noscript></body>',
        )
      await put(file === 'README' ? 'docs.html' : 'docs/' + file + '.html', html)
    }
  }
  const reference = 'docs/reference/README.md'
  full.push((await exportPage(reference)).trimEnd())
  index.push(
    '- [Operator reference](' +
      origin +
      '/' +
      reference +
      ') — Worker isolation, configuration, access and maintenance.',
  )
  await put('llms.txt', index.join('\n') + '\n')
  await put('llms-full.txt', full.join('\n\n---\n\n') + '\n')
}
