import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  ArrowUpRight,
  CaretDown,
  Check,
  Copy,
  GameController,
  Robot,
  Desktop,
  HardDrives,
  Stack,
  Moon,
  Sun,
  Play,
  SpeakerHigh,
  SpeakerSlash,
  X,
  ArrowCounterClockwise,
  Pause,
} from '@phosphor-icons/react'
import AgentAvatar from '../src/AgentAvatar'
import GuideScreen from '../src/GuideScreen'
import agentSetup from '../docs/agent-setup.md?raw'
import setupGuide from '../docs/setup.md?raw'
import { setupPrompts } from '../src/guideContent.js'
import CopyText from '../src/CopyText'
import { office } from './office.js'
import './site.css'

const prompts = setupPrompts(agentSetup)
const workflow = setupGuide
  .split('## Try a read-only documentation factory')[1]
  .split('```text\n')[1]
  .split('\n```')[0]

function LayoutExample() {
  const [fixed, setFixed] = useState(false)
  return (
    <section className="layoutExample" id="layout-check" aria-labelledby="layout-heading">
      <div>
        <small>NEW IN 2.4 &nbsp; / &nbsp; BROWSER CHECKS</small>
        <h2 id="layout-heading">
          29 tests passed. The label still got cut off<span>.</span>
        </h2>
        <p>
          In a CRM trial, we narrowed a dropdown at tablet sizes. Lens checked the app’s CSS breakpoints,
          caught the bug at 1024px and sent the measurements to Patch. Switch revisions to see what
          changed.
        </p>
        <a href="/docs/verification#catch-layout-defects-before-approval">
          Set up browser checks <ArrowRight weight="bold" />
        </a>
      </div>
      <div className="layoutReplay">
        <div className="replayTop">
          <AgentAvatar name="Lens" size={36} />
          <strong>Lens · Verify</strong>
          <span>1024px</span>
        </div>
        <div className="shiftModes" role="group" aria-label="Compare revisions at 1024px">
          {['Before', 'After Patch'].map((label, i) => (
            <button
              key={label}
              aria-pressed={fixed === !!i}
              aria-controls="layout-result"
              onClick={() => setFixed(!!i)}
            >
              {label}
            </button>
          ))}
        </div>
        <div id="layout-result" aria-live="polite" aria-atomic="true" data-fixed={fixed}>
          <div className="dealPreview" aria-hidden="true">
            <strong>Brand refresh</strong>
            <span>Deal stage</span>
            <div>
              <b>Negotiation</b>
              <CaretDown weight="bold" />
            </div>
          </div>
          <div className="layoutReadout">
            <strong>{fixed ? 'Ready for your review' : 'Approval blocked'}</strong>
            <span>{fixed ? '151px' : '39px'} available · 77px needed</span>
          </div>
          <p>
            {fixed
              ? 'Patch removed the width limit. Lens repeated the 22 steps and confirmed the full label at all four failing widths.'
              : '“Negotiation” was clipped at 1024, 1025, 1099 and 1100px. Lens sent all four widths back to Patch.'}
          </p>
        </div>
        <small>Recreated from a test run. No code runs in your project.</small>
      </div>
    </section>
  )
}

function ShiftExample() {
  const [coordinate, choose] = useState(false)
  return (
    <section className="shiftExample" aria-labelledby="shift-heading">
      <div>
        <small>MANAGER &nbsp; / &nbsp; EXAMPLE SHIFT</small>
        <h2 id="shift-heading">
          What can wait until morning<span>?</span>
        </h2>
        <p>
          Pick a batch of runs and set a deadline. Atlas flags blockers and missing evidence using rules,
          with optional advice from Claude Code or Codex. You decide what to approve and publish.
        </p>
        <a href="/docs/shifts">
          Plan your first shift <ArrowRight weight="bold" />
        </a>
      </div>
      <div className="shiftSheet">
        <div className="shiftByline">
          <AgentAvatar name="Atlas" size={44} />
          <strong>Atlas</strong>
          <span>08:00 handoff</span>
        </div>
        <div className="shiftModes" role="group" aria-label="Compare example shifts">
          {['Observe', 'Coordinate'].map((label, i) => (
            <button
              key={label}
              aria-pressed={coordinate === !!i}
              aria-controls="shift-outcome"
              onClick={() => choose(!!i)}
            >
              {label}
            </button>
          ))}
        </div>
        <div id="shift-outcome" aria-live="polite" aria-atomic="true">
          <p>
            {coordinate
              ? 'Atlas schedules the batch. You’ve allowed one extra browser check per eligible run.'
              : 'Atlas tracks existing runs and recommends next steps. The queue stays in your hands.'}
          </p>
          <dl>
            <div>
              <dt>Queue navigation</dt>
              <dd>
                {coordinate ? (
                  <>
                    Atlas requested another check. Focus moved to <b>Previous</b> on the last item.
                    Review the recording before approving.
                  </>
                ) : (
                  <>
                    Tests passed, but where does keyboard focus go on the last item? Ask Lens for a
                    browser check.
                  </>
                )}
              </dd>
            </div>
            <div>
              <dt>Sign-in changes</dt>
              <dd>
                {coordinate
                  ? 'Atlas held this task for you. It touches a protected path.'
                  : 'This task touches a protected path. Atlas flagged it for your review.'}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  )
}

