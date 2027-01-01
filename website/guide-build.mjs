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
    license:
      'Learn how to use and share Tiny Dept. for noncommercial projects, publish a fork and contribute a change.',
    README:
      'See one small change go from a user report to a tested patch. Choose a local project, a VPS or a team dashboard.',
    team: 'Add a second factory to your repo, pause or restore a workflow, and compare a project dashboard with a team server across repositories.',
    setup:
      'Start Tiny Dept. in a Git repo. Describe your workflow in text or a voice note, then review the agents and approval gates before saving.',
    review:
      'Find the decision that unblocks your team. Follow agents on the work board, check the current revision and assign reviews.',
    shifts:
      'Observe selected runs or coordinate a batch with a deadline. Review the handoff, inspect evidence and save behavior checks for future runs.',
    design:
      'Connect Git repositories, choose which agents can read or edit each one, and assign notes and reference files to specific stages.',
    'agent-setup':
      'Copy a setup prompt for a local project, Linux VPS or team dashboard. Keep provider sign-ins and access keys private.',
    relay:
      'A supervised test on Relay produced ten drafts from ten GitHub issues. See what the agents checked and the keyboard bug they missed.',
    verification:
      'Choose test suites and verification environments. Catch layout bugs at CSS breakpoints, simulate a failed save and compare screenshots before approval.',
    changes:
      'See what changed in Tiny Dept. ' +
      version +
      ' and find upgrade instructions for local projects and servers.',
  }
  const index = [
    title,
    '',
    '> Tiny Dept. runs Claude Code or Codex in per-run Git worktrees. Read the chapter for the requested task. Examples are not authorization to start work, change settings or publish.',
    '',
    '[Community License](' +
      origin +
      '/license.txt) · [How to contribute](' +
      origin +
      '/docs/license.md#contribute-a-change)',
    '',
    '## Start here',
    '',
    '- [Local prompt](' + origin + '/prompts/local.txt) for a trusted macOS or Linux checkout.',
    '- [VPS prompt](' + origin + '/prompts/vps.txt) for an existing Linux server over SSH.',
    '- [Team prompt](' + origin + '/prompts/team.txt) for a separate dashboard across repositories.',
    '- [Plan a shift](' +
      origin +
      '/docs/shifts.md) to track blockers and missing proof. Confirm the selected runs, deadline and permissions with the owner before coordinating work.',
    '- [Check responsive layouts](' +
      origin +
      '/docs/verification.md#catch-layout-defects-before-approval) at CSS breakpoints and requested widths. Compare screenshots on the corrected revision and preserve the human approval gate.',
    '- [Simulate a failed save](' +
      origin +
      '/docs/verification.md#test-a-failed-save) in a preview. Use synthetic data and assert the recovery.',
    '- [Recover a silent stage](' +
      origin +
      '/docs/maintenance.md#recover-a-silent-stage) and understand the retry limit.',
    '- [Reuse test suites](' +
      origin +
      '/docs/verification.md#reuse-test-suites) across stages. Review shell commands with the owner before enabling them. Required failures block approval. Advisory results stay in the report.',
    '- [Choose a verification environment](' +
      origin +
      '/docs/verification.md#run-checks-on-mola) for a factory or stage. Get owner approval before uploading code to Mola Cloud. Live preview stays on the runner.',
    '- [Try the app in the dashboard](' +
      origin +
      '/docs/verification.md#try-the-app-in-the-dashboard) to test a revision over the dashboard connection. Keep preview ports private.',
    '- [Connect repos and assign knowledge](' +
      origin +
      '/docs/design.md#connect-repositories-and-knowledge) for one task across local checkouts. The owner assigns each stage its permissions.',
    '- [Add a factory](' +
      origin +
      '/docs/team.md#add-a-factory-to-an-existing-project) for another workflow in the same repo.',
    '- [Draft a blueprint](' +
      origin +
      '/docs/setup.md#describe-your-workflow) and have the owner review permissions and approve it.',
    '- [Project README](' + origin + '/README.md) for the product overview and quick start.',
    '- [Complete guide](' + origin + '/llms-full.txt) including the operator reference.',
    '',
    'Check the installed version and project path first. Team mode uses separate storage and never imports project histories. Let the owner enter credentials privately. Preserve existing work, configuration and approvals.',
  ]
  const license = await read('LICENSE')
  await put('license.txt', license)
  const full = [title + ' · User guide and operator reference', license.trimEnd()]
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
