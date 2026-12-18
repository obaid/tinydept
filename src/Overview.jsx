import { deliveryStatus, needsApproval, needsPr, needsAttention, matchesRun } from './delivery'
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
export function Attention() {
  const { f, go } = useApp()
  const items = f.runs
    .filter(
      (r) =>
        needsAttention(r) &&
        !(
          r.status === 'Blocked' &&
          (!r.mergeWait || /to publish a linked PR|is awaiting merge/.test(r.mergeWait)) &&
          r.blockers?.every((b) => {
            const parent = f.runs.find((item) => item.id === b.id)
            return (
              parent &&
              !['Failed', 'Cancelled'].includes(parent.status) &&
              !parent.shipError &&
              b.until !== 'confirmed' &&
              !(b.until === 'merged' && parent.status === 'Completed' && !parent.pr && !parent.shipping)
            )
          })
        ),
    )
    .sort((a, b) => b.updated - a.updated)
  if (!items.length) return null
  return (
    <section className="panel attention">
      <div className="between">
        <h2>
          Needs your attention <small>{items.length}</small>
        </h2>
        <button className="link" onClick={() => go('Inbox')}>
          View inbox <ArrowRight />
        </button>
      </div>
      {items.slice(0, 3).map((r) => {
        const count = r.questions?.length
        const names = r.agentNames?.join(' + ')
        const [info, action] =
          r.status === 'Blocked'
            ? ['Waiting for ' + r.blockers.map((b) => '#' + b.run).join(', '), 'Check blockers']
            : count
              ? [count + (count === 1 ? ' question' : ' questions'), 'Answer']
              : r.shipError || r.status === 'Failed'
                ? ['Needs attention', 'Inspect']
                : needsPr(r)
                  ? ['PR #' + r.pr.split('/').at(-1), 'Review PR']
                  : r.intake
                    ? [r.proposal ? 'Follow-up request' : 'External request', 'Review intake']
                    : [(r.stages || [r.stage]).join(' + ') + ' approval', 'Review']
        return (
          <button key={r.id} className="attentionRow" onClick={() => go('Inbox', { thread: r.id })}>
            <AgentAvatar name={r.agentNames?.[0] || 'Factory'} size={32} />
            <span>
              <b title={r.title}>
                <span className="runId">#{r.number}</span> {r.title}
              </b>
              <small>
                {names && !r.intake ? names + ' · ' : ''}
                {info}
              </small>
            </span>
            <span>
              {action} <ArrowRight />
            </span>
          </button>
        )
      })}
    </section>
  )
}

