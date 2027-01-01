const origin = 'https://tinydept.dev'
const escape = (text) =>
  text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
// Render in the initial document. Social crawlers do not need to run React.
export function metadata(shell, path, title, summary, card) {
  const alt =
    card?.alt ??
    'Tiny Dept. agents Scout and Lens. GitHub issues to draft PRs with Claude Code or Codex.'
  const tags = {
    'og:type': path === '/' ? 'website' : 'article',
    'og:site_name': 'Tiny Dept.',
    'og:url': origin + path,
    'og:title': title,
    'og:description': summary,
    'og:image': origin + (card?.path ?? '/social/preview.png'),
    'og:image:type': 'image/png',
    'og:image:width': '1200',
    'og:image:height': '630',
    'og:image:alt': alt,
    'twitter:card': 'summary_large_image',
    'twitter:title': title,
    'twitter:description': summary,
    'twitter:image': origin + (card?.path ?? '/social/x.png'),
    'twitter:image:alt': alt,
    description: summary,
  }
  const head = Object.entries(tags).map(
    ([key, value]) =>
      '<meta ' +
      (key.startsWith('og:') ? 'property' : 'name') +
      '="' +
      key +
      '" content="' +
      escape(value) +
      '" />',
  )
  return shell.replace(/<title>.*?<\/title>/, () =>
    [
      '<title>' + escape(title) + '</title>',
      '<link rel="canonical" href="' + origin + path + '" />',
      ...head,
    ].join('\n    '),
  )
}
