import { access, PairOwner } from './OwnerAccess'
import { Office } from './Office'
import { ReleaseButton, Updates } from './Releases'
import Appearance from './Appearance'
import { attribution } from './attribution'
import AgentAvatar from './AgentAvatar'
import { BuildGuide, showBuilder } from './BuildGuide'
import { readRoute, routePath } from './routes'
import { today } from './attention'
import { Portfolio } from './Ownership'
import { Today } from './Today'
import { matchesRun, replayable } from './delivery'
import React, { useState, useEffect, useCallback, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  IconContext,
  SquaresFour,
  PlayCircle,
  Tray,
  Graph,
  Books,
  Database,
  ListBullets,
  Robot,
  Lightning,
  ChartBar,
  Target,
  Flask,
  GearSix,
  BookOpen,
  SidebarSimple,
  TerminalWindow,
  Bell,
  Plus,
  MagnifyingGlass,
  CaretUpDown,
  Check,
  Command,
  Factory,
  Stack,
  ArrowUpRight,
  ArrowsClockwise,
  ClipboardText,
} from '@phosphor-icons/react'
import { api, Context, useApp, Empty, Modal, Status } from './common'
import { Metrics, Range, NewRun, Pipeline, Table, Runs } from './Overview'
const Inbox = React.lazy(() => import('./Inbox').then((m) => ({ default: m.Inbox })))
const Manager = React.lazy(() => import('./Manager'))
const QueueInfo = React.lazy(() => import('./Inbox').then((m) => ({ default: m.QueueInfo })))
const Setup = React.lazy(() => import('./Setup'))
const RunPage = React.lazy(() => import('./controls').then((m) => ({ default: m.Run })))
const Page = React.lazy(() => import('./controls').then((m) => ({ default: m.Page })))
const Popup = React.lazy(() => import('./controls').then((m) => ({ default: m.Popup })))
import './theme.css'
import './styles.css'
import './dashboard.css'
const pageLabel = (name) => (name === 'Skills' ? 'Skills & MCP' : name)
const groups = [
  [
    'Workspace',
    {
      Overview: SquaresFour,
      Runs: PlayCircle,
      Inbox: Tray,
      Manager: ClipboardText,
      Activity: ListBullets,
    },
  ],
  [
    'Factory',
    { Blueprint: Graph, Agents: Robot, Knowledge: Database, Skills: Books, Automations: Lightning },
  ],
  ['Evaluation', { Metrics: ChartBar, Scorers: Target, Benchmarks: Flask }],
]
const pages = Object.assign({ Settings: GearSix }, ...groups.map((g) => g[1]))
function CliStatus({ offline }) {
  const { f, root, open } = useApp()
  const providers = [
    ...new Set(
      [...f.config.agents, ...f.config.scorers].filter((a) => a.enabled).map((a) => a.cli || 'codex'),
    ),
  ]
  const missing = providers.filter((key) => !root.runners[key]?.ready)
  const ready = !offline && providers.length > 0 && !missing.length
  let status = 'No active providers'
  if (offline) status = 'Connection lost'
  else if (providers.some((key) => !root.runners[key])) status = 'Status unavailable'
  else if (missing.length > 1) status = 'Sign-ins required'
  else if (missing.length) status = 'Set up ' + root.runners[missing[0]].name
  else if (ready)
    status = providers.length > 1 ? 'Both signed in' : root.runners[providers[0]].name + ' signed in'
  return (
    <button
      className="runner"
      aria-label="CLI sign-ins"
      aria-describedby="cli-state"
      onClick={() => open('Local runner')}
    >
      <TerminalWindow />
      <span>
        CLI sign-ins
        <small id="cli-state">
          <i className={ready ? '' : 'missing'} />
          {status}
        </small>
      </span>
    </button>
  )
}
function Sidebar({ offline }) {
  const { f, go, page, open, waiting, root, change, filters } = useApp()
  const [show, set] = useState(false)
  return (
    <aside>
      <div className="brandRow">
        <button className="brand" onClick={() => go('Overview')}>
          <img src="/mark.svg" alt="" />
          Tiny Dept.
        </button>
        <ReleaseButton />
      </div>
      {root.project && root.list.length === 1 ? (
        <button
          className={'nav' + (filters.view === 'factories' ? ' current' : '')}
          onClick={() => go('Overview', { view: 'factories' })}
        >
          <Stack /> All factories
        </button>
      ) : (
        <div className="switcher">
          <button
            className="switch"
            title={f.name}
            aria-label={'Switch factory · ' + f.name}
            aria-expanded={show}
            onClick={() => set(!show)}
          >
            <span className="orb">
              <Stack size={18} weight="fill" />
            </span>
            <span className="switchLabels">
              <small>
                {root.project
                  ? root.project.name
                  : root.workspaces.find((w) => w.id === f.workspace)?.name}
              </small>
              <b>{f.name}</b>
            </span>
            <CaretUpDown size={15} />
          </button>
          {show && (
            <>
              <div className="dismiss" onClick={() => set(false)} />
              <div className="menu">
                <button
                  onClick={() => {
                    go('Overview', { view: 'factories' })
                    set(false)
                  }}
                >
                  <Stack /> All factories
                </button>
                {root.list
                  .filter((x) => x.workspace === f.workspace && x.factoryState !== 'archived')
                  .map((x) => (
                    <button
                      key={x.id}
                      onClick={() => {
                        change(x.id)
                        set(false)
                      }}
                    >
                      <Factory />
                      {x.name}
                      {x.factoryState === 'paused' ? ' · Paused' : ''}
                      {x.id === f.id && <Check />}
                    </button>
                  ))}
                {!root.project && (
                  <button
                    onClick={() => {
                      open('Workspaces')
                      set(false)
                    }}
                  >
                    <Stack />
                    Workspaces
                  </button>
                )}
                {root.actor.role === 'admin' && (!root.project || root.actor.owner) && (
                  <button
                    onClick={() => {
                      open('New factory')
                      set(false)
                    }}
                  >
                    <Plus />
                    New factory
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
      {groups.map(([g, items]) => (
        <div key={g} className="navgroup">
          <div className="section">{g}</div>
          {Object.entries(items).map(([p, Icon]) => (
            <button
              key={p}
              className={'nav ' + (page === p && filters.view !== 'factories' ? 'current' : '')}
              onClick={() => go(p)}
            >
              <Icon weight={page === p ? 'fill' : 'regular'} />
              {pageLabel(p)}
              {p === 'Inbox' && waiting > 0 && <small>{waiting}</small>}
            </button>
          ))}
        </div>
      ))}
      <div className="bottom">
        <button
          className={'nav ' + (page === 'Settings' ? 'current' : '')}
          onClick={() => go('Settings')}
        >
          <GearSix />
          Settings
        </button>
        <a className="nav" href="/docs" target="_blank" rel="noopener">
          <BookOpen />
          Documentation
          <ArrowUpRight size={14} />
        </a>
        <CliStatus offline={offline} />
      </div>
    </aside>
  )
}
function Search({ notifications }) {
  const { f, open, go, day } = useApp()
  const [q, set] = useState('')
  const matches = (t) => t.toLowerCase().includes(q.toLowerCase())
  const foundPages = Object.entries(pages).filter(([name]) => matches(pageLabel(name)))
  const agents =
    !notifications && q.trim()
      ? f.config.agents.map((a, i) => ({ ...a, i })).filter((a) => matches(a.name))
      : []
  const runs = (notifications ? day.decisions : f.runs.filter((r) => matchesRun(r, q))).slice(0, 12)
  return (
    <Modal title={notifications ? 'Notifications' : 'Search'}>
      {!notifications && (
        <label className="search">
          <MagnifyingGlass />
          <input
            autoFocus
            value={q}
            onChange={(e) => set(e.target.value)}
            placeholder="Search pages, agents and runs…"
          />
        </label>
      )}
      <div className="results">
        {agents.map((a) => (
          <button key={a.stage} onClick={() => open('Agent', a.i)}>
            <AgentAvatar name={a.name} />
            <span className="clip">
              {a.name} · {a.stage}
            </span>
          </button>
        ))}
        {!notifications &&
          foundPages.map(([name, I]) => (
            <button key={name} onClick={() => go(name)}>
              <I />
              {pageLabel(name)}
            </button>
          ))}
        {runs.map((r) => (
          <button key={r.id} onClick={() => open('Run', r.id)}>
            <span>
              <span className="runId">#{r.number}</span> {r.title}
              {!!r.agentNames?.length && <small className="runNow">{r.agentNames.join(' + ')}</small>}
            </span>
            <Status s={r.status} hold={r.verificationHold} questions={r.questions?.length} />
          </button>
        ))}
        {!runs.length && !agents.length && (notifications || !foundPages.length) && (
          <Empty>{notifications ? 'All caught up.' : 'No matching runs.'}</Empty>
        )}
      </div>
    </Modal>
  )
}
function Login({ done }) {
  const [error, setError] = useState('')
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [canPair, setPair] = useState(false)
  useEffect(() => {
    access('owner/pairing')
      .then((data) => setPair(data.available || !!data.expires))
      .catch(() => {})
  }, [])
  async function signIn(e) {
    e.preventDefault()
    const input = e.currentTarget.elements.key
    if (busy) return
    const token = key || input.value
    setError('')
    setBusy(true)
    try {
      const data = await access('login', { credential: token })
      if (data.accessKey) {
        input.value = ''
        setKey(data.accessKey)
      } else done()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="loading">
      <form className="panel pad signin" onSubmit={signIn}>
        <div className="between">
          <img src="/mark.svg" alt="" />
          <Appearance />
        </div>
        <h1>{key ? 'Save your owner key' : 'Sign in to Tiny Dept.'}</h1>
        {key ? (
          <>
            <p>
              Your setup code has been used. Save this key in a password manager before continuing. It
              will only appear once.
            </p>
            <code className="ownerKey">{key}</code>
            <button
              type="button"
              className="btn"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(key)
                  setCopied(true)
                } catch {
                  setError('Select the key above and copy it manually.')
                }
              }}
            >
              {copied ? 'Copied' : 'Copy owner key'}
            </button>
          </>
        ) : (
          <>
            <label>
              Passphrase or access key
              <input type="password" autoComplete="current-password" required name="key" />
            </label>
            {canPair ? (
              <a className="btn" href="/pair">
                Pair this browser
              </a>
            ) : (
              <p>
                Use your owner passphrase, a team key or a one-time setup code from your SSH terminal.
              </p>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="warning">
            {error}
          </p>
        )}
        <button className="btn primary" disabled={busy}>
          {key ? 'I saved my key · Continue' : 'Sign in'}
        </button>
        <a href="/docs/self-hosting" className="link" target="_blank" rel="noreferrer">
          Self-hosting guide ↗
        </a>
      </form>
    </div>
  )
}
function App() {
  const [fid, idSet] = useState(() => new URLSearchParams(location.search).get('factory') ?? ''),
    [wid, W] = useState(
      () => new URLSearchParams(location.search).get('workspace') || localStorage.workspace || '',
    ),
    [root, setRoot] = useState(),
    [f, setF] = useState(),
    [route, setRoute] = useState(() => readRoute(pages))
  const { page, filters, modal, run } = route
  // Keep the CRT mounted across the change from an empty project to its first dashboard.
  const [launch, setLaunch] = useState('')
  const [dismissed, setDismissed] = useState('')
  const launching = launch === 'saving' || launch === 'opening'
  useEffect(() => {
    if (launch !== 'arrived') return
    const timer = setTimeout(() => setLaunch(''), 1400)
    return () => clearTimeout(timer)
  }, [launch])
  const [drafts, setDrafts] = useState({})
  const [days, setDays] = useState(7),
    [metric, setMetric] = useState(0),
    [busy, B] = useState(false),
    [toast, T] = useState(),
    [offline, O] = useState(false)
  const [side, S] = useState(false),
    [compact, C] = useState(false)
  const counter = useRef(0),
    timer = useRef(),
    revision = useRef({})
  const [login, L] = useState(false)
  useEffect(() => {
    const signIn = () => {
      L(true)
      setRoute((old) => ({ ...old, modal: null }))
      setDrafts({})
      setF(null)
      revision.current = {}
    }
    window.addEventListener('signin', signIn)
    return () => window.removeEventListener('signin', signIn)
  }, [])
  function notify(text, error = false) {
    clearTimeout(timer.current)
    T({ text, error })
    timer.current = setTimeout(() => T(null), error ? 8500 : 2800)
  }
  const scopeId = (id) =>
    root?.project && root.list.length <= 1 && (!root.project.primaryId || root.project.primaryId === id)
      ? ''
      : id
  const scoped = scopeId(fid)
  function path(next) {
    return routePath(next, scoped, root?.project ? '' : wid)
  }
  function navigate(next, replace = false) {
    const href = path(next)
    const previous = location.pathname + location.search + location.hash
    if (href !== previous) {
      const state =
        next.modal?.type === 'Run'
          ? { previewFrom: replace ? history.state?.previewFrom : previous }
          : null
      history[replace ? 'replaceState' : 'pushState'](state, '', href)
    }
    setRoute(next)
    T(null)
    S(false)
  }
  function close() {
    if (modal?.type === 'Run' && history.state?.previewFrom === path({ ...route, modal: null })) {
      history.back()
      return
    }
    setRoute((old) => ({ ...old, modal: null }))
    T(null)
  }
  function open(type, value) {
    if (type === 'Run') {
      if (run) return fullRun(value)
      navigate({ ...route, modal: { type, value } }, modal?.type === 'Run')
    } else {
      setRoute((old) => ({ ...old, modal: { type, value } }))
      T(null)
      S(false)
    }
  }
  function fullRun(id, watch) {
    navigate({ page: 'Runs', run: id, filters: watch ? { watch } : {} }, modal?.type === 'Run')
    window.scrollTo(0, 0)
  }
  function setFilters(options, replace = true) {
    navigate({ ...route, filters: options }, replace)
  }
  function go(p, options = {}) {
    navigate({ page: p, filters: options })
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    if (!f || f.empty) return
    const href = path(route)
    if (location.pathname + location.search + location.hash !== href)
      history.replaceState(null, '', href)
    const chosen = f.runs.find((r) => r.id === (modal?.type === 'Run' ? modal.value : run))
    document.title =
      (chosen ? 'Run #' + chosen.number + ' · ' + chosen.title : page) + ' · ' + f.name + ' · Tiny Dept.'
  }, [route, f, scoped, wid])
  useEffect(() => {
    setDrafts({})
  }, [fid])
  function change(id, workspace = '', page = 'Overview', filters = {}) {
    ++counter.current
    if (fid !== id || workspace !== wid) {
      setF(null)
      revision.current = {}
    }
    W(workspace)
    localStorage.workspace = workspace
    idSet(id)
    localStorage.factory = id
    const next = { page, filters }
    history.pushState(null, '', routePath(next, scopeId(id), root?.project ? '' : workspace))
    setRoute(next)
    S(false)
    T(null)
    window.scrollTo(0, 0)
  }
  const refresh = useCallback(async () => {
    const token = ++counter.current
    try {
      const root = await api(
        'factories?' + new URLSearchParams(fid ? { factory: fid } : { workspace: wid }),
      )
      if (token !== counter.current) return
      const selected = root.list.find((x) => x.id === fid)
      const w = root.workspaces.find((x) => x.id === (selected?.workspace || wid)) || root.workspaces[0]
      if (!selected) {
        revision.current = {}
        setRoot(root)
        const first =
          (!fid &&
            !root.project &&
            !new URLSearchParams(location.search).has('workspace') &&
            root.list.find((x) => x.id === localStorage.factory && x.workspace === w?.id)) ||
          root.list.find((x) => x.workspace === w?.id)
        if (first) {
          setF(null)
          idSet(first.id)
          return
        }
        setF({ empty: true, workspace: w?.id, name: w?.name || 'No workspace', runs: [] })
        O(false)
        return
      }
      const data = await api(
        fid + (revision.current.id === fid ? '?revision=' + revision.current.revision : ''),
      )
      if (counter.current === token) {
        setRoot(root)
        if (!data.unchanged) {
          revision.current = { id: fid, revision: data.revision }
          setF(data)
        }
        O(false)
      }
    } catch {
      if (counter.current === token) O(true)
    }
  }, [fid, wid])
  useEffect(() => {
    if (login) return
    refresh()
    const t = setInterval(() => {
      if (!document.hidden) refresh()
    }, 3000)
    return () => clearInterval(t)
  }, [refresh, login])
  useEffect(() => {
    const keys = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        if (f && !f.empty && !launching) open('Search')
      }
      if (e.key === 'Escape') S(false)
    }
    const back = () => {
      const id = new URLSearchParams(location.search).get('factory') ?? root?.project?.primaryId ?? null
      const space = new URLSearchParams(location.search).get('workspace') || ''
      if ((id !== null || space) && ((id || '') !== fid || space !== wid)) {
        ++counter.current
        W(space)
        revision.current = {}
        setF(null)
        idSet(id || '')
      }
      S(false)
      T(null)
      setRoute(readRoute(pages))
    }
    window.addEventListener('keydown', keys)
    window.addEventListener('popstate', back)
    return () => {
      window.removeEventListener('keydown', keys)
      window.removeEventListener('popstate', back)
    }
  }, [fid, wid, f?.empty, launching, root?.project?.primaryId])
  async function perform(fn, after = close, msg) {
    if (busy) return
    B(true)
    T(null)
    try {
      const result = await fn()
      await refresh()
      after?.(result)
      if (msg) notify(msg)
    } catch (e) {
      notify(e.message, true)
    } finally {
      B(false)
    }
  }
  if (login) return <Login done={() => L(false)} />
  if (!f && !launching)
    return (
      <div className="loading">
        {offline ? (
          <button className="btn" onClick={refresh}>
            <ArrowsClockwise />
            Reconnect to Tiny Dept.
          </button>
        ) : (
          <img src="/mark.svg" alt="Loading Tiny Dept." />
        )}
      </div>
    )
  const day = today(f?.runs || [])
  const waiting = day.decisions.length
  const building = dismissed !== f?.id && showBuilder(f, root)
  const ctx = {
    ...attribution(root.actor),
    offline,
    building,
    dismissBuilder: () => {
      localStorage.setItem('build:' + f.id, 'dismissed')
      setDismissed(f.id)
    },
    f,
    root,
    waiting,
    day,
    modal,
    open,
    close,
    go,
    notify,
    perform,
    refresh,
    busy,
    page,
    filters,
    setFilters,
    fullRun,
    runHref: (id) => path({ page: 'Runs', run: id }),
    drafts,
    setDrafts,
    change,
    metric,
    setMetric,
    days,
    setDays,
    toast,
  }
  const home = page === 'Overview'
  const portfolio = home && filters.view === 'factories'
  const currentRun = run && f?.runs.find((r) => r.id === run)
  const admin = root.actor.role === 'admin',
    viewer = root.actor.role === 'viewer'
  return (
    <IconContext.Provider value={{ size: 18, weight: 'regular' }}>
      <Context.Provider value={ctx}>
        <React.Suspense fallback={<div className="loading">Loading workspace…</div>}>
          {launching || (f.empty && root.project) ? (
            <Setup launch={launch} setLaunch={setLaunch} offline={offline} />
          ) : f.empty ? (
            <div className="startPage">
              <section className="panel pad">
                <div className="between">
                  <b className="flex">
                    <img width="24" src="/mark.svg" alt="" />
                    Tiny Dept.
                  </b>
                  <Appearance />
                  <button className="btn" onClick={() => open('Workspaces')}>
                    <Stack />
                    Workspaces
                  </button>
                </div>
                <h1>{f.name}</h1>
                <p>
                  {root.actor.owner
                    ? 'Connect a trusted Git repository, configure a pipeline and start your first run.'
                    : 'The runner owner can connect a repository for this workspace.'}
                </p>
                <div className="actions wrap">
                  {root.actor.owner && (
                    <button className="btn primary" onClick={() => open('New factory')}>
                      <Plus />
                      New factory
                    </button>
                  )}
                  {f.workspace && (
                    <button className="btn" onClick={() => open('Local runner')}>
                      CLI sign-ins
                    </button>
                  )}
                  <a className="btn" href="/docs" target="_blank" rel="noopener">
                    <BookOpen />
                    Documentation
                  </a>
                </div>
              </section>
            </div>
          ) : (
            <div
              className={
                'shell ' +
                (launch === 'arrived' ? 'arriving ' : '') +
                (side ? 'show ' : '') +
                (compact ? 'compact' : '')
              }
            >
              {side && <div className="scrim" onClick={() => S(false)} />}
              <Sidebar offline={offline} />
              <main>
                <header className="top">
                  <button
                    className="icon"
                    aria-label="Toggle navigation"
                    onClick={() => (innerWidth <= 900 ? S(!side) : C(!compact))}
                  >
                    <SidebarSimple size={20} />
                  </button>
                  <span className="separator" />
                  <button className="crumb" title={f.github || f.repo} onClick={() => go('Overview')}>
                    <Factory size={17} />
                    {f.name}
                  </button>
                  <span className="slash">/</span>
                  {run ? (
                    <button className="crumb" onClick={() => go('Runs')}>
                      Runs
                    </button>
                  ) : (
                    <span>{pageLabel(page)}</span>
                  )}
                  <ReleaseButton notice />
                  <button className="find" onClick={() => open('Search')} aria-label="Search">
                    <MagnifyingGlass size={16} />
                    <span>Search</span>
                    <kbd>
                      <Command size={12} />K
                    </kbd>
                  </button>
                  <Appearance />
                  <button className="icon bell" aria-label="Notifications" onClick={() => go('Inbox')}>
                    <Bell size={20} />
                    {waiting > 0 && <i />}
                  </button>
                  {!root.actor.local && (
                    <button
                      className="avatar"
                      title={root.actor.name + ' · ' + root.actor.role}
                      aria-label={'Account settings for ' + root.actor.name}
                      onClick={() => open('Local runner')}
                    >
                      {root.actor.name
                        .split(' ')
                        .map((s) => s[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase()}
                    </button>
                  )}
                </header>
                <div className="content" key={page + fid}>
                  {offline && (
                    <div className="warning">Connection lost. Reconnecting to the runner…</div>
                  )}
                  {f.factoryState && !portfolio && (
                    <div className="warning">
                      This factory is {f.factoryState}. New work is on hold.{' '}
                      <button className="link" onClick={() => go('Overview', { view: 'factories' })}>
                        All factories
                      </button>
                    </div>
                  )}
                  <div className="between heading">
                    <h1>
                      {run
                        ? currentRun
                          ? 'Run #' + currentRun.number
                          : 'Run unavailable'
                        : portfolio
                          ? 'All factories'
                          : pageLabel(page)}
                    </h1>
                    <div className="actions">
                      {portfolio ? (
                        <>
                          {admin && (!root.project || root.actor.owner) && (
                            <button className="btn primary" onClick={() => open('New factory')}>
                              <Plus />
                              New factory
                            </button>
                          )}
                          <button className="btn" onClick={() => go('Overview')}>
                            Back to overview
                          </button>
                        </>
                      ) : (
                        (home || page === 'Metrics') && <Range />
                      )}
                      {run && (
                        <button className="btn" onClick={() => go('Runs')}>
                          All runs
                        </button>
                      )}
                      {currentRun && (
                        <button
                          className="btn"
                          onClick={() =>
                            navigator.clipboard.writeText(location.href).then(
                              () => notify('Run link copied'),
                              () => notify('Copy the URL from your browser.', true),
                            )
                          }
                        >
                          Copy link
                        </button>
                      )}
                      {!run &&
                        !portfolio &&
                        !f.factoryState &&
                        !viewer &&
                        !(building && page === 'Blueprint') &&
                        ['Overview', 'Runs', 'Inbox', 'Blueprint'].includes(page) && <NewRun />}
                      {(admin || (!viewer && page === 'Benchmarks')) &&
                        (!root.project || page !== 'Settings') &&
                        (page !== 'Benchmarks' || (!f.knowledge?.managed && f.runs.some(replayable))) &&
                        ['Automations', 'Scorers', 'Benchmarks', 'Settings'].includes(page) && (
                          <button
                            className="btn primary"
                            onClick={() =>
                              open(
                                'New ' +
                                  {
                                    Settings: 'factory',
                                    Scorers: 'scorer',
                                    Automations: 'automation',
                                    Benchmarks: 'benchmark',
                                  }[page],
                              )
                            }
                          >
                            <Plus size={16} weight="bold" />
                            New{' '}
                            {
                              {
                                Settings: 'factory',
                                Scorers: 'scorer',
                                Automations: 'automation',
                                Benchmarks: 'benchmark',
                              }[page]
                            }
                          </button>
                        )}
                    </div>
                  </div>
                  {building &&
                    !run &&
                    !portfolio &&
                    ['Overview', 'Skills', 'Agents', 'Runs'].includes(page) && <BuildGuide />}
                  {run ? (
                    currentRun ? (
                      <RunPage key={run} id={run} full />
                    ) : (
                      <Empty>Check the run link or select a run in this factory.</Empty>
                    )
                  ) : portfolio ? (
                    <Portfolio />
                  ) : home ? (
                    <>
                      <Today />
                      <Metrics />
                      <Office key={f.id} />
                      <Table
                        title="Recent runs"
                        rows={f.runs.filter((r) => Date.now() - r.created < days * 86400000).slice(0, 8)}
                        recent
                      />
                      <Pipeline />
                    </>
                  ) : page === 'Metrics' ? (
                    <Metrics expanded />
                  ) : page === 'Inbox' ? (
                    <Inbox />
                  ) : page === 'Manager' ? (
                    <Manager />
                  ) : page === 'Runs' ? (
                    <>
                      <QueueInfo />
                      <Runs />
                    </>
                  ) : (
                    <Page />
                  )}
                </div>
              </main>
            </div>
          )}
          {modal &&
            (modal.type === 'Updates' && root.release ? (
              <Updates />
            ) : modal.type === 'Search' || modal.type === 'Notifications' ? (
              <Search notifications={modal.type === 'Notifications'} />
            ) : (
              <Popup key={modal.type + (modal.value?.id ?? modal.value)} />
            ))}
          {!modal && toast && (
            <div className={'toast ' + (toast.error ? 'warning' : '')}>{toast.text}</div>
          )}
        </React.Suspense>
      </Context.Provider>
    </IconContext.Provider>
  )
}
const Guide = React.lazy(() => import('./Guide'))
const docs = location.pathname === '/docs' || location.pathname.startsWith('/docs/')
createRoot(document.getElementById('root')).render(
  /^\/pair\/?$/.test(location.pathname) ? (
    <PairOwner />
  ) : docs ? (
    <React.Suspense fallback={<p>Loading guide…</p>}>
      <Guide />
    </React.Suspense>
  ) : (
    <App />
  ),
)