function Chart({ values, id, large }) {
  const [hover, set] = useState(-1)
  const valid = values.filter((v) => v != null)
  if (!valid.length) return null
  const min = Math.min(...valid),
    max = Math.max(...valid)
  const w = large ? 800 : 116,
    h = large ? 145 : 42
  const pts = values.map((v, i) =>
    v == null
      ? null
      : [
          (i * w) / (values.length - 1),
          max === min ? h * 0.68 : h - 4 - ((v - min) / (max - min)) * (h - 9),
        ],
  )
  const segments = []
  pts.forEach((p, i) => {
    if (!p) return
    if (!pts[i - 1]) segments.push([])
    segments.at(-1).push(p)
  })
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
        {segments.map((points, i) => {
          const path = 'M' + points.join(' L')
          if (points.length === 1)
            return (
              <circle
                key={i}
                cx={points[0][0]}
                cy={points[0][1]}
                r={large ? 4 : 2}
                fill="currentColor"
              />
            )
          return (
            <g key={i}>
              <path
                d={
                  path +
                  ' L' +
                  points.at(-1)[0] +
                  ',' +
                  (h + 6) +
                  ' L' +
                  points[0][0] +
                  ',' +
                  (h + 6) +
                  'Z'
                }
                fill={'url(#' + id + ')'}
              />
              <path
                d={path}
                stroke="currentColor"
                strokeWidth={large ? 2.3 : 1.65}
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          )
        })}
        {pts[hover] && (
          <circle cx={pts[hover][0]} cy={pts[hover][1]} r={large ? 4 : 2.5} fill="currentColor" />
        )}
      </svg>
      {hover >= 0 && (
        <span className="tip" style={{ left: (hover * 100) / (values.length - 1) + '%' }}>
          {values[hover] == null ? 'No data' : +values[hover].toFixed(2)}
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
    prs && !incomplete(rows) && rows.some((r) => r.cost != null) ? cost / prs : null,
    cost,
    rows.reduce((a, r) => a + r.elapsed, 0),
  ]
}
const names = ['Total runs', 'PRs opened', 'Success rate', 'Est. cost per PR']
const colors = ['var(--lime)', 'var(--purple)', 'var(--blue)', 'var(--amber)']
export function Metrics({ expanded }) {
  const { f, days, go, fullRun, metric, setMetric } = useApp()
  const span = days * day,
    now = Date.now()
  const rows = f.runs.filter((r) => now - r.created < span)
  const past = f.runs.filter((r) => now - r.created >= span && now - r.created < 2 * span)
  const priced = rows.filter((r) => r.cost != null)
  const missing = rows.filter((r) => incomplete([r]))
  const totals = stats(rows),
    prev = stats(past)
  const count = days === 7 ? 21 : days === 1 ? 24 : days === 30 ? 30 : 45
  const groups = Array.from({ length: count }, (_, i) =>
    stats(rows.filter((r) => Math.floor(((now - r.created) * count) / span) === count - 1 - i)),
  )
  const display = (v, i) =>
    v == null ? '—' : i === 3 ? money(v) : i === 2 ? v.toFixed(1) + '%' : v.toLocaleString()
  function points(i) {
    return groups.map((g) => g[i])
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
                  <span>
                    {totals[i] != null
                      ? 'No comparison'
                      : i === 2
                        ? 'No results yet'
                        : !totals[1]
                          ? 'No PRs yet'
                          : 'Missing prices'}
                  </span>
                )}
              </div>
              <span style={{ color: colors[i] }}>
                {totals[i] != null && <Chart id={'spark' + i} values={points(i)} />}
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
              {totals[metric] != null && <>Each point covers {(24 * days) / count} hours.</>}
            </p>
            {totals[metric] == null ? (
              <div className="noMetric">
                {metric === 2
                  ? 'No completed or failed runs in this period.'
                  : !totals[1]
                    ? 'No pull requests opened in this period.'
                    : 'Cost per PR needs a price for every run with usage.'}
              </div>
            ) : (
              <>
                <div style={{ color: colors[metric] }}>
                  <Chart large values={points(metric)} id="largeChart" />
                </div>
                <div className="between small">
                  <span>{new Date(now - span).toLocaleDateString()}</span>
                  <span>Now</span>
                </div>
              </>
            )}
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
          {missing.length > 0 && (
            <section className="panel pad costGap">
              <h2>Cost coverage</h2>
              <p>
                {priced.length} of {rows.length} runs have a cost estimate. Usage without a price is
                excluded. Estimates are separate from subscription charges.
              </p>
              <div className="flex wrap">
                {missing.map((r) => (
                  <button key={r.id} className="btn" onClick={() => fullRun(r.id)}>
                    #{r.number} · {r.costPartial ? 'Partly priced' : 'Unpriced'} ·{' '}
                    {r.tokens.toLocaleString()} tokens <ArrowUpRight />
                  </button>
                ))}
              </div>
            </section>
          )}
          {priced.length > 0 ? (
            <Table
              rows={priced.sort((a, b) => b.cost - a.cost).slice(0, 10)}
              title={missing.length ? 'Runs with estimates' : 'Most expensive runs'}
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
  const lanes = []
  f.config.agents.forEach((agent, i) => {
    if (!together(f.config.agents, i)) lanes.push([])
    lanes.at(-1).push(i)
  })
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
      <div className="line flowMap">
        {lanes.map((lane, index) => (
          <div
            key={index}
            style={{ '--count': lane.length }}
            className={'flowColumn' + (lane.length > 1 ? ' branches' : '')}
          >
            {lane.length > 1 && <span className="forkLabel">Parallel</span>}
            <div className="branchGroup">
              {lane.map((i) => {
                const agent = f.config.agents[i],
                  s = agent.stage
                const active = f.runs.filter(
                  (r) =>
                    (r.stages || [r.stage]).includes(s) &&
                    ['Running', 'Waiting', 'Queued'].includes(r.status),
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
                    title={s + ' · ' + agent.name + (agent.gate ? ' · Approval required' : '')}
                    className={'machine ' + (!agent.enabled ? 'off' : '')}
                    key={s}
                    style={{ '--shade': shades[i % 5], '--slot': Math.min(i, 8) }}
                    onClick={() =>
                      edit ? open('Agent', i) : go('Runs', { stage: s, status: 'Active' })
                    }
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
                  </button>
                )
              })}
            </div>
            {index < lanes.length - 1 && (
              <span aria-hidden="true" className={'connector' + (lane.length > 1 ? ' together' : '')}>
                <CaretRight size={13} weight="bold" />
              </span>
            )}
            {lane.some((i) => f.config.agents[i].enabled && f.config.agents[i].gate) && (
              <span className="gateFlag">Approval</span>
            )}
          </div>
        ))}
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
        <span>Created</span>
        <span />
      </div>
      {rows.slice(0, limit).map((r) => {
        const Icon = icons[r.step % 5]
        const names = r.agentNames?.join(' + ')
        return (
          <button key={r.id} className="runrow" onClick={() => open('Run', r.id)}>
            <span className="task">
              <Source s={r.source} />
              <span className="runId">#{r.number}</span>
              <span title={r.title}>
                {r.title}
                {deliveryStatus(r) && r.status !== 'Running' && r.status !== 'Blocked' && (
                  <small className="runNow">
                    {deliveryStatus(r)}
                    {r.pr && ' · PR #' + r.pr.split('/').at(-1)}
                  </small>
                )}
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
              <Status questions={r.questions?.length} s={r.status} />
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
      matchesRun(r, q),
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
