import { verificationEnvironments, environmentFor } from './groups.js'
import { LivePreview } from './LivePreview'
import { canSchedule } from './delivery'
import React, { useState, useEffect, useRef } from 'react'
import {
  ArrowUpRight,
  Browser,
  Camera,
  Play,
  Stop,
  CheckCircle,
  XCircle,
  MinusCircle,
} from '@phosphor-icons/react'
import { api, useApp, Toggle, Select } from './common'
import { groups } from './groups'
import { checklist } from './checklist'
import './preview.css'

export const defaultCheck = { path: '/', steps: '', mobile: false, video: false }
function Widths({ value, set }) {
  const [draft, edit] = useState('')
  const list = value.widths || []
  const w = Number(draft)
  const valid = Number.isInteger(w) && w >= 320 && w <= 1920 && !list.includes(w) && list.length < 25
  const add = () => {
    if (valid) {
      set({ ...value, widths: [...list, w].sort((a, b) => a - b) })
      edit('')
    }
  }
  return (
    <div>
      <div className="widthChips">
        <input
          aria-label="Additional width in pixels"
          type="number"
          min="320"
          max="1920"
          placeholder="Width in px"
          value={draft}
          onChange={(e) => edit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
        />
        <button className="btn" type="button" disabled={!valid} onClick={add}>
          Add width
        </button>
        {list.map((n) => (
          <button
            type="button"
            key={n}
            aria-label={'Remove ' + n + 'px'}
            onClick={() => set({ ...value, widths: list.filter((x) => x !== n) })}
          >
            {n}px ×
          </button>
        ))}
      </div>
      <p>
        Optional widths from 320 to 1920 px. Each check captures up to 32 sizes, including standard
        widths and CSS breakpoints.
      </p>
    </div>
  )
}
export function CheckFields({ value, set, requireLayout = false }) {
  return (
    <div className="checkFields">
      <label>
        Start path
        <input
          value={value.path}
          onChange={(e) => set({ ...value, path: e.target.value })}
          placeholder="/"
          maxLength={512}
        />
      </label>
      <label>
        Browser steps (optional)
        <textarea
          rows={Math.min(10, Math.max(3, value.steps.split('\n').length))}
          value={value.steps}
          maxLength={1500}
          onChange={(e) => set({ ...value, steps: e.target.value })}
          placeholder={'click Sign in\nexpect Password'}
        />
      </label>
      <p>
        Up to 24 lines. Use <code>click Sign in</code>, <code>click-css #submit</code>,{' '}
        <code>fill #title = Example</code>, <code>expect</code> for partial text, <code>exact</code> for
        full text or <code>reload</code>. Try <code>press Escape</code>, <code>focused Settings</code>{' '}
        and <code>fit</code> for keyboard and layout checks. Steps and media are saved. Use{' '}
        <code>{'{{testEmail}}'}</code> and <code>{'{{testPassword}}'}</code> for disposable accounts.
      </p>
      <Toggle
        value={requireLayout || !!value.responsive}
        disabled={requireLayout}
        set={(responsive) =>
          set({ ...value, responsive, widths: responsive ? value.widths : undefined })
        }
      >
        Check layout at CSS breakpoints and standard widths
        {requireLayout ? ' · Required by Run settings' : ''}
      </Toggle>
      {(requireLayout || value.responsive) && <Widths value={value} set={set} />}
      <p>
        End on the screen you want to measure. Use <code>select #stage = Negotiation</code> for a
        dropdown. Checks document and dialog overflow and the selected label on native dropdowns. To
        simulate one failed save, put <code>fail-next PATCH /api/items/</code> before the save action and
        assert the result.
      </p>
      <Toggle value={value.mobile} set={(mobile) => set({ ...value, mobile })}>
        Mobile width · 390 px
      </Toggle>
      <Toggle value={value.video} set={(video) => set({ ...value, video })}>
        Include video with screenshot
      </Toggle>
    </div>
  )
}
function ScheduledChecks({ run, refresh }) {
  const { f, root, perform, busy } = useApp()
  const steps = groups(run).flat()
  const agents = run.config.agents
  const [step, choose] = useState(
    () =>
      steps.find((i) => agents[i].stage === 'Verify') ?? steps.find((i) => agents[i].gate) ?? steps[0],
  )
  const [check, edit] = useState(() => agents[step].visual || defaultCheck)
  const planned = steps.filter((i) => agents[i].visual)
  const admin = root.actor.role === 'admin'
  if (!planned.length && !admin) return null
  function save() {
    perform(
      () =>
        api(f.id + '/runs/' + run.id, { action: 'visual-check', step, check, expected: run.updated }),
      refresh,
    )
  }
  return (
    <section className="entry runPreview" aria-label="Scheduled visual checks">
      <h3>
        <Camera size={18} /> Visual verification
      </h3>
      {planned.map((i) => {
        const a = agents[i]
        return (
          <details key={i}>
            <summary>
              {a.name} · {a.stage} · {a.visual.video ? 'Screenshot + video' : 'Screenshot'}
            </summary>
            <pre>{a.visual.path + '\n' + a.visual.steps}</pre>
          </details>
        )
      })}
      {admin && (
        <details>
          <summary>{planned.length ? 'Edit checks for this run' : 'Add a check for this run'}</summary>
          <p>Only this run changes. Failed checks stop the stage before approval.</p>
          <div className="checkFields">
            <Select
              label="Visual check stage"
              value={step}
              onChange={(v) => {
                choose(Number(v))
                edit(agents[v].visual || defaultCheck)
              }}
            >
              {steps.map((i) => (
                <option value={i} key={i}>
                  {agents[i].name} · {agents[i].stage}
                </option>
              ))}
            </Select>
            <CheckFields value={check} set={edit} />
            <button
              type="button"
              className="btn"
              disabled={
                busy || !check.path || JSON.stringify(check) === JSON.stringify(agents[step].visual)
              }
              onClick={save}
            >
              Save check for this run
            </button>
          </div>
        </details>
      )}
    </section>
  )
}
function Timings({ times }) {
  if (!times) return null
  return (
    <p className="small">
      Setup &amp; files {times.startup} ms · App ready {times.app} ms
      {times.browser != null && ' · Browser & recording ' + times.browser + ' ms'}
    </p>
  )
}
function Recording({ url }) {
  const retries = useRef(0)
  const [failed, setFailed] = useState(false)
  if (failed)
    return <p role="alert">This browser couldn’t play the recording. Download the video to review it.</p>
  return (
    <video
      autoPlay
      muted
      playsInline
      controls
      src={url}
      aria-label="Browser verification recording"
      onError={({ currentTarget: player }) => {
        // Chromium can fail to initialize a new decoder when switching clips.
        // Reload the same in-memory blob only at startup. Never repeat the check.
        if (player.error?.code === 3 && player.currentTime === 0 && retries.current < 2) {
          retries.current++
          player.load()
        } else setFailed(true)
      }}
    />
  )
}
export function Media({ path, video, alt }) {
  const [url, set] = useState('')
  useEffect(() => {
    let alive = true,
      src
    fetch('/api/' + path, { headers: { 'X-Foundry': '1' } })
      .then((res) => {
        if (!res.ok) throw Error()
        return res.blob()
      })
      .then((blob) => {
        if (alive) {
          src = URL.createObjectURL(blob)
          set(src)
        }
      })
      .catch(() => {
        if (alive) set('failed')
      })
    return () => {
      alive = false
      if (src) URL.revokeObjectURL(src)
    }
  }, [path])
  if (!url || url === 'failed') return <p>{url ? 'Evidence unavailable' : 'Loading evidence…'}</p>
  return (
    <>
      {video ? (
        <Recording key={url} url={url} />
      ) : (
        <a href={url} target="_blank" rel="noopener noreferrer">
          <img src={url} alt={alt || 'Browser screenshot from this run'} />
        </a>
      )}
      <a href={url} className="link" download={path.split('/').at(-1)}>
        Download {video ? 'video' : 'screenshot'}
      </a>
    </>
  )
}
function VerificationSteps({ item }) {
  const rows = checklist(item)
  const [expanded, setExpanded] = useState(false)
  if (!rows.length) return <p>Page capture only. No browser steps were specified.</p>
  const passed = rows.filter((r) => r.state === 'Passed').length
  const failure = rows.findIndex((r) => r.state === 'Failed')
  const compact = rows.length > 5
  const start =
    expanded || !compact
      ? 0
      : failure < 0
        ? rows.length - 3
        : Math.max(0, Math.min(failure - 1, rows.length - 3))
  const list = expanded || !compact ? rows : rows.slice(start, start + 3)
  return (
    <section className="verificationSteps" aria-label="Verification checklist">
      <div className="between">
        <strong>
          {rows.some((r) => r.state === 'Unknown')
            ? 'Steps unconfirmed'
            : passed + ' of ' + rows.length + ' steps passed'}
        </strong>
        {compact && (
          <button
            type="button"
            className="link"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? 'Show fewer' : 'Show all steps'}
          </button>
        )}
      </div>
      <ol start={start + 1}>
        {list.map(({ label, state }, i) => {
          const Icon = state === 'Passed' ? CheckCircle : state === 'Failed' ? XCircle : MinusCircle
          return (
            <li key={start + i} data-state={state}>
              <Icon size={16} weight="fill" aria-hidden="true" />
              <span>
                {start + i + 1}. {label}
              </span>
              <small>{state}</small>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
export function Evidence({ path, item, stale }) {
  const { displayName } = useApp()
  const [video, set] = useState(false)
  const [width, choose] = useState()
  const selected = item.widths?.find((w) => w.width === width && w.frame)
  const suffix = video ? '.webm' : (selected ? '-' + width : '') + '.png'
  return (
    <div className="runEvidence">
      <div className="between">
        <strong>
          {item.stage === 'Manual review' ? displayName(item.by) : item.by} · {item.stage}
          {' · ' + verificationEnvironments[item.environment || 'runner']}
        </strong>
        {item.plan.video && (
          <button type="button" className="link" onClick={() => set(!video)}>
            {video ? (
              <>
                <Camera /> Screenshot
              </>
            ) : (
              <>
                <Play weight="fill" /> Play video
              </>
            )}
          </button>
        )}
      </div>
      <Media key={item.id + suffix} path={path + '/' + item.id + suffix} video={video} />
      {stale && <p role="alert">From an earlier or separate stage snapshot</p>}
      <Timings times={item.timings} />
      {!!item.widths?.length && (
        <details open={!!item.error}>
          <summary>
            Responsive layout · {item.widths.filter((w) => !w.problem).length} of {item.widths.length}{' '}
            widths passed
          </summary>
          <div className="widthChips">
            {item.widths.some((w) => w.frame) && (
              <button
                type="button"
                aria-pressed={!video && !selected}
                onClick={() => {
                  set(false)
                  choose(undefined)
                }}
              >
                Final
              </button>
            )}
            {item.widths.map((w) =>
              w.frame ? (
                <button
                  key={w.width}
                  type="button"
                  aria-pressed={!video && width === w.width}
                  title={w.problem || 'Passed'}
                  data-failed={!!w.problem}
                  onClick={() => {
                    set(false)
                    choose(w.width)
                  }}
                >
                  {w.width}px{w.problem ? ' !' : ''}
                </button>
              ) : (
                <span key={w.width}>
                  {w.width}px · {w.problem || 'Passed'}
                </span>
              ),
            )}
          </div>
          {selected && !video && (
            <p aria-live="polite">
              {width}px · {selected.problem || 'Passed'}
            </p>
          )}
          {!!item.omitted && <p>{item.omitted} additional CSS samples skipped at the 32-width limit.</p>}
        </details>
      )}
      {item.error && (
        <p role="alert">
          {item.failure === 'timeout'
            ? 'Timeout · '
            : item.failure === 'preview'
              ? 'Preview error · '
              : ''}
          {item.error}
        </p>
      )}
      {item.faults?.map((f) => (
        <p key={f.step}>
          Step {f.step} · Simulated {f.method} failure · HTTP {f.status}
        </p>
      ))}
      <VerificationSteps item={item} />
      <details>
        <summary>
          Check details · {item.plan.mobile ? 'Mobile' : 'Desktop'} ·{' '}
          {new Date(item.at).toLocaleString()}
        </summary>
        <pre>{item.plan.path + '\n' + item.plan.steps}</pre>
        <p>Git tree · {item.tree.slice(0, 10)}</p>
      </details>
    </div>
  )
}
export function Preview({ run, refresh, full }) {
  const { root, f, filters, setFilters } = useApp()
  const runPath = f.id + '/runs/' + run.id
  const path = runPath + '/preview'
  const [remote, show] = useState(null)
  const [session, setSession] = useState({})
  const [error, fail] = useState('')
  const [retryAction, retry] = useState('')
  const [busy, loading] = useState('')
  const [plan, setPlan] = useState(defaultCheck)
  const [selected, select] = useState('')
  const items = run.evidence || []
  const item = items.find((i) => i.id === selected) || items.at(-1)
  const operator = root.actor.role !== 'viewer'
  const native = root.nativePreview
  const setup = native?.enabled ? native.problem : root.nativeServer || (native && !native.docker)
  const stable = operator && run.base && !['Running', 'Queued'].includes(run.status)
  const canStart = !setup && stable
  const target = run.config
    ? environmentFor(run.config, run.config.agents[run.step])
    : run.verificationEnvironment || 'runner'
  useEffect(() => {
    if (!canStart) return
    let live = true
    api(path)
      .then((s) => {
        if (live) setSession(s)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [path, canStart, run.updated])
  useEffect(() => {
    if (!session.expires) return
    const t = setTimeout(() => setSession({}), Math.max(0, session.expires - Date.now()))
    return () => clearTimeout(t)
  }, [session.expires])
  if (full && filters.live)
    return (
      <LivePreview
        key={filters.live}
        run={run}
        runPath={runPath}
        linkedTree={filters.live}
        unavailable={
          !operator
            ? 'Only operators and admins can start previews.'
            : !stable
              ? 'Wait for a paused or finished run with a checkout.'
              : setup
                ? 'Check Settings → Previews on the runner before starting a preview.'
                : ''
        }
        onClose={() => setFilters({})}
      />
    )
  if (run.config && canSchedule(run))
    return <ScheduledChecks key={run.updated} run={run} refresh={refresh} />
  if (!stable && !item) return null
  async function act(action) {
    fail('')
    loading(action)
    try {
      const s = await api(path, { action, expected: run.updated, check: plan })
      setSession(s)
      if (action === 'capture') {
        select('')
        refresh()
      }
    } catch (e) {
      retry(action)
      fail(e.message)
    } finally {
      loading('')
    }
  }
  const live = session.url && (!run.previewTree || run.previewTree === session.tree)
  const direct = live ? (
    <a className="btn primary" target="_blank" rel="noopener noreferrer" href={session.url}>
      Open direct link <ArrowUpRight />
    </a>
  ) : (
    <button type="button" className="btn" disabled={!!busy} onClick={() => act('start')}>
      <Play />
      {busy === 'start' ? 'Starting…' : 'Start direct preview'}
    </button>
  )
  const status = live && (
    <>
      <div className="between">
        <p>
          Live until {new Date(session.expires).toLocaleTimeString()} · {session.tree.slice(0, 8)}
        </p>
        <button type="button" className="link" disabled={!!busy} onClick={() => act('stop')}>
          <Stop /> Stop
        </button>
      </div>
      <Timings times={session.timings} />
    </>
  )
  return (
    <section className="entry runPreview" aria-label="Run preview">
      <div className="between">
        <h3>
          <Browser size={18} /> Run preview
        </h3>
        {canStart && (
          <button
            type="button"
            className="btn primary"
            disabled={!!busy}
            onClick={() => show({ path, expected: run.updated })}
          >
            <Play /> Live preview
          </button>
        )}
      </div>
      {stable && setup && (
        <p>
          {native?.problem ||
            'Enable native previews and tests in Settings → Previews to try this run without Docker.'}
        </p>
      )}
      {canStart && (
        <>
          {remote?.path === path && (
            <LivePreview
              run={run}
              runPath={runPath}
              expected={remote.expected}
              onClose={() => show(null)}
            />
          )}
          <p>
            Opens in this dashboard · 15 minutes · {native?.enabled ? 'Native Linux' : 'Docker'}
            {session.framework && ' · ' + session.framework}
          </p>
          <details className="directPreview">
            <summary>Advanced · Direct access{live && ' · Running'}</summary>
            <p>
              For a browser on the runner itself. On a VPS, use Live preview above or forward the port
              from your computer over SSH before opening this link.
            </p>
            {live && (
              <pre>
                ssh -N -L 127.0.0.1:{new URL(session.url).port}:127.0.0.1:{new URL(session.url).port}{' '}
                USER@YOUR_VPS
              </pre>
            )}
            {direct}
            {status}
          </details>
        </>
      )}
      {(canStart || (stable && target !== 'runner')) && (
        <details>
          <summary>
            <Camera /> Visual check
          </summary>
          <p>
            Runs in a fresh copy on {verificationEnvironments[target]}. Your interactive preview and
            approval stay unchanged.
            {target === 'mola-cloud' &&
              ' Sends the staged snapshot to Mola Cloud and uses account quota.'}
          </p>
          {item && (
            <button type="button" className="link" onClick={() => setPlan(item.plan)}>
              Reuse these browser steps
            </button>
          )}
          <CheckFields value={plan} set={setPlan} />
          <button
            type="button"
            className="btn"
            disabled={!!busy || !plan.path}
            onClick={() => act('capture')}
          >
            {busy === 'capture' ? 'Checking…' : 'Capture evidence'}
          </button>
        </details>
      )}
      {busy === 'capture' && <p role="status">Running browser steps in Chromium…</p>}
      {error && (
        <p role="alert">
          {error}{' '}
          {retryAction && (
            <button type="button" className="link" disabled={!!busy} onClick={() => act(retryAction)}>
              Retry {retryAction === 'capture' ? 'check' : 'preview'}
            </button>
          )}
        </p>
      )}
      {items.length > 1 && (
        <Select label="Visual evidence" value={item.id} onChange={select}>
          {items
            .slice()
            .reverse()
            .map((e) => (
              <option key={e.id} value={e.id}>
                {e.stage} · {e.plan.mobile ? 'Phone' : 'Desktop'} · {new Date(e.at).toLocaleString()}
              </option>
            ))}
        </Select>
      )}
      {item && (
        <Evidence
          key={item.id}
          item={item}
          path={path}
          stale={run.previewTree && run.previewTree !== item.tree}
        />
      )}
    </section>
  )
}
