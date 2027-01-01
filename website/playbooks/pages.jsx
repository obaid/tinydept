import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import Markdown from 'react-markdown'
import gfm from 'remark-gfm'
import AgentAvatar, { avatarStyle } from '../../src/AgentAvatar.jsx'

const url = (book) => '/playbooks/' + book.slug

function Office({ agents }) {
  return (
    <div className="office" hidden>
      <canvas
        aria-hidden="true"
        width={516}
        height={144}
        data-roster={agents && JSON.stringify(agents.map((a) => avatarStyle(a.name)))}
      />
      <button type="button" className="motion">
        Pause animation
      </button>
    </div>
  )
}

function Shell({ children }) {
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <nav className="wrap">
        <a className="brand" href="/">
          <img width="35" height="34" src="/mark.svg" alt="" />
          Tiny Dept.
        </a>
        <a href="/playbooks">Playbooks</a>
        <a href="/docs">Docs ↗</a>
      </nav>
      <main id="main">{children}</main>
      <footer className="wrap">
        <a href="/">Tiny Dept.</a>
        <a href="/playbooks">All playbooks</a>
        <a href="/docs/license">License</a>
        <a href="/docs/quickstart">First run ↗</a>
      </footer>
    </>
  )
}

export function shelf(books) {
  const first = books[0]
  return renderToStaticMarkup(
    <Shell>
      <header className="mast wrap">
        <div>
          <div className="eyebrow">Inside a software factory &nbsp; / &nbsp; Vol. 01</div>
          <h1>Factory Playbooks</h1>
        </div>
        <p>
          How would you run a tiny engineering department? Pick a team, read the story and try its
          blueprint on a <a href="/docs/license">personal, noncommercial project</a>.
        </p>
      </header>
      <section className="feature wrap">
        <div className="cover">
          <div className="eyebrow">No. 01 &nbsp; / &nbsp; {first.audience}</div>
          <h2>
            <a href={url(first)}>{first.title}</a>
          </h2>
          <p>{first.summary}</p>
          <a className="key" href={url(first)}>
            Read the story <span>→</span>
          </a>
        </div>
        <div className="building">
          <div className="sky" aria-hidden="true">
            <i />
            <i />
            <b>Tiny Dept.</b>
          </div>
          <div className="roof" />
          <Office />
          <div className="foundation" />
        </div>
      </section>
      <section className="wrap directory">
        <div className="listHead">
          <h2>In this series</h2>
          <div className="filters" role="group" aria-label="Filter playbooks" hidden>
            {['All', 'Stories', 'Guides'].map((name, i) => (
              <button key={name} aria-pressed={!i} data-kind={name}>
                {name}
              </button>
            ))}
          </div>
        </div>
        <p className="sr" role="status" id="count" />
        <ol>
          {books.map((b) => (
            <li key={b.slug} data-type={b.type === 'Practical guide' ? 'Guides' : 'Stories'}>
              <a href={url(b)}>
                <span className="number">{b.number}</span>
                <AgentAvatar name={b.agent} size={48} />
                <div>
                  <div className="eyebrow">
                    {b.audience} · {b.type}
                  </div>
                  <h3>{b.title}</h3>
                  <p>{b.summary}</p>
                </div>
                <span className="arrow">↗</span>
              </a>
            </li>
          ))}
        </ol>
      </section>
    </Shell>,
  )
}

function Queue() {
  return (
    <section className="experiment" id="queue" aria-label="Keyboard focus demonstration">
      <div className="eyebrow">Interactive example · Relay recreation</div>
      <noscript>
        In the original queue, disabling Next removed focus. The fix moves focus to Previous.
      </noscript>
      <div id="demo" hidden>
        <div className="filters" role="group" aria-label="Queue version">
          <button aria-pressed="true" data-mode="before">
            Before
          </button>
          <button aria-pressed="false" data-mode="fixed">
            Fixed
          </button>
        </div>
        <div className="mock">
          <div className="eyebrow" id="position" />
          <strong id="ticket" />
          <div className="actions">
            <button className="key" id="prev">
              ← Previous
            </button>
            <button className="key" id="next">
              Next →
            </button>
          </div>
        </div>
        <p role="status" id="focusReport" />
      </div>
    </section>
  )
}

