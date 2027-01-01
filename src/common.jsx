import React, { createContext, useContext, useEffect, useRef } from 'react'
import {
  X,
  SpinnerGap,
  CheckCircle,
  XCircle,
  PauseCircle,
  Hourglass,
  LockSimple,
  MinusCircle,
  Tray,
  FileText,
  Code,
  Scan,
  RocketLaunch,
  GithubLogo,
  Terminal,
  Clock,
  Plugs,
  Flask,
  CaretDown,
} from '@phosphor-icons/react'
export const Context = createContext()
export const useApp = () => useContext(Context)

export const icons = [Tray, FileText, Code, Scan, RocketLaunch]
export async function api(path, body, method = body ? 'POST' : 'GET') {
  const multipart = body instanceof FormData
  const res = await fetch('/api/' + path, {
    method,
    body: multipart ? body : body ? JSON.stringify(body) : undefined,
    headers: multipart ? { 'X-Foundry': '1' } : { 'Content-Type': 'application/json', 'X-Foundry': '1' },
  })
  if (res.status === 401) window.dispatchEvent(new Event('signin'))
  if (!res.ok)
    throw Error(
      (await res.json().catch(() => ({}))).error || 'Request failed. Check the server and try again.',
    )
  return res.headers.get('content-type')?.includes('json') ? res.json() : res.text()
}
export function money(x) {
  return x == null
    ? '—'
    : new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: x > 0 && x < 0.01 ? 4 : 2,
      }).format(x)
}
export function ago(t) {
  const m = Math.floor((Date.now() - t) / 60000)
  return m < 1
    ? 'Just now'
    : m < 60
      ? m + 'm ago'
      : m < 1440
        ? Math.floor(m / 60) + 'h ago'
        : Math.floor(m / 1440) + 'd ago'
}
export function duration(r) {
  const s = Math.floor((r.elapsed + (r.started ? Date.now() - r.started : 0)) / 1000)
  return s >= 3600
    ? Math.floor(s / 3600) + 'h ' + Math.floor((s % 3600) / 60) + 'm'
    : (s > 59 ? Math.floor(s / 60) + 'm ' : '') + (s % 60) + 's'
}
export const statusIcons = {
  Running: SpinnerGap,
  Waiting: PauseCircle,
  Completed: CheckCircle,
  Failed: XCircle,
  Queued: Hourglass,
  Blocked: LockSimple,
  Cancelled: MinusCircle,
}
export function Status({ s, questions, hold }) {
  const Icon = statusIcons[s]
  return (
    <span className={'status ' + s}>
      <Icon
        className={s === 'Running' ? 'spin' : ''}
        size={14}
        weight={s === 'Running' ? 'bold' : 'fill'}
      />
      {questions ? 'Needs answers' : s === 'Waiting' ? hold || 'Needs approval' : s}
    </span>
  )
}
export function Source({ s }) {
  const Icon = {
    GitHub: GithubLogo,
    Manual: Terminal,
    Schedule: Clock,
    Webhook: Plugs,
    Benchmark: Flask,
  }[s]
  return (
    <span className={'source ' + s} title={s} aria-label={s}>
      {Icon ? (
        <Icon size={19} weight={s === 'GitHub' ? 'fill' : 'regular'} />
      ) : s === 'Slack' ? (
        <span className="slack">
          {[0, 1, 2, 3].map((i) => (
            <i key={i} />
          ))}
        </span>
      ) : (
        <i />
      )}
    </span>
  )
}
export function Empty({ children }) {
  return <div className="empty">{children}</div>
}
export function Select({ value, onChange, children, label, icon: Icon, disabled }) {
  return (
    <span className="select">
      {Icon && <Icon size={16} />}
      <select
        aria-label={label}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {children}
      </select>
      <CaretDown size={13} />
    </span>
  )
}
export function Modal({ children, title, wide, drawer, tools, locked = false }) {
  const { close, toast } = useApp()
  const ref = useRef()
  useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      aria-label={title}
      className={drawer ? 'drawer' : wide ? 'wide' : ''}
      ref={ref}
      onCancel={locked ? (e) => e.preventDefault() : close}
      onClick={(e) => {
        if (!locked && e.target === ref.current) {
          let b = e.target.getBoundingClientRect()
          if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
            close()
        }
      }}
    >
      <header>
        <h2>{title}</h2>
        {tools}
        <button aria-label="Close" className="icon" onClick={close} disabled={locked}>
          <X />
        </button>
      </header>
      <div className="body">
        {' '}
        {toast && <div className={toast.error ? 'warning' : 'notice'}>{toast.text}</div>}
        {children}
      </div>
    </dialog>
  )
}
export function Submit({ children = 'Save changes', disabled = false }) {
  const { busy, close } = useApp()
  return (
    <footer>
      <button type="button" className="btn" onClick={close}>
        Cancel
      </button>
      <button className="btn primary" disabled={busy || disabled}>
        {busy ? 'Working…' : children}
      </button>
    </footer>
  )
}
export function Toggle({ value, set, children, disabled }) {
  return (
    <label className="toggle">
      <input
        type="checkbox"
        checked={value}
        onChange={(e) => set(e.target.checked)}
        disabled={disabled}
      />
      <span />
      {children}
    </label>
  )
}
export function Form({ children, submit }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      {children}
    </form>
  )
}
