import './playbook.css'
import { office } from '../office.js'

const find = (s) => document.querySelector(s)
const all = (s) => document.querySelectorAll(s)

function setupOffice(canvas) {
  const motion = find('.motion')
  const roster = JSON.parse(canvas.dataset.roster || 'null')
  let paused = matchMedia('(prefers-reduced-motion: reduce)').matches
  let stop
  const redraw = () => {
    stop?.()
    const busy = Array.from(all('[data-desk][open]'), (d) => Number(d.dataset.desk))
    stop = office(canvas, false, paused, busy.length ? busy : [0, 1, 2, 3, 4, 5], false, roster)
    motion.textContent = paused ? 'Play animation' : 'Pause animation'
  }
  motion.onclick = () => {
    paused = !paused
    redraw()
  }
  for (const d of all('[data-desk]')) d.addEventListener('toggle', redraw)
  canvas.parentElement.hidden = false
  redraw()
}
setupOffice(find('canvas'))

function select(button) {
  for (const b of button.parentElement.children) b.setAttribute('aria-pressed', String(b === button))
}
for (const button of all('[data-kind]')) {
  button.parentElement.hidden = false
  button.onclick = () => {
    select(button)
    for (const el of all('[data-type]'))
      el.hidden = button.dataset.kind !== 'All' && el.dataset.type !== button.dataset.kind
    find('#count').textContent = all('[data-type]:not([hidden])').length + ' playbooks'
  }
}
for (const button of all('[data-copy]')) {
  button.hidden = false
  const label = button.textContent
  const status = find('.copyStatus')
  button.onclick = async () => {
    const source = document.getElementById(button.dataset.copy)
    status.classList.add('sr')
    status.textContent = ''
    try {
      await navigator.clipboard.writeText(source.textContent)
      button.textContent = 'Copied ✓'
      status.textContent = label.substring(5) + ' copied'
      setTimeout(() => (button.textContent = label), 2000)
    } catch {
      const parent = source.closest('details')
      if (parent) parent.open = true
      getSelection().selectAllChildren(source)
      status.classList.remove('sr')
      status.textContent = 'Text selected. Use your device’s copy command.'
    }
  }
}

function setupQueue() {
  const tickets = ['Save a reminder', 'Pin the last request', 'Compare two requests']
  const prev = find('#prev'),
    next = find('#next'),
    status = find('#focusReport')
  let fixed = false
  let current = 0
  function render(direction = 0) {
    current += direction
    find('#position').textContent = 'Request ' + (current + 1) + ' of ' + tickets.length
    find('#ticket').textContent = tickets[current]
    prev.disabled = current === 0
    next.disabled = current === tickets.length - 1
    if (!direction) {
      status.textContent = 'Focus Next, then press Enter twice.'
      return
    }
    const action = direction === 1 ? next : prev
    // Some browsers defer blurring a newly disabled button until the next paint.
    // Recreate the lost focus explicitly so the live report matches the example.
    if (!action.disabled) action.focus()
    else if (fixed) (action === next ? prev : next).focus()
    else action.blur()
    const report =
      document.activeElement === prev
        ? 'Focus is on Previous.'
        : document.activeElement === next
          ? 'Focus is on Next.'
          : 'Focus left the queue. Try Fixed and repeat.'
    status.textContent = tickets[current] + '. ' + report
  }
  for (const button of all('[data-mode]')) {
    button.onclick = () => {
      select(button)
      fixed = button.dataset.mode === 'fixed'
      current = 0
      render()
      next.focus()
    }
  }
  prev.onclick = () => render(-1)
  next.onclick = () => render(1)
  find('#demo').hidden = false
  render()
}
if (find('#queue')) setupQueue()
