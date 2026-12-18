import React, { useState, useRef, useEffect } from 'react'
import { Paperclip, FileText, DownloadSimple, X } from '@phosphor-icons/react'
import { formats, referenceIssue, fileType } from './referenceRules'
import { useApp } from './common'
import './references.css'

export function withReferences(task, files) {
  if (!files.length) return task
  const form = new FormData()
  form.set('task', JSON.stringify(task))
  for (const file of files) form.append('file', file)
  return form
}
function size(n) {
  return n < 1048576 ? Math.ceil(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB'
}
function Thumbnail({ file }) {
  const [url, set] = useState()
  useEffect(() => {
    if (
      !['jpg', 'jpeg', 'png', 'webp'].includes(fileType(file.name)) ||
      !/^image\/(jpeg|png|webp)$/.test(file.type)
    )
      return
    const src = URL.createObjectURL(file)
    set(src)
    return () => URL.revokeObjectURL(src)
  }, [file])
  return url ? <img src={url} alt="" /> : <FileText size={22} />
}
export function TaskInput({ files, setFiles, batch, prompt, change }) {
  const { busy, root } = useApp()
  const input = useRef()
  const [issue, warn] = useState('')
  const [drag, setDrag] = useState(false)
  function add(list) {
    if (busy || !list.length || !root.referenceUploads) return
    const next = [...files, ...list]
    const problem = referenceIssue(next)
    warn(problem)
    if (!problem) setFiles(next)
  }
  return (
    <section
      className={'taskEntry' + (drag ? ' dropping' : '')}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setDrag(true)
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setDrag(false)
      }}
      onDrop={(e) => {
        setDrag(false)
        if (e.dataTransfer.files.length) {
          e.preventDefault()
          add(e.dataTransfer.files)
        }
      }}
      onPaste={(e) => {
        if (e.clipboardData.files.length) {
          e.preventDefault()
          add(e.clipboardData.files)
        }
      }}
    >
      <label htmlFor="newTask">
        {batch ? 'One independent task per line' : 'What should the factory build?'}
      </label>
      <div className="taskBox">
        <textarea
          id="newTask"
          rows={5}
          autoFocus
          required
          disabled={busy}
          value={prompt}
          maxLength={10000}
          onChange={(e) => change(e.target.value)}
          placeholder="Describe the task, expected behavior and how to verify it…"
        />
        {files.length > 0 && (
          <ul className="refList" aria-label="Attached references">
            {files.map((file, i) => (
              <li key={file.name + i}>
                <Thumbnail file={file} />
                <span>
                  {file.name}
                  <small>{size(file.size)}</small>
                </span>
                <button
                  type="button"
                  disabled={busy}
                  aria-label={'Remove ' + file.name}
                  onClick={() => {
                    setFiles(files.filter((_, n) => i !== n))
                    warn('')
                  }}
                >
                  <X size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="refBar">
          <input
            hidden
            ref={input}
            type="file"
            multiple
            accept={formats.map((x) => '.' + x).join(',')}
            onChange={(e) => {
              add(e.target.files)
              e.target.value = ''
            }}
          />
          <button
            type="button"
            disabled={busy || !root.referenceUploads}
            onClick={() => input.current.click()}
          >
            <Paperclip size={17} />
            Attach files
          </button>
          <span aria-live="polite">
            {!root.referenceUploads
              ? 'Restart dev-factory to enable uploads'
              : drag
                ? 'Drop files here'
                : files.length
                  ? files.length +
                    ' of 6 · ' +
                    size(files.reduce((sum, f) => sum + f.size, 0)) +
                    ' / 10 MB'
                  : 'Drop files or paste an image'}
          </span>
        </div>
      </div>
      <small>Images, PDF, DOCX, text, Markdown, CSV, JSON or YAML · 5 MB each</small>
      {files.length > 0 && (
        <small>
          Shared with {batch ? 'every task in this batch' : 'this run’s agents'} and visible to workspace
          members. Avoid secrets.
        </small>
      )}
      {issue && (
        <span className="warning" role="alert">
          {issue}
        </span>
      )}
    </section>
  )
}

export function RunReferences({ run, path }) {
  const { notify } = useApp()
  if (!run.references?.length) return null
  async function download(file) {
    try {
      const res = await fetch('/api/' + path + '/references/' + file.id, {
        headers: { 'X-Foundry': '1' },
      })
      if (!res.ok) throw Error()
      const link = document.createElement('a')
      link.href = URL.createObjectURL(await res.blob())
      link.download = file.name
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    } catch {
      notify('Could not download this file. Refresh the run and try again.', true)
    }
  }
  return (
    <section className="runRefs" aria-label="Reference files">
      <strong>
        <Paperclip size={16} /> Reference files · {run.references.length}
      </strong>
      <ul className="refList">
        {run.references.map((file) => (
          <li key={file.id}>
            <FileText size={20} />
            <span>
              {file.name}
              <small>
                {size(file.size)}
                {file.pages > 1 ? ' · ' + file.pages + ' pages' : ''}
              </small>
            </span>
            <button type="button" aria-label={'Download ' + file.name} onClick={() => download(file)}>
              <DownloadSimple size={17} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
