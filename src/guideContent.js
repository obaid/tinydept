export const sections = [
  [
    'Getting started',
    [
      ['README', 'What is a factory?'],
      ['agent-setup', 'Set up with your agent'],
      ['quickstart', 'Try a practice run'],
      ['setup', 'Set up a project'],
      ['first-run', 'Your first run'],
      ['relay', 'Relay field test'],
    ],
  ],
  [
    'Running a factory',
    [
      ['integrations', 'Integrations'],
      ['automations', 'Automations'],
      ['review', 'Today and the Inbox'],
      ['shifts', 'Manager and shifts'],
      ['team', 'Teams and factories'],
      ['verification', 'Tests and browser checks'],
      ['dependencies', 'Dependent tickets'],
      ['shipping', 'Ship and follow up'],
    ],
  ],
  [
    'Configuration and help',
    [
      ['design', 'Design your factory'],
      ['cli', 'Terminal commands'],
      ['self-hosting', 'Self-host on a VPS'],
      ['maintenance', 'Project data and backups'],
      ['troubleshooting', 'Troubleshooting'],
      ['changes', 'Release notes'],
      ['feedback', 'Feedback and security'],
      ['license', 'License and contributions'],
    ],
  ],
]

// Preserve links when a chapter is pasted into a chat or combined with other chapters.
// Ignore examples in fenced code, including sample Markdown in terminal commands.
export function portableMarkdown(markdown, file) {
  const base = new URL(file, 'https://tinydept.dev/')
  return markdown.replace(
    /^[ \t]*```[^\n]*\n[\s\S]*?^[ \t]*```[ \t]*$|\]\(([^)\s]+)\)/gm,
    (match, href) => {
      if (!href || /^(https?:\/\/|mailto:)/.test(href)) return match
      const url = new URL(href, base)
      if (url.pathname.startsWith('/docs/images/')) url.pathname = url.pathname.slice(5)
      if (
        !url.pathname.startsWith('/images/') &&
        !url.pathname.startsWith('/docs/') &&
        url.pathname !== '/README.md'
      )
        return '](' + 'https://github.com/obaid/tinydept/blob/main' + url.pathname + url.hash + ')'
      return '](' + url.href + ')'
    },
  )
}

// The Markdown chapter is also the source for the website's setup dialog.
export function setupPrompts(chapter) {
  const read = (title) => {
    const section = chapter.split('## ' + title + '\n')[1]?.split('\n## ')[0]
    const text = section?.match(/^```text\n([\s\S]*?)\n```$/m)?.[1]
    if (!text) throw Error('Missing setup prompt for ' + title)
    return text
  }
  return { local: read('Local setup'), vps: read('VPS setup'), team: read('Team setup') }
}
