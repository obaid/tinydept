// Set the color scheme before the dashboard stylesheet paints, including on deep links.
;(() => {
  const root = document.documentElement
  const media = matchMedia('(prefers-color-scheme: dark)')
  function apply() {
    const choice = root.dataset.appearance
    const dark = choice === 'dark' || (choice !== 'light' && media.matches)
    root.dataset.theme = dark ? 'dark' : 'light'
    document.querySelector('meta[name="theme-color"]').content = dark ? '#111614' : '#f4f1e8'
  }
  function read() {
    const pref = localStorage.getItem('foundry.appearance')
    root.dataset.appearance = ['light', 'dark'].includes(pref) ? pref : 'system'
    apply()
  }
  read()
  media.addEventListener('change', apply)
  window.addEventListener('storage', (event) => {
    if (!event.key || event.key === 'foundry.appearance') read()
  })
  window.addEventListener('foundry:appearance', read)
})()
