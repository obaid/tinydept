import React, { useEffect, useRef, useState } from 'react'
import { Microphone, Sparkle, FileAudio } from '@phosphor-icons/react'
import { api, Toggle, useApp } from './common'
import './designer.css'

// Only send bounded mono samples. The server never opens an arbitrary media file.
export async function transcribe(file) {
  if (file.size > 24 * 1024 * 1024) throw Error('Choose a voice note under 24 MB.')
  const audio = new OfflineAudioContext(1, 1, 16000)
  const decoded = await audio.decodeAudioData(await file.arrayBuffer()).catch(() => {
    throw Error('This browser could not decode the recording. Try a WAV file.')
  })
  if (decoded.duration > 180) throw Error('Choose a voice note of up to three minutes.')
  const bytes = new DataView(new ArrayBuffer(decoded.length * 2))
  const samples = decoded.getChannelData(0)
  for (let i = 0; i < samples.length; i++)
    bytes.setInt16(i * 2, Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), true)
  const res = await fetch('/api/blueprint/voice', {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', 'X-Foundry': '1' },
    body: bytes,
  })
  if (res.status === 401) window.dispatchEvent(new Event('signin'))
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw Error(body.error || 'Could not transcribe this recording.')
  return body.transcript
}
export function Designer({ provider, workspace, onDraft, onCancel, onBusy }) {
  const { root } = useApp()
  const [text, setText] = useState('')
  const [error, fail] = useState('')
  const [voiceReady, enableVoice] = useState(false)
  const [status, setStatus] = useState('')
  const picker = useRef()
  const alive = useRef(true)
  const runner = root.runners[provider]
  useEffect(() => {
    alive.current = true
    api('blueprint/voice')
      .then((data) => enableVoice(data.ready))
      .catch(() => {})
    return () => {
      alive.current = false
    }
  }, [])
  async function work(label, fn) {
    fail('')
    setStatus(label)
    onBusy(true)
    try {
      await fn()
    } catch (e) {
      fail(e.message)
    } finally {
      setStatus('')
      onBusy(false)
    }
  }
  async function voice(e) {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    await work('Transcribing on the Tiny Dept. host…', async () => {
      const words = await transcribe(file)
      if ((text + words).length > 11999)
        throw Error('Use a shorter note. The combined limit is 12,000 characters.')
      setText((old) => [old, words].filter(Boolean).join('\n'))
    })
  }
  function generate() {
    return work('Drafting with ' + runner.name + '…', async () => {
      const draft = await api('blueprint/draft', { provider, workspace, description: text })
      if (alive.current) onDraft(draft)
    })
  }
  return (
    <div className="designer">
      <label>
        How does your team work?
        <textarea
          autoFocus
          rows={5}
          disabled={!!status}
          maxLength={12000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Our PM opens a ticket in Linear. Scout clarifies it, an engineer edits the web app, then QA checks it against the API. I approve before shipping."
        />
      </label>
      {voiceReady ? (
        <div className="flex wrap">
          <input
            type="file"
            ref={picker}
            hidden
            accept="audio/*"
            aria-label="Voice note"
            onChange={voice}
          />
          <button
            type="button"
            className="btn"
            disabled={!!status}
            onClick={() => picker.current.click()}
          >
            <FileAudio /> Add voice note
          </button>
          <small>Up to 3 min · Transcribed on this host</small>
        </div>
      ) : (
        <small className="flex">
          <Microphone /> Use keyboard dictation or paste a voice transcript.
        </small>
      )}
      <p>
        Review the text before sending it to {runner.name}. Omit secrets. The designer gets this
        description only. Nothing runs in your project.
      </p>
      {!runner.ready && (
        <p className="warning">Connect {runner.name} in CLI sign-ins or choose a connected provider.</p>
      )}
      {error && (
        <p role="alert" className="warning">
          {error}
        </p>
      )}
      <div className="flex wrap">
        <button
          type="button"
          className="btn primary"
          disabled={!runner.ready || !text.trim() || !!status}
          onClick={generate}
        >
          <Sparkle /> {status || 'Draft blueprint'}
        </button>
        <button type="button" className="btn" disabled={!!status} onClick={onCancel}>
          Use a starter
        </button>
      </div>
    </div>
  )
}
export function DraftNotes({ draft, update }) {
  return (
    <div className="designer">
      <label>
        Shared instructions
        <textarea
          rows={3}
          maxLength={8000}
          value={draft.context}
          onChange={(e) => update({ ...draft, context: e.target.value })}
        />
      </label>
      {!!draft.pending.length && (
        <div>
          <b>Still to set up</b>
          <ul>
            {draft.pending.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </div>
      )}
      <p>
        Only this checkout is connected. Add external services and automations separately after approval.
      </p>
    </div>
  )
}

export function DraftReview({ draft, update }) {
  return (
    <div className="designer">
      <h3>Review the blueprint</h3>
      {draft.agents.map((a, i) => {
        const edit = (changes) =>
          update({
            ...draft,
            agents: draft.agents.map((agent, j) => (i === j ? { ...agent, ...changes } : agent)),
          })
        return (
          <details key={i} open={i === 0} className="draftAgent">
            <summary>
              {i + 1}. {a.stage} · {a.name}
              <small>
                {a.write ? 'Can edit' : 'Read only'}
                {a.gate ? ' · Approval required' : ''}
              </small>
            </summary>
            <div className="designer">
              <label>
                Stage
                <input
                  required
                  value={a.stage}
                  maxLength={48}
                  onChange={(e) => edit({ stage: e.target.value })}
                />
              </label>
              <label>
                Agent
                <input
                  required
                  value={a.name}
                  maxLength={50}
                  onChange={(e) => edit({ name: e.target.value })}
                />
              </label>
              <label>
                Instructions
                <textarea
                  required
                  rows={3}
                  value={a.instructions}
                  maxLength={8000}
                  onChange={(e) => edit({ instructions: e.target.value })}
                />
              </label>
              <Toggle value={a.write} set={(write) => edit({ write })}>
                Allow edits in the run worktree
              </Toggle>
              <Toggle value={a.gate} set={(gate) => edit({ gate })}>
                Require my approval after this stage
              </Toggle>
            </div>
          </details>
        )
      })}
      <DraftNotes draft={draft} update={update} />
    </div>
  )
}
