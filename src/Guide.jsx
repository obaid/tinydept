import Appearance from './Appearance'
import React, { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { version } from '../package.json'
import GuideScreen from './GuideScreen'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { ArrowLeft, ArrowRight, ArrowUpRight, List, MagnifyingGlass, X } from '@phosphor-icons/react'
import { Machine, shades } from './Machines'
import { sections, portableMarkdown } from './guideContent'
import CopyText from './CopyText'
import './markdown.css'
import './guide.css'

// Use the same chapters on disk and in the dashboard. This renderer only
// receives the bundled guide. Agent reports use the separate Markdown renderer.
const sources = import.meta.glob('../docs/*.md', { query: '?raw', import: 'default', eager: true })
const anchor = (text) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
const chapters = sections.flatMap(([group, items]) =>
  items.map(([file, label]) => {
    const raw = sources['../docs/' + file + '.md']
    const [title, ...parts] = raw.trim().slice(2).split('\n')
    const sections = parts.join('\n').trim().split(/^## /m)
    const intro = sections.shift().trim()
    const topics = sections.map((part) => {
      const [heading, ...lines] = part.split('\n')
      return { heading, body: lines.join('\n').trim(), id: anchor(heading) }
    })
    return {
      group,
      file,
      label,
      title,
      intro,
      topics,
      url: file === 'README' ? '/docs' : '/docs/' + file,
    }
  }),
)
const path = location.pathname.replace(/\/$/, '')
const index = Math.max(
  0,
  chapters.findIndex((c) => c.url === path),
)
const chapter = chapters[index]
const markdown = portableMarkdown(
  sources['../docs/' + chapter.file + '.md'],
  'docs/' + chapter.file + '.md',
)
function CodeBlock({ children }) {
  const prompt = chapter.file === 'agent-setup' && children.props.className === 'language-text'
  return (
    <div className={'guideExample' + (prompt ? ' guidePrompt' : '')}>
      <div>
        <span>
          {prompt ? 'Agent prompt' : children.props.className === 'language-sh' ? 'Terminal' : 'Example'}
        </span>
        <CopyText
          text={String(children.props.children).trimEnd()}
          label={prompt ? 'Copy prompt' : 'Copy'}
        />
      </div>
      <pre>{children}</pre>
    </div>
  )
}
function Walkthrough({ children }) {
  const [selected, choose] = useState(0)
  const rows = React.Children.toArray(children).find((el) => el.type === 'tbody').props.children
  const stages = React.Children.toArray(rows)
    .filter((el) => el.type === 'tr')
    .map((row) =>
      React.Children.toArray(row.props.children)
        .filter((el) => el.type === 'td')
        .map((cell) => cell.props.children),
    )
  return (
    <div className="guideLoop">
      <div className="guideStages" role="group" aria-label="Explore the starter loop">
        {stages.map(([title], i) => (
          <button
            key={i}
            type="button"
            style={{ '--shade': shades[i] }}
            aria-pressed={selected === i}
            onClick={() => choose(i)}
          >
            <Machine i={i} />
            {title}
          </button>
        ))}
      </div>
      <div className="guideStageDetail" aria-live="polite">
        <b style={{ color: shades[selected] }}>
          {selected + 1} / {stages.length}
        </b>
        <span>{stages[selected][1]}</span>
      </div>
    </div>
  )
}
function GuideImage({ src, alt }) {
  const dialog = useRef()
  const name = src.match(/^images\/(.+)\.webp$/)?.[1]
  if (!name) return alt
  return (
    <>
      <button
        type="button"
        className="guideImage"
        aria-haspopup="dialog"
        aria-label={'Enlarge screenshot. ' + alt}
        onClick={() => dialog.current.showModal()}
      >
        <GuideScreen name={name} alt={alt} />
      </button>
      {createPortal(
        <dialog
          ref={dialog}
          className="guideZoom"
          aria-label={alt}
          onClick={(e) => {
            if (e.target === e.currentTarget) dialog.current.close()
          }}
        >
          <button type="button" onClick={() => dialog.current.close()} aria-label="Close screenshot">
            <X size={20} />
          </button>
          <GuideScreen name={name} alt={alt} />
        </dialog>,
        document.body,
      )}
    </>
  )
}
const components = {
  img: GuideImage,
  pre: CodeBlock,
  a: ({ href, children }) => {
    if (chapter.topics.some((topic) => href === '#' + topic.id)) return <a href={href}>{children}</a>
    if (href?.startsWith('mailto:')) return <a href={href}>{children}</a>
    if (href?.startsWith('https://'))
      return (
        <a href={href} target="_blank" rel="noopener noreferrer">
          {children} <ArrowUpRight size={13} />
        </a>
      )
    const [file, section] = (href || '').split('#')
    const match = chapters.find((c) => c.file + '.md' === file)
    if (!match || (section && !match.topics.some((t) => t.id === section))) return children
    return <a href={match.url + (section ? '#' + section : '')}>{children}</a>
  },
  table: ({ children }) => (
    <div className="mdTable">
      <table>{children}</table>
    </div>
  ),
}
const loopComponents = { ...components, table: Walkthrough }
const plugins = [remarkGfm]
function Body({ text, walkthrough = false }) {
  return (
    <div className="md">
      <ReactMarkdown
        components={walkthrough ? loopComponents : components}
        remarkPlugins={plugins}
        skipHtml
      >
        {text}
      </ReactMarkdown>
    </div>
  )
}
function Navigation({ close }) {
  const [query, update] = useState('')
  const input = useRef(null)
  const words = anchor(query).split('-').filter(Boolean)
  const results = query.trim()
    ? chapters.flatMap((c) =>
        [{ heading: c.title, body: c.label + ' ' + c.intro, id: '' }, ...c.topics]
          .filter((t) => {
            const tokens = anchor(t.heading + ' ' + t.body).split('-')
            return (
              words.length > 0 &&
              words.every((w) =>
                tokens.some((token) => token === w || (w.length >= 3 && token.startsWith(w))),
              )
            )
          })
          .map((t) => ({ ...t, chapter: c })),
      )
    : null
  return (
    <nav className="guideNav" aria-label="Guide chapters">
      <div className="guideSearch">
        <MagnifyingGlass size={17} />
        <input
          ref={input}
          type="search"
          aria-label="Search guide"
          placeholder="Search guide"
          value={query}
          onChange={(e) => update(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results?.length)
              location.assign(results[0].chapter.url + (results[0].id ? '#' + results[0].id : ''))
          }}
        />
        {query && (
          <button
            onClick={() => {
              update('')
              input.current.focus()
            }}
            aria-label="Clear search"
          >
            <X />
          </button>
        )}
      </div>
      {results ? (
        <>
          <h2 role="status">
            {results.length} {results.length === 1 ? 'result' : 'results'}
          </h2>
          {!results.length && <p>Try a shorter phrase like “approval”, “worktree” or “video”.</p>}
          {results.map(({ chapter: c, heading, id }) => (
            <a href={c.url + (id ? '#' + id : '')} key={c.url + id} onClick={close}>
              <span>
                <small>{c.label}</small>
                {heading}
              </span>
            </a>
          ))}
        </>
      ) : (
        sections.map(([group]) => (
          <React.Fragment key={group}>
            <h2>{group}</h2>
            {chapters
              .filter((c) => c.group === group)
              .map((c) => (
                <a
                  key={c.file}
                  href={c.url}
                  aria-current={c === chapter ? 'page' : undefined}
                  onClick={close}
                >
                  {c.label}
                </a>
              ))}
          </React.Fragment>
        ))
      )}
    </nav>
  )
}
export default function Guide({ website = false }) {
  const [open, toggle] = useState(false)
  const [active, setActive] = useState('')
  useEffect(() => {
    document.title = chapter.title + ' · Tiny Dept. guide'
    const elements = chapter.topics.map((t) => document.getElementById(t.id))
    const jump = () => document.getElementById(location.hash.slice(1))?.scrollIntoView()
    const track = () =>
      setActive(elements.findLast((h) => h.getBoundingClientRect().top < 135)?.id || '')
    const escape = (e) => {
      if (e.key === 'Escape') toggle(false)
    }
    document.fonts.ready.then(() => {
      jump()
      track()
    })
    window.addEventListener('scroll', track, { passive: true })
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('scroll', track)
      window.removeEventListener('keydown', escape)
    }
  }, [])
  const prev = chapters[index - 1],
    next = chapters[index + 1]
  return (
    <div className="guide">
      <div className="guideBar">
        <div>
          <button
            className="guideMenu"
            aria-expanded={open}
            aria-label="Chapters and search"
            onClick={() => toggle(!open)}
          >
            {open ? <X /> : <List />}
          </button>
          <a className="guideLogo" href="/docs">
            <img width={29} src="/mark.svg" alt="" />
            Tiny Dept. <span>Guide · v{version}</span>
          </a>
          <Appearance />
          <a className="guideDashboard" href="/">
            {website ? 'Home' : 'Dashboard'} <ArrowUpRight />
          </a>
        </div>
      </div>
      <div className={'guideGrid' + (open ? ' guideOpen' : '')}>
        <Navigation close={() => toggle(false)} />
        <article aria-label={chapter.title}>
          <div className="guideMeta">
            <div className="guideKicker">
              {chapter.group} <span>/</span> {String(index + 1).padStart(2, '0')}
            </div>
            <CopyText text={markdown} label="Copy Markdown" />
          </div>
          <h1>{chapter.title}</h1>
          <div className="guideLead">
            <Body text={chapter.intro} />
          </div>
          {chapter.topics.map((t) => (
            <section key={t.id}>
              <h2 id={t.id}>
                <a href={'#' + t.id}>{t.heading}</a>
              </h2>
              <Body
                text={t.body}
                walkthrough={chapter.file === 'README' && t.id === 'follow-one-change'}
              />
            </section>
          ))}
          <div className="guidePager">
            {prev && (
              <a href={prev.url}>
                <ArrowLeft />
                <span>
                  <small>Previous</small>
                  {prev.label}
                </span>
              </a>
            )}
            {next && (
              <a href={next.url}>
                <span>
                  <small>Next</small>
                  {next.label}
                </span>
                <ArrowRight />
              </a>
            )}
          </div>
        </article>
        <nav className="guideOnPage" aria-label="On this page">
          <h2>On this page</h2>
          {chapter.topics.map((t) => (
            <a key={t.id} href={'#' + t.id} aria-current={active === t.id ? 'location' : undefined}>
              {t.heading}
            </a>
          ))}
        </nav>
      </div>
    </div>
  )
}