function SuiteExample() {
  const [mode, setMode] = useState('Required')
  const [fixed, setFixed] = useState(false)
  const off = mode === 'Off'
  const status = off ? 'Skipped' : fixed ? 'Passed' : mode === 'Required' ? 'Failed' : 'Warning'
  const outcome = {
    Failed: 'Approval blocked. The heading still says “Customer inbox”.',
    Warning: 'Review can continue. The heading mismatch stays in the report.',
    Skipped: 'This stage skips the suite. Other approval rules still apply.',
    Passed: 'Both checks passed on the new revision. Ready for your review.',
  }[status]
  return (
    <section className="workflowExample" id="test-suites" aria-labelledby="suites-heading">
      <div>
        <small>TEST SUITES &nbsp; / &nbsp; STAGE POLICIES</small>
        <h2 id="suites-heading">
          Which failures should block a run<span>?</span>
        </h2>
        <p>
          Relay’s JavaScript passes, but the page heading is wrong. Switch the policy from Required to
          Advisory to see what changes. Then try the fix.
        </p>
        <p>
          Save commands once in <b>Settings → Test suites</b>. Set a factory policy and override it for
          individual stages in <b>Blueprint</b>.
        </p>
        <a href="/docs/verification#reuse-test-suites">
          Build your first suite <ArrowRight weight="bold" />
        </a>
      </div>
      <div className="workflowNote checkExample suiteExample">
        <strong>
          <AgentAvatar name="Lens" size={34} />
          Relay heading · Verify
        </strong>
        <label>
          Suite policy
          <select value={mode} onChange={(e) => setMode(e.target.value)}>
            {['Required', 'Advisory', 'Off'].map((label) => (
              <option key={label}>{label}</option>
            ))}
          </select>
        </label>
        <div aria-live="polite" aria-atomic="true" id="suite-outcome">
          <span>
            Heading matches “Customer feedback” <b data-result={status}>{status}</b>
          </span>
          <span>
            JavaScript syntax <b>{off ? 'Skipped' : 'Passed'}</b>
          </span>
          <p>{outcome}</p>
        </div>
        <div>
          <button disabled={off} onClick={() => setFixed(!fixed)} aria-controls="suite-outcome">
            {fixed ? 'Show original revision' : 'Fix heading and recheck'}
          </button>
        </div>
        <small>Interactive example. Policy changes in your factory apply to new runs.</small>
      </div>
    </section>
  )
}

function VerificationExample() {
  const [factory, setFactory] = useState('Mola Cloud')
  const [override, setOverride] = useState('Mola Core')
  const choices = ['Runner', 'Mola Core', 'Mola Cloud'].map((name) => <option key={name}>{name}</option>)
  return (
    <section className="workflowExample" id="verification" aria-labelledby="verification-heading">
      <div>
        <small>VERIFICATION &nbsp; / &nbsp; RELAY EXAMPLE</small>
        <h2 id="verification-heading">
          Where should tests run<span>?</span>
        </h2>
        <p>
          Try the setup we used on Relay. Lens submits feedback on a fresh Mola Cloud computer. Echo
          checks the same change with a keyboard on a local Mola Core VM. Both recordings come back to
          one review.
        </p>
        <p>
          Set a factory default, then override a single stage in Blueprint. Existing factories keep using
          their runner. Cloud checks upload a filtered copy of the code and may incur charges.
        </p>
        <a href="/docs/verification#run-checks-on-mola">
          Set up verification <ArrowRight weight="bold" />
        </a>
      </div>
      <div className="workflowNote checkExample">
        <strong>
          <Desktop size={25} /> Try a configuration
        </strong>
        <label>
          Factory default
          <select value={factory} onChange={(e) => setFactory(e.target.value)}>
            {choices}
          </select>
        </label>
        <label>
          Accessibility
          <select value={override} onChange={(e) => setOverride(e.target.value)}>
            <option value="">Factory default</option>
            {choices}
          </select>
        </label>
        <div aria-live="polite" aria-atomic="true">
          <span>
            <AgentAvatar name="Lens" size={34} /> Lens · Desktop <b>{factory}</b>
          </span>
          <span>
            <AgentAvatar name="Echo" size={34} /> Echo · Keyboard <b>{override || factory}</b>
          </span>
        </div>
        <small>Example only. No computers start here.</small>
      </div>
    </section>
  )
}

function AgentSetup() {
  const [target, setTarget] = useState('local')
  const local = target === 'local'
  return (
    <>
      <small>SETUP &nbsp; / &nbsp; V{__VERSION__}</small>
      <h2>Set up with your agent</h2>
      <p>Choose a setup for your personal project, then paste the prompt into Claude Code or Codex.</p>
      <div className="setupTargets" role="group" aria-label="Where to run Tiny Dept.">
        <button aria-pressed={local} onClick={() => setTarget('local')}>
          <Desktop /> Local
        </button>
        <button aria-pressed={target === 'vps'} onClick={() => setTarget('vps')}>
          <HardDrives /> Linux VPS
        </button>
        <button aria-pressed={target === 'team'} onClick={() => setTarget('team')}>
          <Stack /> Team
        </button>
      </div>
      <div className="setupSnippet" key={target}>
        <pre tabIndex={0} aria-label="Setup prompt">
          {prompts[target]}
        </pre>
        <CopyText
          text={prompts[target]}
          label={'Copy ' + (target === 'vps' ? 'VPS' : target) + ' prompt'}
        />
      </div>
      <p className="setupNote">
        {local
          ? 'Run one project on this computer. Sign in privately while your agent waits.'
          : target === 'team'
            ? 'Use a separate dashboard for independent projects. For one task across repos, choose Local or VPS and link the repos in Knowledge.'
            : 'Your agent installs the service. Share only your browser’s pairing code, then set your passphrase privately.'}
      </p>
      <a href={'/docs/agent-setup#' + target + '-setup'}>
        Step-by-step guide <ArrowRight />
      </a>
    </>
  )
}

