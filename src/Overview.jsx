import { needsApproval, needsPr } from './delivery'
import { together } from './groups'
import React, { useState } from 'react'
import {
  PlayCircle,
  GitPullRequest,
  CheckCircle,
  CurrencyDollar,
  ArrowUpRight,
  ArrowDownRight,
  CalendarBlank,
  ArrowRight,
  CaretRight,
  MagnifyingGlass,
  Plus,
} from '@phosphor-icons/react'
import {
  useApp,
  duration,
  ago,
  money,
  Status,
  Source,
  icons,
  Select,
  Empty,
  statusIcons,
} from './common'
import { Machine, shades } from './Machines'
import AgentAvatar from './AgentAvatar'
import { BuildGuide } from './BuildGuide'
const day = 86400000
export function Range() {
  const { days, setDays } = useApp()
  return (
    <Select value={days} onChange={(v) => setDays(+v)} label="Date range" icon={CalendarBlank}>
      {[1, 7, 30, 90].map((d) => (
        <option key={d} value={d}>
          {d === 1 ? 'Last 24 hours' : 'Last ' + d + ' days'}
        </option>
      ))}
    </Select>
  )
}
export function NewRun() {
  const { open } = useApp()
  return (
    <button className="btn primary" onClick={() => open('New run')}>
      <Plus weight="bold" size={16} />
      New run
    </button>
  )
}
function Chart({ values, id, large }) {
  const [hover, set] = useState(-1)
  const min = Math.min(...values),
    max = Math.max(...values)
  const w = large ? 800 : 116,
    h = large ? 145 : 42
  const pts = values.map((v, i) => [
    (i * w) / (values.length - 1),
    max === min ? h * 0.68 : h - 4 - ((v - min) / (max - min)) * (h - 9),
  ])
  let path = 'M' + pts[0]
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pts[i],
      prev = pts[i - 1]
    const dx = (x - prev[0]) * 0.34
    path += ' C' + (prev[0] + dx) + ',' + prev[1] + ' ' + (x - dx) + ',' + y + ' ' + x + ',' + y
  }
  return (
    <div
      className={large ? 'chart big' : 'chart'}
      onMouseMove={(e) => {
        const b = e.currentTarget.getBoundingClientRect()
        set(
          Math.max(
            0,
            Math.min(
              values.length - 1,
              Math.round(((e.clientX - b.left) / b.width) * (values.length - 1)),
            ),
          ),
        )
      }}
      onMouseLeave={() => set(-1)}
    >
      <svg viewBox={'0 0 ' + w + ' ' + (h + 6)} preserveAspectRatio="none">
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".28" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={path + ' L' + w + ',' + (h + 6) + ' L0,' + (h + 6) + 'Z'} fill={'url(#' + id + ')'} />
        <path
          d={path}
          stroke="currentColor"
          strokeWidth={large ? 2.3 : 1.65}
          fill="none"
          vectorEffect="non-scaling-stroke"
        />
        {hover >= 0 && (
          <circle cx={pts[hover][0]} cy={pts[hover][1]} r={large ? 4 : 2.5} fill="currentColor" />
        )}
      </svg>
      {hover >= 0 && (
        <span className="tip" style={{ left: (hover * 100) / (values.length - 1) + '%' }}>
          {+values[hover].toFixed(2)}
        </span>
      )}
    </div>
  )
}
const incomplete = (rows) => rows.some((r) => r.costPartial || (r.tokens > 0 && r.cost == null))
function stats(rows) {
  const completed = rows.filter((r) => r.status === 'Completed').length
  const prs = rows.filter((r) => r.pr).length,
    cost = rows.reduce((n, r) => n + (r.cost || 0), 0)
  const resolved = completed + rows.filter((r) => r.status === 'Failed').length
  return [
    rows.length,
    prs,
    resolved ? (100 * completed) / resolved : null,
    prs && !incomplete(rows) && priced.length > 0 ? cost / prs : null,
    cost,
    rows.reduce((a, r) => a + r.elapsed, 0),
  ]
}
const names = ['Total runs', 'PRs opened', 'Success rate', 'Est. cost per PR']
const colors = ['var(--lime)', 'var(--purple)', 'var(--blue)', 'var(--amber)']
export function Metrics({ expanded }) {
  const { f, days, go, metric, setMetric } = useApp()
  const span = days * day,
    now = Date.now()
  const rows = f.runs.filter((r) => now - r.created < span)
  const past = f.runs.filter((r) => now - r.created >= span && now - r.created < 2 * span)
  const priced = rows.filter((r) => r.cost != null)
  const totals = stats(rows),
    prev = stats(past)
  const count = days === 7 ? 21 : days === 1 ? 24 : days === 30 ? 30 : 45
  const groups = Array.from({ length: count }, (_, i) =>
    stats(rows.filter((r) => Math.floor(((now - r.created) * count) / span) === count - 1 - i)),
  )
  const display = (v, i) =>
    v == null ? '—' : i === 3 ? money(v) : i === 2 ? v.toFixed(1) + '%' : v.toLocaleString()
  function points(i) {
    return groups.map((g, k) => g[i] ?? (k ? groups[k - 1][i] : 0) ?? 0)
  }
  return (
    <>
      <div className="metrics">
        {names.map((title, i) => {
          const Icon = [PlayCircle, GitPullRequest, CheckCircle, CurrencyDollar][i]
          const change = prev[i] && totals[i] != null ? ((totals[i] - prev[i]) * 100) / prev[i] : 0
          const Arrow = change >= 0 ? ArrowUpRight : ArrowDownRight
          return (
            <button
              key={title}
              className={'metric panel ' + (expanded && metric === i ? 'selected' : '')}
              onClick={() => {
                setMetric(i)
                if (!expanded) go('Metrics')
              }}
            >
              <div className="flex">
                <Icon size={17} />
                {title}
              </div>
              <strong>{display(totals[i], i)}</strong>
              <div className="delta">
                {prev[i] && totals[i] != null ? (
                  <>
                    <span className={change * (i === 3 ? -1 : 1) >= 0 ? 'up' : 'down'}>
                      <Arrow weight="bold" size={14} />
                      {Math.abs(change).toFixed(1)}%
                    </span>
                    <span>vs prior</span>
                  </>
                ) : (
                  <span>No comparison</span>
                )}
              </div>
              <span style={{ color: colors[i] }}>
                <Chart id={'spark' + i} values={points(i)} />
              </span>
            </button>
          )
        })}
      </div>
      {expanded && (
        <>
          <section className="panel pad">
            <div className="between">
              <h2>{names[metric]}</h2>
              <b>{display(totals[metric], metric)}</b>
            </div>
            <p>
              {
                [
                  'All runs created in this period, including queued and blocked runs.',
                  'Pull requests linked to runs created in this period.',
                  `${rows.filter((r) => r.status === 'Completed').length} completed · ${rows.filter((r) => r.status === 'Failed').length} failed. Only these two outcomes count toward success rate.`,
                  'Estimated model cost divided by pull requests opened. Hidden if any usage is unpriced.',
                ][metric]
              }{' '}
              Each point covers {(24 * days) / count} hours.
            </p>
            <div style={{ color: colors[metric] }}>
              <Chart large values={points(metric)} id="largeChart" />
            </div>
            <div className="between small">
              <span>{new Date(now - span).toLocaleDateString()}</span>
              <span>Now</span>
            </div>
          </section>
          <section className="panel pad stats">
            <div>
              {incomplete(rows) && priced.length > 0 ? 'Partial estimate' : 'Estimated cost'}
              <b>{priced.length ? money(totals[4]) : 'Unpriced'}</b>
            </div>
            <div>
              Agent hours<b>{(totals[5] / 3600000).toFixed(1)}</b>
            </div>
            <div>
              Tokens
              <b>{rows.reduce((a, r) => a + r.tokens, 0).toLocaleString()}</b>
            </div>
          </section>
          {priced.length > 0 ? (
            <Table
              rows={priced.sort((a, b) => b.cost - a.cost).slice(0, 10)}
              title="Most expensive runs"
            />
          ) : rows.length > 0 ? (
            <section className="panel pad">
              <h2>Run costs</h2>
              <p>
                No cost estimates are available for this period. Open a run to see its reported token
                usage.
              </p>
            </section>
          ) : null}
        </>
      )}
    </>
  )
}
export function Pipeline({ edit = false }) {
  const { f, go, open, building } = useApp()
  return (
    <section className="panel pipeline">
      <div className="between">
        <div className="flex">
          <h2>Factory pipeline</h2>
          <span className="live">
            <i />
            {building ? 'Setup' : 'Live'}
          </span>
        </div>
        {!edit && (
          <button className="link" onClick={() => go('Blueprint')}>
            View blueprint <ArrowUpRight weight="bold" size={14} />
          </button>
        )}
      </div>
      <div className="line">
        {f.config.agents.map(({ stage: s }, i) => {
          const agent = f.config.agents[i]
          const active = f.runs.filter(
            (r) =>
              (r.stages || [r.stage]).includes(s) && ['Running', 'Waiting', 'Queued'].includes(r.status),
          )
          const status = active.every((r) => r.status === active[0].status)
            ? active[0]?.status.toLowerCase()
            : 'active'
          const assignments = active.map((r) => {
            const name = r.agentNames?.[r.stages.indexOf(s)]
            return ['Run #' + r.number, name, r.status].filter(Boolean).join(' · ')
          })
          return (
            <button
              className={'machine ' + (!agent.enabled ? 'off' : '')}
              key={s}
              style={{ '--shade': shades[i % 5], '--slot': Math.min(i, 8) }}
              onClick={() => (edit ? open('Agent', i) : go('Runs', { stage: s, status: 'Active' }))}
            >
              <span className="art">
                <Machine i={i % 5} />
              </span>
              <b>{s}</b>
              <span className="operator" title={agent.name}>
                <AgentAvatar name={agent.name} size={18} />
                <span className="clip">{agent.name}</span>
              </span>
              {!edit && (
                <small title={assignments.join('\n')}>
                  {!agent.enabled ? (
                    'Disabled'
                  ) : (
                    <>
                      <i />
                      {active.length ? active.length + ' ' + status : 'Idle'}
                    </>
                  )}
                </small>
              )}
              {i < f.config.agents.length - 1 && (
                <span className={together(f.config.agents, i + 1) ? 'connector together' : 'connector'}>
                  {together(f.config.agents, i + 1) ? (
                    <strong title="Run in parallel">∥</strong>
                  ) : (
                    <CaretRight size={13} weight="bold" />
                  )}
                </span>
              )}
            </button>
          )
        })}
      </div>
      {edit && building && <BuildGuide />}
    </section>
  )
}
export function Table({ rows, title, recent }) {
  const { go, open } = useApp()
  const [limit, set] = useState(30)
  return (
    <section className="panel table">
      {title && (
        <div className="between">
          <h2>{title}</h2>
          {recent && (
            <button className="link" onClick={() => go('Runs')}>
              View all runs <ArrowRight size={15} />
            </button>
          )}
        </div>
      )}
      <div className="runrow labels">
        <span>Task</span>
        <span>Status</span>
        <span>Stage</span>
        <span>Duration</span>
        <span>Est. cost</span>
        <span>Started</span>
        <span />
      </div>
      {rows.slice(0, limit).map((r) => {
        const Icon = icons[r.step % 5]
        const names = r.agentNames?.join(' + ')
        return (
          <button key={r.id} className="runrow" onClick={() => open('Run', r.id)}>
            <span className="task">
              <Source s={r.source} />
              <span>
                {r.title}
                {r.status === 'Blocked' && (
                  <small className="runNow">
                    Waiting for {r.blockers.map((b) => '#' + b.run).join(', ')}
                  </small>
                )}
                {r.status === 'Running' && (
                  <small className="runNow">
                    {r.stages?.join(' + ') || r.stage} · {r.latest || 'In progress'}
                  </small>
                )}
              </span>
            </span>
            <span>
              <Status questions={r.questions?.length} s={needsPr(r) ? 'Waiting' : r.status} />
            </span>
            <span className="stage" title={names}>
              {r.agentNames?.length === 1 ? (
                <AgentAvatar name={names} size={20} />
              ) : (
                <Icon color={shades[r.step % 5]} size={16} />
              )}
              <span className="clip">
                {needsPr(r)
                  ? 'PR #' + r.pr.split('/').at(-1)
                  : r.stages?.length > 1
                    ? r.stages.length + ' parallel'
                    : r.stage}
                {names && <small className="clip">{names}</small>}
              </span>
            </span>
            <span>{duration(r)}</span>
            <span title={r.costPartial ? 'Partial estimate. Some calls have no price.' : undefined}>
              {r.costPartial ? '≥ ' : ''}
              {money(r.cost)}
            </span>
            <span title={new Date(r.created).toLocaleString()}>{ago(r.created)}</span>
            <CaretRight size={14} />
          </button>
        )
      })}
      {!rows.length && <Empty>No matching runs yet.</Empty>}
      {rows.length > limit && (
        <button className="more" onClick={() => set(limit + 30)}>
          Show more runs
        </button>
      )}
    </section>
  )
}
export function Runs({ approval }) {
  const { filters, setFilters, f } = useApp()
  const { stage = '', status = '', q = '', source = '' } = filters
  const set = (v) => setFilters({ ...filters, ...v }, 'q' in v)
  const rows = f.runs.filter(
    (r) =>
      (!stage || (r.stages || [r.stage]).includes(stage)) &&
      (!source || r.source === source) &&
      (approval
        ? needsApproval(r)
        : !status ||
          (status === 'Active'
            ? ['Queued', 'Running', 'Waiting', 'Blocked'].includes(r.status)
            : r.status === status)) &&
      [r.title, r.number, r.source, r.pr, ...(r.agentNames || [])]
        .join(' ')
        .toLowerCase()
        .includes(q.toLowerCase()),
  )
  return (
    <>
      <div className="filters">
        <label className="search">
          <MagnifyingGlass />
          <input value={q} placeholder="Search runs…" onChange={(e) => set({ q: e.target.value })} />
        </label>
        {!approval && (
          <Select label="Status" value={status} onChange={(status) => set({ status })}>
            <option value="">All statuses</option>
            {['Active', ...Object.keys(statusIcons)].map((s) => (
              <option key={s} value={s}>
                {s === 'Waiting' ? 'Waiting for input' : s}
              </option>
            ))}
          </Select>
        )}
        <Select label="Stage" value={stage} onChange={(stage) => set({ stage })}>
          <option value="">All stages</option>
          {[
            ...new Set([
              ...f.config.agents.map((a) => a.stage),
              ...f.runs.flatMap((r) => r.stages || [r.stage]),
            ]),
          ].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
        <Select label="Source" value={source} onChange={(source) => set({ source })}>
          <option value="">All sources</option>
          {[...new Set(f.runs.map((r) => r.source))].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
        {Object.values(filters).some(Boolean) && (
          <button className="link" onClick={() => setFilters({})}>
            Reset
          </button>
        )}
      </div>
      <Table rows={rows} />
    </>
  )
}
