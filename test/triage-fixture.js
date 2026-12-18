// Ordinary reports stay ordinary outside stages configured to clarify scope.
export function triageResponse(prompt, report) {
  const task = prompt.match(/^Task: (.+)$/m)?.[1]
  const hero = task === 'Update the hero landing page.'
  if (hero && prompt.includes('Current stage: Spec.')) {
    if (!prompt.includes('Requested outcome (quoted from the user): "Visual redesign"')) {
      throw Error('Spec started without the clarified outcome')
    }
    return 'Spec for a visual redesign'
  }
  if (!prompt.includes('"factoryTriage":')) return report
  if (hero && !prompt.includes('Human decisions for this task:')) {
    return JSON.stringify({
      factoryQuestions: [
        {
          question: 'What is the goal for the hero?',
          options: ['Visual redesign', 'New copy', 'Fix a bug'],
        },
        { question: 'Which part of the page should change?', options: ['Hero only', 'Whole page'] },
      ],
    })
  }
  if (task === 'Repair handoff' && !prompt.includes('Repair the handoff.'))
    return JSON.stringify({ factoryTriage: { outcome: 'invented fix', report } })
  if (task === 'Unconfirmed scope') return 'I assume this is a pricing fix.'
  return JSON.stringify({ factoryTriage: { outcome: hero ? 'Visual redesign' : task, report } })
}
