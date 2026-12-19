import React, { useEffect, useRef, useState } from 'react'
import { Check, ArrowRight } from '@phosphor-icons/react'
import AgentAvatar from './AgentAvatar'
import { groups } from './groups'

// Every drawing shares the same 56 × 32 phosphor grid.
function Graphic({ step, active }) {
  if (step === 0)
    return (
      <>
        <g className="crtSmoke">
          <path d="M40 8h3v-3h3V3h5v2h-4v2h-3v2h-4z" />
          <path opacity=".55" d="M47 9h3V7h3v2h-2v2h-4z" />
        </g>
        <path d="M37 10h9v3h-9zm1 4h7v7h-7zM8 28V18h3v-2h3v-2h3v-2h3v6h3v-2h3v-2h3v-2h3v8h15v8z" />
        <path fill="#082115" d="M11 22h5v4h-5zm8 0h5v4h-5zm8 0h5v4h-5zm9 0h8v6h-8z" />
        <path className="crtLight" d="M12 23h3v2h-3zm8 0h3v2h-3zm8 0h3v2h-3z" />
        <path d="M4 29h47v1H4zM4 20h2v4H4zM49 24h3v2h-3z" />
      </>
    )
  if (step === 1)
    return (
      <g className="crtBob">
        <path d="M26 1h4v4h-4zm1 4h2v4h-2zM16 8h24v2h3v12h-3v3H16v-3h-3V10h3zm-7 5h3v7H9zm35 0h3v7h-3zM21 26h14v3H21z" />
        <path fill="#082115" d="M17 12h22v9H17z" />
        <path className="crtEyes" d="M21 14h3v5h-3zm11 0h3v5h-3z" />
      </g>
    )
  if (step === 2)
    return (
      <>
        <path d="M4 21h48v2h2v4h-2v2H4v-2H2v-4h2z" />
        {[5, 13, 21, 29, 37, 45].map((x) => (
          <rect key={x} x={x} y="23" width="5" height="4" fill="#082115" />
        ))}
        <g className="crtParcels">
          {[6, 22, 38].map((x) => (
            <g key={x} transform={'translate(' + x + ' 8)'}>
              <path d="M0 0h12v12H0z" />
              <path fill="#082115" d="M5 0h2v5H5zm-3 8h4v2H2z" />
            </g>
          ))}
        </g>
      </>
    )
  if (step === 3)
    return (
      <>
        <path d="M17 6h22v21H17zM11 9h5v2h-5zm0 6h5v2h-5zm0 6h5v2h-5zm29-12h5v2h-5zm0 6h5v2h-5zm0 6h5v2h-5z" />
        {[20, 27, 34].map((x) => (
          <path key={x} d={'M' + x + ' 2v3m0 23v3'} stroke="currentColor" strokeWidth="2" />
        ))}
        <path fill="#082115" d="M20 9h16v15H20z" />
        <path className="crtLight" d="M28 10h4v2h-2v3h3v2h-2v2h-2v2h-2v2h-2v-4h2v-2h-4v-2h2v-2h3z" />
        {active && <path className="crtPulse" d="M1 15h6v2H1zm47 0h6v2h-6z" />}
      </>
    )
  return (
    <>
      <path d="M27 2h2v2h6v2h7v12h-2v4h-3v3h-4v3h-3v2h-4v-2h-3v-3h-4v-3h-3v-4h-2V6h7V4h6z" />
      <path
        fill="#082115"
        d="M27 6h2v1h6v2h4v8h-2v4h-3v2h-3v2h-2v1h-2v-1h-2v-2h-3v-2h-3v-4h-2V9h4V7h6z"
      />
      <path className="crtCheck" d="M21 15h3v2h3v-2h2v-2h2v-2h4v3h-2v2h-2v2h-2v2h-4v-2h-4z" />
    </>
  )
}
export function TerminalArt({ step, active }) {
  return (
    <svg
      aria-hidden="true"
      className="terminalArt"
      viewBox="0 0 56 32"
      fill="currentColor"
      shapeRendering="crispEdges"
    >
      <Graphic step={step} active={active} />
      <path className="crtSpark" d="M6 3h1v2h2v1H7v2H6V6H4V5h2zM49 16h1v2h2v1h-2v2h-1v-2h-2v-1h2z" />
    </svg>
  )
}
function AssemblyLine() {
  return (
    <svg
      className="bootArt"
      viewBox="0 0 164 34"
      fill="currentColor"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {[0, 108].map((x) => (
        <g key={x} transform={'translate(' + x + ' 0)'}>
          <path d="M0 23h56v6H0zM6 29h3v3H6zm41 0h3v3h-3z" opacity=".65" />
          {Array.from({ length: 7 }, (_, i) => (
            <rect key={i} x={i * 8 + 2} y="25" width="4" height="2" fill="#082115" />
          ))}
          <svg width="56" height="23" overflow="hidden">
            <g className="bootCargo">
              {[-16, 4, 24, 44].map((left) => (
                <g key={left} transform={'translate(' + left + ' 13)'}>
                  <path d="M0 0h9v9H0z" />
                  <path
                    fill="#082115"
                    d={x ? 'M1 4h2v1h1V4h1V3h1V2h2v2H7v1H6v1H5v1H3V6H2V5H1z' : 'M4 0h1v4H4zM1 6h3v1H1z'}
                  />
                </g>
              ))}
            </g>
          </svg>
        </g>
      ))}
      <g transform="translate(54 1)">
        <Graphic step={0} />
      </g>
    </svg>
  )
}

