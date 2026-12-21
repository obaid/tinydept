import React, { useEffect, useRef, useState } from 'react'
import { Check, Copy } from '@phosphor-icons/react'
import './copyText.css'

// Some browsers block clipboard access. Keep the exact same text available
// for keyboard and touch selection, including in the offline guide.
export default function CopyText({ text, label }) {
  const [status, setStatus] = useState('')
  const fallback = useRef(null)
  useEffect(() => {
    if (status === 'Copied') {
      const timer = setTimeout(() => setStatus(''), 2200)
      return () => clearTimeout(timer)
    }
    if (status === 'manual') {
      fallback.current.showModal()
      fallback.current.querySelector('textarea').select()
    }
  }, [status])
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setStatus('Copied')
    } catch {
      setStatus('manual')
    }
  }
  return (
    <>
      <button type="button" onClick={copy} aria-live="polite">
        {status === 'Copied' ? <Check /> : <Copy />}
        {status === 'Copied' ? status : label}
      </button>
      {status === 'manual' && (
        <dialog
          onClose={() => setStatus('')}
          ref={fallback}
          className="copyFallback"
          aria-label="Copy manually"
        >
          <form method="dialog">
            <label>
              Clipboard unavailable. Copy the selected text.
              <textarea readOnly value={text} onFocus={(e) => e.currentTarget.select()} />
            </label>
            <button type="submit">Done</button>
          </form>
        </dialog>
      )}
    </>
  )
}
