// Format local attribution at render time. Leave stored records and JSON exports intact.
export function attribution(actor) {
  const local = actor?.local && actor.name
  const displayName = (name, inline = false) =>
    local && name === local ? (inline ? 'you' : 'You') : name

  function activityText(event) {
    const text = event?.text
    if (!local || !text) return text
    // Only change the author in known event templates, never arbitrary notes or tool output.
    const { kind, by } = event
    if (
      by === local &&
      ['discussion', 'answer', 'dependency'].includes(kind) &&
      text.startsWith(local + ' ')
    )
      return 'You' + text.slice(local.length)
    const signed =
      kind === 'task' ||
      kind === 'action' ||
      (by === local && kind === 'dependency' && text.startsWith('Cleared blocker #')) ||
      (by === local && kind === 'github' && text.startsWith('Dashboard approval · PR #'))
    if (signed && text.endsWith(' · ' + local)) return text.slice(0, -local.length) + 'You'
    return text
  }

  function activityAgent(event) {
    return event.kind === 'visual' && event.text.startsWith('Manual review · ')
      ? displayName(event.agent)
      : event.agent
  }

  return { displayName, activityText, activityAgent }
}