const team = [
  [
    'Scout',
    'Triage',
    'I read the issue, check for blockers and ask you about anything unclear.',
    'Should night mode follow the system or use a manual switch?',
  ],
  [
    'Quill',
    'Specification',
    'I turn your answers into a plan with acceptance criteria. You can stop here and change the scope.',
    'Add a switch. Remember the choice on this device. Keep the current default.',
  ],
  [
    'Patch',
    'Implementation',
    'I edit code in a separate Git worktree. Your current checkout stays just as you left it.',
    'The switch is wired up. Try it here.',
  ],
  [
    'Lens',
    'Verification',
    'I check behavior against the spec. With browser verification enabled, I can attach screenshots or a video.',
    'I checked the switch and reloaded the page. The setting stuck.',
  ],
  [
    'Echo',
    'Accessibility',
    'I can work alongside Lens. I check keyboard navigation, labels and focus while Lens checks behavior.',
    'The switch has a visible focus ring and a spoken label.',
  ],
  [
    'Comet',
    'Shipping',
    'I prepare the handoff. With publishing enabled, you can review a draft pull request before anything gets merged.',
    'Draft PR #43 is ready for review.',
  ],
]
const active = [[0], [1], [2], [3, 4], [5]]
const download = 'https://tinydept.dev/v0.3.0.tgz'
const tabs = [
  {
    label: 'Today',
    name: 'today',
    agent: 'Quill',
    heading: 'What needs me first?',
    text: 'Review the sign-in plan first. Voting and profiles both depend on it. Tiny Dept. tracks the merge for you, so those tickets can wait quietly.',
    alt: 'Today shows one sign-in review, two automatic waits, one active check and one completed run.',
    link: 'Find your next decision',
    href: '/docs/review#start-with-today',
  },
  {
    label: 'Work board',
    name: 'board',
    agent: 'Lens',
    heading: 'Who’s working on what?',
    text: 'While sign-in waits, Lens and Echo check a keyboard fix in parallel. Open either agent on the same card to see their latest command, report or browser check.',
    alt: 'Lens and Echo share the card for run 4. Lens is running git diff --check.',
    link: 'Follow a live run',
    href: '/docs/review#watch-the-team-work',
  },
  {
    label: 'Inbox',
    name: 'decision',
    agent: 'Quill',
    heading: 'Can visitors still read the board?',
    text: 'Ask Quill before approving the sign-in plan. The run stays paused while you talk. See which tickets depend on the answer, then approve the plan or send it back.',
    alt: 'Quill’s sign-in plan with a follow-up button and links to the voting and profile runs.',
    link: 'Review a proposal',
    href: '/docs/review#decide-what-kind-of-response-to-give',
  },
  {
    label: 'Project rules',
    name: 'rules',
    agent: 'Scout',
    heading: 'Will they remember next time?',
    text: 'Save “Anyone can read. Only members can vote.” for future specs. Add a separate rule to pause incoming tickets for a human review before anyone edits code.',
    alt: 'Project rules showing a saved sign-in preference and an approval after Spec for automated and agent requests.',
    link: 'Set memory and approvals',
    href: '/docs/design#save-project-memory-and-approval-rules',
  },
  {
    label: 'Reviewers',
    name: 'assign',
    agent: 'Patch',
    heading: 'Who gets the next call?',
    text: 'Hand the sign-in review to Sam in a shared workspace. Sam can ask for changes or approve the stage from the dashboard. The runner owner keeps control of publishing.',
    alt: 'The review owner picker shows Sam, an operator, selected for this run and later stages.',
    link: 'Delegate a review',
    href: '/docs/review#delegate-a-review',
  },
  {
    label: 'All factories',
    name: 'factories',
    agent: 'Comet',
    heading: 'Can the docs team work in parallel?',
    text: 'Yes. Give code changes and docs reviews their own factories in Relay. See both queues in All factories and open For you to review a report.',
    alt: 'The team dashboard shows Relay and Relay docs with separate queues, decisions and default reviewers.',
    link: 'Run multiple factories',
    href: '/docs/team',
  },
  {
    label: 'Repo access',
    name: 'access',
    agent: 'Pixel',
    heading: 'One ticket touches two repos. Who edits what?',
    text: 'Pixel edits the web form and reads the API. Forge handles validation in the API repo. Lens reviews both patches. Each stage gets the access you choose.',
    alt: 'Pixel can edit primary and read api. Forge can edit only api. Lens can read both repositories.',
    link: 'Connect repositories',
    href: '/docs/design#connect-repositories-and-knowledge',
  },
  {
    label: 'Knowledge',
    name: 'knowledge',
    agent: 'Forge',
    heading: 'How does Forge know which IDs to keep?',
    text: 'Give Forge a note to preserve request IDs. Share the API contract with Pixel and Lens. Each run records the notes and file revisions the agents used.',
    alt: 'A written note about request IDs for Backend and a committed file about the response format for Frontend and Inspect.',
    link: 'Assign knowledge to stages',
    href: '/docs/design#assign-knowledge-to-stages',
  },
  {
    label: 'Live preview',
    name: 'preview',
    agent: 'Lens',
    heading: 'Can I try the change before I approve it?',
    text: 'Open Relay in the dashboard. Try the new button on a phone layout, compare it with the patch and send a teammate the same revision to test. Even on a VPS, the app port stays private.',
    alt: 'The Relay feedback board running in Live preview with controls for phone and desktop layouts and a link to the revision.',
    link: 'Preview a change',
    href: '/docs/verification#try-the-app-in-the-dashboard',
  },
]
let audio
function chime(notes) {
  if (!window.AudioContext) return
  audio ??= new AudioContext()
  audio.resume()
  notes.forEach((hz, i) => {
    const at = audio.currentTime + i * 0.08,
      o = audio.createOscillator(),
      gain = audio.createGain()
    o.type = 'square'
    o.frequency.value = hz
    gain.gain.setValueAtTime(0.024, at)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.13)
    o.connect(gain).connect(audio.destination)
    o.start(at)
    o.stop(at + 0.14)
  })
}
function City() {
  return (
    <div className="city" aria-hidden="true">
      <svg viewBox="0 0 640 120" preserveAspectRatio="none" shapeRendering="crispEdges">
        {[0, 1, 2].map((layer) => (
          <g key={layer} fill={['var(--far)', 'var(--mid)', 'var(--near)'][layer]}>
            {Array.from({ length: 32 }, (_, i) => {
              let x = i * 21 - 9 + layer * 3,
                h =
                  34 +
                  Math.floor(17 * Math.cos(i * 3.22 + layer * 80) + 14 * Math.sin(i * 7)) +
                  (35 * Math.abs(i - 16)) / 16 -
                  layer * 12
              return (
                <g key={i} transform={'translate(' + x + ',' + (120 - h) + ')'}>
                  <rect width="22" height="120" />
                  <rect x="3" y="-4" height="5" width="12" />
                  {i % 4 === 0 && <rect x="11" y="-14" width="1" height="12" />}
                  {Array.from({ length: 32 }, (_, a) => (
                    <rect
                      key={a}
                      x={2 + (a % 4) * 5}
                      y={4 + Math.floor(a / 4) * 6}
                      width="3"
                      height="3"
                      fill={(a * i) % 7 < 3 ? 'var(--lit)' : 'var(--glass)'}
                    />
                  ))}
                </g>
              )
            })}
          </g>
        ))}
      </svg>
    </div>
  )
}
const city = <City />
function Sky() {
  return (
    <div className="sky" aria-hidden="true">
      {city}
      {[0, 1, 2, 3].map((i) => (
        <svg key={i} viewBox="0 0 100 32" className={'cloud c' + i} shapeRendering="crispEdges">
          <path
            fill="var(--cloudShadow)"
            d="M1 27h9v-6h8v-6h9V8h6V4h18v5h7v8h5v-4h12v4h6v7h11v4h7v4H1z"
          />
          <path
            fill="var(--cloud)"
            d="M0 26h9v-7h8v-6h9V6h6V1h18v5h7v8h5v-4h12v4h6v8h11v4h7v2H68v-3H47v4H0z"
          />
          <path fill="var(--cloudShadow)" d="M24 26v-3h9v-5h13v6H34v2zM68 21v-3h8v3z" />
        </svg>
      ))}
      <svg className="birds" viewBox="0 0 45 20" shapeRendering="crispEdges" fill="#314467">
        <path d="M0 3h4v2h4V3h4v2H9v2H3V5H0zM18 11h4v2h4v-2h4v2h-3v2h-6v-2h-3zM35 1h3v2h3V1h3v2h-2v2h-5V3h-2Z" />
      </svg>
    </div>
  )
}
function Scene({ night, stage, select, pause, play }) {
  const canvas = useRef(),
    area = useRef(),
    [pet, petCat] = useState(false),
    timer = useRef()
  const acting = active[stage] || []
  useEffect(() => office(canvas.current, night, pause, acting, pet), [night, pause, stage, pet])
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    const el = area.current
    const i = acting.length ? acting.reduce((a, b) => a + b) / acting.length : 2.5
    el.scrollTo({
      left: (el.scrollWidth * (58 + 80 * i)) / 516 - el.clientWidth / 2,
      behavior: pause ? 'instant' : 'smooth',
    })
  }, [stage])
  return (
    <div className="scene" ref={area}>
      <div className="floor">
        <canvas ref={canvas} width="516" height="144" aria-hidden="true" />
        {team.map(([name, role], i) => (
          <button
            key={name}
            className={'staff ' + (acting.includes(i) ? 'working' : '')}
            style={{ left: ((51 + i * 80) * 100) / 516 + '%' }}
            aria-label={'Meet ' + name + ', ' + role}
            onClick={() => select(i)}
          >
            <span>{name}</span>
          </button>
        ))}
        <button
          className="cat"
          aria-label="Pet the office cat"
          onClick={() => {
            petCat(true)
            play([494, 740])
            clearTimeout(timer.current)
            timer.current = setTimeout(() => petCat(false), 2500)
          }}
        >
          {pet && <span>+1 morale</span>}
        </button>
      </div>
    </div>
  )
}
function Demo({ stage, go, night, setNight, revision, revise, autoMode, mode }) {
  const name = stage === 3 ? 'Lens + Echo' : team[active[stage][0]][0]
  return (
    <section className="ticket" aria-label="Interactive demo">
      {stage === 4 && (
        <div className="confetti" aria-hidden="true">
          {Array.from({ length: 48 }, (_, i) => (
            <em
              key={i}
              style={{
                left: ((i * 37) % 100) + '%',
                animationDelay: (i % 12) * 0.08 + 's',
                background: ['#ff693d', '#5afac1', '#bb9aff', '#ffe775'][i % 4],
              }}
            />
          ))}
        </div>
      )}
      <header>
        <span>DEMO &nbsp; / &nbsp; ISSUE #42</span>
        <span>{stage + 1} / 5</span>
        <button aria-label="Exit demo" onClick={() => go(-1)}>
          <X size={18} />
        </button>
      </header>
      <div className="ticketBody" aria-live="polite" aria-atomic="true" key={stage}>
        <div className="who">
          {active[stage].map((i) => (
            <AgentAvatar key={i} name={team[i][0]} size={27} />
          ))}{' '}
          {name} · {stage === 3 ? 'Parallel checks' : team[active[stage][0]][1]}
        </div>
        <h2>
          {
            ['Add dark mode', 'Review the plan', 'Try the change', 'Ready to ship?', 'Draft PR opened!'][
              stage
            ]
          }
        </h2>
        <p>
          {
            [
              team[0][3],
              (autoMode ? 'Start with system colors. ' : 'Keep day mode as the default. ') +
                'Add a switch and remember your choice on this device.',
              revision
                ? 'I added a keyboard shortcut. Press D or try the switch.'
                : 'I added the switch in an isolated worktree. Try it in our office.',
              'Lens checked the saved theme. Echo checked ' +
                (revision ? 'the D shortcut and focus ring.' : 'the label and keyboard focus.'),
              team[5][3] + ' Nothing was sent to GitHub.',
            ][stage]
          }
        </p>
      </div>
      <div className="choices">
        {stage === 0 && (
          <>
            <button
              onClick={() => {
                mode(true)
                go(1)
              }}
            >
              Follow system
            </button>
            <button
              className="hot"
              onClick={() => {
                mode(false)
                go(1)
              }}
            >
              Manual switch
            </button>
          </>
        )}
        {stage === 1 && (
          <>
            <button onClick={() => go(0)}>Revise</button>
            <button
              className="hot"
              onClick={() => {
                setNight(autoMode && matchMedia('(prefers-color-scheme: dark)').matches)
                go(2)
              }}
            >
              Approve plan <Check />
            </button>
          </>
        )}
        {stage === 2 && (
          <>
            <button onClick={() => setNight(!night)}>
              {night ? <Sun /> : <Moon />} {night ? 'Day' : 'Night'} mode
            </button>
            <button className="hot" onClick={() => go(3)}>
              Run checks <ArrowRight />
            </button>
          </>
        )}
        {stage === 3 && (
          <>
            {!revision && (
              <button
                onClick={() => {
                  revise(true)
                  go(2)
                }}
              >
                Add shortcut
              </button>
            )}
            <button className="hot" onClick={() => go(4)}>
              Approve draft PR <Check />
            </button>
          </>
        )}
        {stage === 4 && (
          <>
            <button onClick={() => go(0)}>
              <ArrowCounterClockwise /> Replay
            </button>
            <button className="hot" onClick={() => go(-1)}>
              Back to office
            </button>
          </>
        )}
      </div>
    </section>
  )
}
// Stop pending media range reads before the object URL is revoked.
function attachPlayer(video) {
  return () => {
    video.pause()
    video.removeAttribute('src')
    video.load()
  }
}

