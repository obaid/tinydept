const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i
const tree = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/
const fields = {
  Overview: ['view'],
  Runs: ['stage', 'status', 'source', 'q'],
  Inbox: ['filter', 'thread'],
  Manager: ['shift', 'view', 'run'],
  Activity: ['run', 'kind', 'q'],
}

export function readRoute(pages, url = new URL(location.href)) {
  // Accept old dashboard bookmarks. Never interpolate arbitrary paths in API requests.
  const [path, id] = url.pathname.split('/').slice(1)
  const name = url.hash.slice(1) || path
  const page =
    name === 'Approvals'
      ? 'Inbox'
      : Object.keys(pages).find((p) => p.toLowerCase() === name.toLowerCase()) || 'Overview'
  const filters = {}
  for (const key of fields[page] || []) {
    const value = url.searchParams.get(key)
    if (value) filters[key] = value
  }
  const preview = url.searchParams.get('preview')
  const watch = url.searchParams.get('watch')
  const live = url.searchParams.get('live')
  if (page === 'Runs' && uuid.test(id) && uuid.test(watch)) filters.watch = watch
  else if (page === 'Runs' && uuid.test(id) && tree.test(live)) filters.live = live
  return {
    page,
    filters,
    run: page === 'Runs' && uuid.test(id) ? id : undefined,
    modal:
      uuid.test(preview) && !filters.live
        ? { type: 'Run', value: preview }
        : name === 'Sign-ins'
          ? { type: 'Local runner' }
          : null,
  }
}

export function routePath({ page, run, filters, modal }, factory, workspace) {
  const params = new URLSearchParams()
  if (factory) params.set('factory', factory)
  if (workspace) params.set('workspace', workspace)
  for (const key of fields[page] || []) if (filters?.[key]) params.set(key, filters[key])
  if (run && uuid.test(filters?.watch)) params.set('watch', filters.watch)
  else if (run && tree.test(filters?.live)) params.set('live', filters.live)
  if (modal?.type === 'Run') params.set('preview', modal.value)
  return '/' + page.toLowerCase() + (run ? '/' + run : '') + (params.size ? '?' + params : '')
}