export function LaunchScreen({
  name,
  saved,
  factory,
  offline,
  refresh,
  motion,
  play,
  setLaunch,
  destination,
}) {
  const [skip, setSkip] = useState(false)
  const ready = !!factory
  const animate = motion && !skip
  useEffect(() => {
    if (!ready) return
    if (!animate) return setLaunch('')
    const done = setTimeout(() => setLaunch('arrived'), 2700)
    return () => clearTimeout(done)
  }, [ready, animate, setLaunch])
  const gates =
    factory &&
    groups({ config: factory.config }).filter((group) =>
      group.some((i) => factory.config.agents[i].gate),
    ).length
  const stages = factory?.config.agents.filter((a) => a.enabled).length
  const checks = ready && [
    ['Blueprint saved', '.tinydept/factory.yaml'],
    [
      'Pipeline configured',
      stages +
        (stages === 1 ? ' stage' : ' stages') +
        ' · ' +
        gates +
        (gates === 1 ? ' approval' : ' approvals'),
    ],
    ['Team on duty', stages + (stages === 1 ? ' agent' : ' agents')],
    ['Opening dashboard', destination],
  ]
  return (
    <section className={'bootScreen' + (ready ? ' ready' : '')}>
      <div className="screenSweep" aria-hidden="true" />
      {ready ? (
        <div className="clockIn">
          {factory.config.agents
            .filter((a) => a.enabled)
            .slice(0, 8)
            .map((a, i) => (
              <span key={i} style={{ animationDelay: i * 100 + 'ms' }} title={a.name}>
                <AgentAvatar name={a.name} size={32} />
                <small>{a.name}</small>
              </span>
            ))}
        </div>
      ) : (
        <AssemblyLine />
      )}
      <h1>{factory?.name || name}</h1>
      <div className="bootLog" role="status" aria-atomic="true">
        {ready ? (
          checks.map(([label, value], i) => (
            <div
              className="bootRow"
              key={label}
              style={{ '--row': i }}
              onAnimationStart={() => play(i === 3 ? [523, 659, 784, 1046] : [330 + i * 55])}
            >
              <Check weight="bold" aria-hidden="true" />
              <span>{label}</span>
              <i aria-hidden="true" />
              <strong>{value}</strong>
            </div>
          ))
        ) : saved && offline ? (
          <div>
            Factory saved. Reconnecting to the dashboard…{' '}
            <button className="btn" onClick={refresh}>
              Retry
            </button>
          </div>
        ) : saved ? (
          'Factory saved. Loading the dashboard…'
        ) : (
          'Checking the repository and saving your factory…'
        )}
      </div>
      <div className="bootMeter" aria-hidden="true">
        <i />
      </div>
      <div className="bootFooter">
        <span>{ready ? 'Factory ready' : 'Starting factory'}</span>
        {animate && (
          <button onClick={() => setSkip(true)}>
            Skip animation <ArrowRight size={15} />
          </button>
        )}
      </div>
    </section>
  )
}
export function useEffects() {
  const [motion, setMotion] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [sound, toggle] = useState(false),
    audio = useRef()
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const change = () => setMotion(!media.matches)
    media.addEventListener('change', change)
    return () => {
      media.removeEventListener('change', change)
      audio.current?.close()
    }
  }, [])
  function play(notes, enabled = sound) {
    if (!enabled || !window.AudioContext) return
    try {
      const ctx = (audio.current ??= new AudioContext())
      if (ctx.state === 'suspended') ctx.resume()
      notes.forEach((hz, i) => {
        const oscillator = ctx.createOscillator(),
          gain = ctx.createGain(),
          start = ctx.currentTime + i * 0.085
        oscillator.type = 'triangle'
        oscillator.frequency.value = hz
        gain.gain.setValueAtTime(0.0001, start)
        gain.gain.exponentialRampToValueAtTime(0.082, start + 0.014)
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.29)
        oscillator.connect(gain).connect(ctx.destination)
        oscillator.start(start)
        oscillator.stop(start + 0.32)
      })
    } catch {
      toggle(false)
    }
  }
  return {
    motion,
    sound,
    play,
    toggleMotion: () => setMotion(!motion),
    toggleSound: () => {
      toggle(!sound)
      play([440, 660, 880], !sound)
    },
  }
}
