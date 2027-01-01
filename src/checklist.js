// Earlier evidence stores an ordered plan and the first failed step. If the
// browser failed outside a step, we cannot infer which checks actually ran.
export function checklist(item) {
  const lines = item.plan.steps
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
  const failed = Number(item.error?.match(/^Step (\d+) failed\b/)?.[1])
  return lines.map((line, i) => {
    let state = 'Passed'
    if (item.error && !item.error.startsWith('Layout failed at ')) {
      if (!failed || failed > lines.length) state = 'Unknown'
      else if (i + 1 === failed) state = 'Failed'
      else if (i + 1 > failed) state = 'Skipped'
    }
    const [verb, ...rest] = line.split(' ')
    const value = rest.join(' ').replaceAll('{{testEmail}}', 'test email')
    const label =
      {
        'fail-next': 'Simulate HTTP 503 for ' + value,
        select: 'Select ' + value.split(' = ')[1],
        value: 'Check ' + value,
        fit: 'Check horizontal fit',
        click: 'Click “' + value + '”',
        'click-css': 'Click ' + value,
        fill: 'Fill ' + value.split(' = ')[0],
        reload: 'Reload page',
        expect: 'Find “' + value + '”',
        exact: 'Match “' + value + '”',
      }[verb] || line
    return { label, state }
  })
}