function Starter({ book, bundle, version }) {
  const { prompt, yaml, settings, edits } = bundle
  const agents = settings.agents
  return (
    <section className="starter" id="blueprint">
      <div className="eyebrow">Starter blueprint &nbsp; / &nbsp; Tiny Dept. {version}</div>
      <h2>Try it in your repo</h2>
      <p>
        Use this example for a <a href="/docs/license">personal, noncommercial project</a>. Business use
        requires separate written permission.
      </p>
      <p>
        {edits ? 'Only Patch can edit the run checkout.' : 'Every stage is read-only.'} Select a name to
        read the instructions.{' '}
        {agents.some((a) => a.parallel) &&
          'Parallel stages run together. Approval waits for both reports.'}
      </p>
      <Office agents={agents} />
      <div className="desks">
        {agents.map((a, i) => (
          <details key={a.name} data-desk={i}>
            <summary>
              <AgentAvatar name={a.name} size={34} />
              <strong>{a.name}</strong>
              <span>{a.stage}</span>
              {a.gate && <small>Approval</small>}
              {a.parallel && <small>Parallel</small>}
            </summary>
            <p>{a.instructions}</p>
          </details>
        ))}
      </div>
      <h3>Set up a separate factory</h3>
      <ol>
        <li>
          Run <code>npx tinydept</code> in a trusted Git checkout. Already set up? Use{' '}
          <a href="/docs/team#add-a-factory-to-an-existing-project">All factories → New factory</a> to
          keep your current pipeline intact.
        </li>
        <li>
          As an admin of the new factory, open <b>Blueprint → Definition</b>. Replace the starter text
          with this YAML. It uses Claude Code by default. For Codex, change each <code>cli: claude</code>{' '}
          to <code>cli: codex</code>. Review the permissions and save.
        </li>
        <li>
          Sign in to your chosen CLI.{' '}
          {edits && (
            <>
              Configure <a href="/docs/verification#require-tests-on-every-patch">required checks</a> for
              your project.{' '}
            </>
          )}
          This file leaves integrations, linked repositories, triggers and delivery to you. Start with a
          manual run.
        </li>
      </ol>
      <div className="actions">
        <a className="key green" href={'/examples/' + book.slug + '.yaml'} download="">
          Download YAML ↓
        </a>
        <button className="key" data-copy="definition" hidden>
          Copy YAML
        </button>
      </div>
      <details className="source">
        <summary>Read the YAML</summary>
        <pre id="definition">{yaml}</pre>
      </details>
      <h3>Prefer to ask your coding agent?</h3>
      <p>Use this prompt for guided setup. It asks for confirmation before making changes.</p>
      <details className="source">
        <summary>Read the setup prompt</summary>
        <pre id="prompt">{prompt}</pre>
      </details>
      <button className="key" data-copy="prompt" hidden>
        Copy setup prompt
      </button>
      <p className="copyStatus sr" role="status" />
      <h3>A practice ticket</h3>
      <blockquote id="task">{book.task}</blockquote>
      <button className="key" data-copy="task" hidden>
        Copy ticket
      </button>
    </section>
  )
}

export function article(book, body, bundle, version, next) {
  const [before, after] = body.split('<!-- queue -->')
  const prose = (s) => <Markdown remarkPlugins={[gfm]}>{s}</Markdown>
  return renderToStaticMarkup(
    <Shell>
      <article className="wrap">
        <header className="articleHead">
          <div>
            <a href="/playbooks" className="eyebrow">
              ← Factory Playbooks &nbsp; / &nbsp; {book.number}
            </a>
            <h1>{book.title}</h1>
            <div className="meta">
              {book.type} · {book.audience} · {Math.ceil(body.split(/\s+/).length / 200)} min read
            </div>
          </div>
          <div className="stamp" aria-hidden="true">
            <AgentAvatar name={book.agent} size={104} />
            <b>{book.agent}</b>
          </div>
        </header>
        <div className="reading">
          <aside>
            <div className="eyebrow">Inside a software factory</div>
            <strong>By Obaid Ahmed</strong>
            <div>
              <a href="#blueprint">Get the blueprint ↓</a>
              <a href={url(book) + '.md'}>Read Markdown ↗</a>
            </div>
          </aside>
          <div className="prose">
            {prose(before)}
            {after && (
              <>
                <Queue />
                {prose(after)}
              </>
            )}
            <Starter book={book} bundle={bundle} version={version} />
            <a className="nextBook" href={url(next)}>
              <div className="eyebrow">Read next · {next.audience}</div>
              {next.title} →
            </a>
          </div>
        </div>
      </article>
    </Shell>,
  )
}