// Static hosting may return the full MP4 even for a range request.
// A local object URL supports scrubbing in both directions in that case.
function LaunchFilm() {
  const [url, setUrl] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    let source
    async function load() {
      try {
        const response = await fetch('/launch.mp4', { signal: controller.signal })
        if (!response.ok) throw Error('Film unavailable')
        const blob = await response.blob()
        if (controller.signal.aborted) return
        source = URL.createObjectURL(blob)
        setUrl(source)
      } catch {
        if (!controller.signal.aborted) setFailed(true)
      }
    }
    load()
    return () => {
      controller.abort()
      if (source) URL.revokeObjectURL(source)
    }
  }, [])
  if (failed || !url)
    return (
      <div className="filmStatus" role="status">
        <img src="/mark.svg" alt="" />
        {failed ? (
          <a href="/launch.mp4">
            Open the MP4 directly <ArrowUpRight />
          </a>
        ) : (
          'Loading film…'
        )}
      </div>
    )
  return (
    <video
      ref={attachPlayer}
      controls
      autoPlay
      playsInline
      src={url}
      aria-label="How Tiny Dept. works"
      onError={() => setFailed(true)}
    />
  )
}
function App() {
  const [night, setNight] = useState(() => {
      try {
        return localStorage.getItem('tinydept.sky') === 'night'
      } catch {
        return false
      }
    }),
    [sound, setSound] = useState(false),
    [pause, setPause] = useState(matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [stage, step] = useState(-1),
    [modal, show] = useState(null),
    [revision, revise] = useState(false),
    [autoMode, mode] = useState(false)
  const [copied, setCopy] = useState(''),
    [tab, setTab] = useState(0)
  const entered = useRef(false),
    dialog = useRef(),
    timer = useRef(),
    start = useRef(),
    board = useRef()
  useEffect(() => {
    // On a direct link the browser can look for the fragment before React mounts.
    const hash = location.hash
    const section = hash && document.getElementById(hash.slice(1))
    if (!section) return
    document.fonts.ready.then(() => {
      if (location.hash === hash && section.isConnected) section.scrollIntoView()
    })
  }, [])
  useEffect(() => {
    try {
      localStorage.setItem('tinydept.sky', night ? 'night' : 'day')
    } catch {}
  }, [night])
  const play = (notes = [523, 659]) => {
    if (sound) chime(notes)
  }
  function go(s) {
    entered.current = true
    if (s !== stage) play(s === 4 ? [392, 523, 659, 784, 1047] : undefined)
    if (s <= 0) revise(false)
    step(s)
  }
  useEffect(() => {
    if (stage < 0) {
      if (entered.current) start.current.focus({ preventScroll: true })
    } else board.current.querySelector('.ticket header button').focus({ preventScroll: true })
    if (!revision || stage !== 2) return
    const shortcut = (e) => {
      if (!dialog.current.open && e.key === 'd' && !e.ctrlKey && !e.metaKey && !e.altKey)
        setNight((n) => !n)
    }
    addEventListener('keydown', shortcut)
    return () => removeEventListener('keydown', shortcut)
  }, [stage, revision])
  useEffect(() => {
    if (modal !== null) {
      dialog.current.showModal()
      play()
    }
  }, [modal])
  async function copy() {
    try {
      await navigator.clipboard.writeText(__CLI__)
      setCopy('Copied!')
      play([659, 880])
    } catch {
      show('install')
    }
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopy(''), 2200)
  }
  return (
    <main className={(night ? 'night ' : '') + (pause ? 'paused' : '')}>
      <div className="hero" ref={board}>
        <Sky />
        <nav aria-label="Main">
          <a href="/" className="brand">
            <img src="/mark.svg" width="38" height="36" alt="" />
            Tiny Dept.
          </a>
          <div className="navLinks">
            <a href="#inside" className="tourLink">
              Product tour
            </a>
            <a href="/playbooks" className="playLink">
              Playbooks
            </a>
            <a href="/docs">
              Docs <ArrowUpRight weight="bold" />
            </a>
            <div className="tools">
              <button
                aria-label={sound ? 'Mute' : 'Turn on sound'}
                title="Sound"
                onClick={() => {
                  if (!sound) chime([523, 659, 784])
                  setSound(!sound)
                }}
              >
                {sound ? <SpeakerHigh /> : <SpeakerSlash />}
              </button>
              <button
                aria-label={night ? 'Switch to day' : 'Switch to night'}
                title="Lighting"
                onClick={() => {
                  setNight(!night)
                  play()
                }}
              >
                {night ? <Sun /> : <Moon />}
              </button>
              <button
                aria-label={pause ? 'Play animations' : 'Pause animations'}
                title="Motion"
                onClick={() => setPause(!pause)}
              >
                {pause ? <Play /> : <Pause />}
              </button>
            </div>
          </div>
        </nav>
        <div className="pitch">
          {stage === -1 ? (
            <div className="intro">
              <a className="eyebrow" href="https://www.npmjs.com/package/tinydept">
                <i /> V{__VERSION__} · PUBLIC BETA · NPM ↗
              </a>
              <h1>
                <span className="spark" aria-hidden="true" />
                Tiny Dept<span className="dot">.</span>
                <span className="spark" aria-hidden="true" />
              </h1>
              <p>
                Put your coding agents on shift.
                <br />
                From GitHub issue to draft PR <span>with Claude Code or Codex.</span>
              </p>
              <div className="actions">
                <button
                  className="hot film"
                  onClick={() => show('film')}
                  aria-haspopup="dialog"
                  aria-describedby="film-duration"
                >
                  <span className="reel" aria-hidden="true">
                    <Play weight="fill" />
                  </span>
                  See how it works
                  <span className="duration" aria-hidden="true">
                    0:36
                  </span>
                </button>
                <span id="film-duration" hidden>
                  Play a 36-second video
                </span>
                <button className="try" ref={start} onClick={() => go(0)}>
                  <GameController weight="bold" />
                  Try demo
                </button>
                <button className="cli" onClick={copy} aria-label={'Copy ' + __CLI__}>
                  <span aria-hidden="true">❯</span> <code aria-live="polite">{copied || __CLI__}</code>
                  {copied ? <Check /> : <Copy />}
                </button>
              </div>
              <div className="setupShortcuts">
                <button className="agentSetupLink" onClick={() => show('agent')} aria-haspopup="dialog">
                  <Robot weight="bold" /> Set up with your agent <ArrowRight weight="bold" />
                </button>
                <a href="/docs/license">Personal use only</a>
              </div>
            </div>
          ) : (
            <Demo {...{ stage, go, night, setNight, revision, revise, autoMode, mode }} />
          )}
        </div>
        <Scene {...{ night, stage, pause, play }} select={show} />
        <div className="ticker">
          <span>
            <i />
            {stage < 0 ? '6 demo agents' : 'Demo in progress'}
          </span>
          <span className="hint">
            <span className="swipe">Swipe to meet the team</span>
            <span className="meet">Meet the team at their desks</span>
          </span>
          <a href="#inside">
            Product tour <CaretDown weight="bold" />
          </a>
        </div>
      </div>
      <section id="inside" aria-labelledby="tour-heading">
        <div className="explore">
          <LayoutExample />
          <ShiftExample />
          <div className="tourHeader">
            <div>
              <small>INSIDE THE APP &nbsp; / &nbsp; RELAY EXAMPLE</small>
              <h2 id="tour-heading">
                Your team at work<span>.</span>
              </h2>
            </div>
            <a href="/docs/quickstart">
              Try a practice run <ArrowUpRight />
            </a>
          </div>
          <div className="tabs" role="group" aria-label="Explore the dashboard">
            {tabs.map(({ label }, i) => (
              <button
                key={label}
                onClick={() => {
                  setTab(i)
                  play()
                }}
                aria-pressed={tab === i}
                aria-controls="tour-panel"
              >
                <b>0{i + 1}</b>
                {label}
              </button>
            ))}
          </div>
          <div className="tourPanel" id="tour-panel">
            <div className="tourCopy" aria-live="polite" aria-atomic="true">
              <AgentAvatar name={tabs[tab].agent} size={50} />
              <h3>{tabs[tab].heading}</h3>
              <p>{tabs[tab].text}</p>
              <a href={tabs[tab].href}>
                {tabs[tab].link} <ArrowRight />
              </a>
            </div>
            <button
              className="capture"
              aria-label="Enlarge dashboard screenshot"
              aria-haspopup="dialog"
              onClick={() => show('capture')}
            >
              <GuideScreen key={tab} name={tabs[tab].name} alt={tabs[tab].alt} />
            </button>
          </div>
          <SuiteExample />
          <VerificationExample />
          <section className="workflowExample" aria-labelledby="workflow-heading">
            <div>
              <small>BLUEPRINT DESIGNER &nbsp; / &nbsp; RELAY EXAMPLE</small>
              <h2 id="workflow-heading">
                One repo. Two factories<span>.</span>
              </h2>
              <p>
                Keep your engineering pipeline. Give docs their own agents, queue and Inbox. Open{' '}
                <b>All factories → New factory</b> and choose <b>Describe your workflow</b>. Paste the
                example or use a voice note where available, then review the draft.
              </p>
              <a href="/docs/team#add-a-factory-to-an-existing-project">
                Add a second factory <ArrowRight weight="bold" />
              </a>
            </div>
            <div className="workflowNote">
              <strong>
                <AgentAvatar name="Quill" size={34} /> Describe your workflow
              </strong>
              <p>{workflow}</p>
              <div>
                <CopyText text={workflow} label="Copy example" />
                <a href="/docs/setup#try-a-read-only-documentation-factory">
                  Try it step by step <ArrowUpRight />
                </a>
              </div>
            </div>
          </section>
        </div>
      </section>
      <section className="fieldTest" aria-labelledby="field-heading">
        <div className="report">
          <div className="reportCopy">
            <small>RELAY / FIELD TEST · V0.2.7</small>
            <h2 id="field-heading">
              10 GitHub issues.
              <br />
              10 draft PRs.
            </h2>
            <p>
              We supervised up to three runs at once. The combined changes passed 98 tests. A manual
              check caught a keyboard bug that two agents missed.
            </p>
            <div className="reportLinks">
              <a href="/docs/relay">
                Read the field test <ArrowRight weight="bold" />
              </a>
              <a href="/playbooks/solo-founder#queue">
                Try the keyboard bug <ArrowRight weight="bold" />
              </a>
            </div>
            <details className="behaviorExample">
              <summary>How to keep this bug from coming back</summary>
              <p>
                In <b>Knowledge → Behavior checks</b>, give the review stage a check for a three-item
                queue. Tab to Next and press Enter twice. When Next becomes disabled, Previous should
                have focus. Repeat in reverse.
              </p>
              <p>
                Ask for a focus assertion at each end and a recording of this patch. The item count alone
                can look right. An owner approves the instructions for future runs. Configure required
                tests separately.
              </p>
              <a href="/docs/shifts#turn-a-correction-into-a-behavior-check">
                Review behavior checks <ArrowRight weight="bold" />
              </a>
            </details>
          </div>
          <div className="receipt">
            <div className="receiptTop">
              <AgentAvatar name="Lens" size={46} />
              Review log <span>RELAY / 07</span>
            </div>
            <ol>
              <li>
                <b>01</b>
                <div>
                  <strong>Lens and Echo passed the change.</strong>The triage queue worked in their
                  checks.
                </div>
              </li>
              <li>
                <b>02</b>
                <div>
                  <strong>The operator tried the last item.</strong>Next became disabled. Keyboard focus
                  disappeared.
                </div>
              </li>
              <li>
                <b>03</b>
                <div>
                  <strong>Patch revised the code.</strong>Focus moved to Previous. The operator retested
                  both ends before approving the draft.
                </div>
              </li>
            </ol>
          </div>
        </div>
      </section>
      <section className="getStarted" aria-labelledby="get-started-title">
        <div>
          <small>GET STARTED &nbsp; / &nbsp; V{__VERSION__}</small>
          <h2 id="get-started-title">
            Bring your own repo<span>.</span>
          </h2>
          <p>
            Start with a small fix you can check yourself. The wizard can install Claude Code, Codex and
            GitHub CLI. Sign in privately and choose when the team should pause for you.
          </p>
          <button onClick={() => show('agent')} aria-haspopup="dialog">
            <Robot weight="bold" /> Copy a setup prompt <ArrowRight />
          </button>
        </div>
        <div className="setupLinks">
          <a href="/docs/setup">
            <Desktop />
            <span>
              <strong>On your computer</strong>Run <code>npx tinydept</code> in a trusted Git project.
            </span>
            <ArrowUpRight />
          </a>
          <a href="/docs/self-hosting">
            <HardDrives />
            <span>
              <strong>On a Linux VPS</strong>Keep all your project’s factories running when your laptop
              is closed.
            </span>
            <ArrowUpRight />
          </a>
          <a href="/docs/team">
            <Stack />
            <span>
              <strong>Across projects</strong>Use <code>npx tinydept team</code> for one dashboard with
              independent projects.
            </span>
            <ArrowUpRight />
          </a>
        </div>
      </section>
      <footer>
        <a href="/" className="brand">
          <img src="/mark.svg" width="36" alt="" />
          Tiny Dept.
        </a>
        <a href="/playbooks">Playbooks</a>
        <a href="/docs/setup">Setup</a>
        <a href="/docs/cli">CLI</a>
        <a href="/docs/team">Teams</a>
        <a href="/docs/changes">Release notes</a>
        <a href="/docs/license">License</a>
        <a href="/docs/feedback">Feedback</a>
        <a href="/docs/feedback#report-a-security-issue-privately">Security</a>
        <a href="/docs/integrations">Integrations</a>
        <button onClick={() => show('install')}>
          Install <ArrowUpRight />
        </button>
      </footer>
      <dialog
        ref={dialog}
        className={
          modal === 'capture'
            ? 'media tourZoom'
            : modal === 'film'
              ? 'media'
              : modal === 'agent'
                ? 'setupDialog'
                : ''
        }
        aria-label={
          typeof modal === 'number'
            ? team[modal][0]
            : modal === 'film'
              ? 'How Tiny Dept. works'
              : modal === 'capture'
                ? tabs[tab].label + ' screenshot'
                : modal === 'agent'
                  ? 'Set up with your agent'
                  : 'Tiny Dept.'
        }
        onClose={(e) => {
          if (e.target === e.currentTarget) show(null)
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current.close()
        }}
      >
        {modal !== null && (
          <article>
            <button className="close" aria-label="Close" onClick={() => dialog.current.close()}>
              <X weight="bold" />
            </button>
            {modal === 'film' ? (
              <LaunchFilm />
            ) : modal === 'capture' ? (
              <GuideScreen name={tabs[tab].name} alt={tabs[tab].alt} loading="eager" />
            ) : modal === 'agent' ? (
              <AgentSetup />
            ) : modal === 'install' ? (
              <>
                <small>SETUP &nbsp; / &nbsp; V{__VERSION__}</small>
                <h2>Clock in.</h2>
                <p>
                  Open a terminal in a Git repo with a commit. Use macOS or Linux with Node.js 24+, npm,
                  Git and tar. The setup wizard can install Claude Code, Codex and GitHub CLI for you.
                  Use Tiny Dept. for personal, noncommercial projects only.
                </p>
                <code>{__CLI__}</code>
                <a href="/docs/license">
                  Personal use license <ArrowRight />
                </a>
                <a href="/docs/agent-setup">
                  Set up with your agent <ArrowRight />
                </a>
                <a href="/docs/setup">
                  Setup guide <ArrowRight />
                </a>
                <a href="/docs/self-hosting#native-agents-for-one-owner">
                  Set up a personal VPS <ArrowRight />
                </a>
                <a href="/docs/team">
                  Run multiple factories <ArrowRight />
                </a>
                <details>
                  <summary>Legacy downloads</summary>
                  <a href={download} download>
                    Original v0.3.0 archive <ArrowRight />
                  </a>
                  <a href={download + '.sha256'}>SHA-256 checksum</a>
                </details>
              </>
            ) : (
              <>
                <small>STAFF BADGE &nbsp; / &nbsp; 0{modal + 1}</small>
                <AgentAvatar name={team[modal][0]} size={86} />
                <h2>{team[modal][0]}</h2>
                <b>{team[modal][1]}</b>
                <p>{team[modal][2]}</p>
                <button className="hot" onClick={() => show((modal + 1) % team.length)}>
                  Meet {team[(modal + 1) % team.length][0]} <ArrowRight />
                </button>
              </>
            )}
          </article>
        )}
      </dialog>
    </main>
  )
}
createRoot(document.getElementById('root')).render(<App />)
