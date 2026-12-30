import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import {
  Check,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  FilePenLine,
  FolderClosed,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react'
import { samples, type SampleID } from '../engine/examples.ts'
import { labels, requirements } from '../engine/agent.ts'
import type { Index } from '../../shared/casebook.ts'
import type { Capabilities } from '../engine/guides.ts'

export function Modal({
  title,
  subtitle,
  children,
  close,
  wide = false,
  className = '',
}: {
  title: string
  subtitle?: string
  children: ReactNode
  close: () => void
  wide?: boolean
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null),
    titleId = useId()
  useEffect(() => {
    const dialog = ref.current!
    const prev = document.body.style.overflow
    dialog.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      dialog.close()
      document.body.style.overflow = prev
    }
  }, [])
  return (
    <dialog
      className={`modal ${wide ? 'wide' : ''} ${className}`}
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const rect = ref.current.getBoundingClientRect()
          if (
            e.clientX < rect.left ||
            e.clientX > rect.right ||
            e.clientY < rect.top ||
            e.clientY > rect.bottom
          )
            close()
        }
      }}
    >
      <div className="modal-header">
        <div>
          <h2 id={titleId}>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <button className="icon" aria-label="Close dialog" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  )
}
export function Brand() {
  return (
    <span className="brand">
      <img src="/mark.svg" alt="" width={40} height={40} />
      BugBrief <span className="ai">AI</span>
    </span>
  )
}
export function BoxMark() {
  return (
    <span aria-hidden="true" className="boxmark">
      box
    </span>
  )
}
export function Header({
  saved,
  tab,
  view,
  help,
  box,
  cap,
}: {
  saved: number
  tab: string
  view: (s: 'desk' | 'saved') => void
  help: () => void
  box: () => void
  cap: Capabilities
}) {
  return (
    <header className="masthead">
      <div className="mast-inner">
        <button className="bare" title="Workspace home" onClick={() => view('desk')}>
          <Brand />
        </button>
        <nav aria-label="Main">
          <button aria-current={tab === 'desk' ? 'page' : undefined} onClick={() => view('desk')}>
            <FilePenLine size={17} />
            Workspace
          </button>
          <button aria-current={tab === 'saved' ? 'page' : undefined} onClick={() => view('saved')}>
            <FolderClosed size={18} />
            Saved briefs <span className="count">{saved}</span>
          </button>
        </nav>
        <aside>
          <button className="quiet privacy" onClick={help}>
            <ShieldCheck size={17} />
            {cap.mode === 'local' ? 'On-device' : 'Privacy'}
          </button>
          <i />
          <button className="box-btn" onClick={box} aria-label="Box connection">
            <BoxMark />
            <span className={'status-dot ' + (cap.library === 'box' || cap.archive ? 'good' : '')} />
          </button>
          <button className="icon" aria-label="How BugBrief works" onClick={help}>
            <CircleHelp size={20} />
          </button>
        </aside>
      </div>
    </header>
  )
}
export function Picker({
  sample,
  onPick,
  onNew,
}: {
  sample?: SampleID
  onPick: (id: SampleID) => void
  onNew: () => void
}) {
  const [open, setOpen] = useState(false)
  const group = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onOutside = (e: PointerEvent) => {
      if (!group.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onOutside)
    return () => document.removeEventListener('pointerdown', onOutside)
  }, [open])
  return (
    <div className="picker-bar">
      <div
        className="picker"
        ref={group}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false)
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
        }}
      >
        <button type="button" className="btn subtle" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className="sample-dot" />
          {sample ? (
            <>
              <span className="prefix">Example</span>
              {samples.find((s) => s.id === sample)?.label}
            </>
          ) : (
            'Load example'
          )}
          <ChevronDown size={16} />
        </button>
        {open && (
          <div className="pop">
            <div className="eyebrow">Fictional examples</div>
            {samples.map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  onPick(s.id)
                  setOpen(false)
                }}
              >
                <span>
                  {s.label}
                  <small>{s.category}</small>
                </span>
                {sample === s.id && <Check size={16} />}
              </button>
            ))}
          </div>
        )}
      </div>
      <button className="btn primary" onClick={onNew}>
        <Plus size={18} />
        New brief
      </button>
    </div>
  )
}
export function Trail() {
  return (
    <svg aria-hidden="true" className="trail" width="130" height="62" viewBox="0 0 130 62" fill="none">
      <path
        d="M2 45C17 49 56 44 57 23C58 5 33 14 40 31C47 49 76 51 95 27"
        stroke="#70827a"
        strokeDasharray="4 5"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <g transform="translate(109 18) rotate(35)">
        <g stroke="currentColor" strokeWidth="1.85" strokeLinecap="round">
          <path d="M-4-8L-7-13M4-8L7-13M-9-1L-13-3M9-1L13-3M-9 4L-13 6M9 4L13 6M-6 9L-8 13M6 9L8 13" />
          <ellipse rx="5.5" ry="5" cy="-6" fill="currentColor" />
          <ellipse rx="9" ry="9.4" cy="2" fill="#ff704e" />
          <path d="M0-6V11" />
        </g>
        <circle cx="-4.3" cy=".5" r="1.6" fill="currentColor" />
        <circle cx="4" cy="4.5" r="1.8" fill="currentColor" />
        <circle cx="-3.5" cy="6" r="1.1" fill="currentColor" />
        <circle cx="4" cy="-2" r="1.2" fill="currentColor" />
      </g>
    </svg>
  )
}
export function GuideModal({
  close,
  cap,
  box,
  topic,
  known,
  connected,
  index,
  planning,
  reload,
}: {
  index: Index | null
  planning: boolean
  reload: () => void
  close: () => void
  cap: Capabilities
  box: boolean
  topic: string
  known: number
  connected: boolean
}) {
  return (
    <Modal title={box ? 'Box connection' : 'How BugBrief works'} close={close}>
      <div className="explain">
        {box ? (
          <>
            <div className="box-status">
              <BoxMark />
              <b>
                {cap.archive
                  ? 'Private archive enabled'
                  : cap.library === 'box'
                    ? 'Read-only guides connected'
                    : cap.library === 'unavailable'
                      ? 'Box guide unavailable'
                      : cap.mode === 'local'
                        ? 'Local workspace'
                        : 'Using built-in guides'}
              </b>
            </div>
            <p>
              {cap.library === 'box'
                ? 'Your Sprite reads an approved casebook from Box and selects earlier reports for this topic. It sends back the comparison cases and checks. The browser evaluates your answers locally.'
                : index?.kind === 'reviewed'
                  ? 'The browser compares your report with the selected cases on this device. No personal history is sent to the planner.'
                  : 'Here the planner uses a built-in guide and fictional case history. You can save a reviewed brief on this device or download a ZIP.'}
            </p>
            <div className="edition">
              <div>
                {planning ? (
                  'Checking guide…'
                ) : index ? (
                  <>
                    <b>
                      {index.kind === 'example' ? 'Example history' : 'Reviewed history'} · v
                      {index.revision}
                    </b>
                    <span>
                      {index.total} approved cases ·{' '}
                      {new Set(index.groups.flatMap((g) => g.cases.map((c) => c.ref))).size} in {topic}
                    </span>
                  </>
                ) : (
                  <b>Questions only · no case history</b>
                )}
              </div>
              <button className="btn subtle" disabled={planning} onClick={reload}>
                Reload guide
              </button>
            </div>
            <div className="packet">
              <div className="eyebrow">
                {connected
                  ? cap.mode === 'local'
                    ? 'Local planner request'
                    : 'Sprite planner request'
                  : 'On-device plan'}
              </div>
              <code>{JSON.stringify({ topic, known })}</code>
              <div>
                {[...requirements, 'context' as const].map((field, i) => (
                  <span key={field} className={known & (1 << i) ? 'filled' : ''}>
                    <CheckCircle2 size={13} />
                    {field === 'context' ? 'Guide answered' : labels[field]}
                  </span>
                ))}
              </div>
              <small>
                Only the topic and completion flags go into a question request. The answer values, text
                and screenshots stay in this browser.
              </small>
            </div>
            <p>
              {cap.archive
                ? 'Choosing Box during export will send one approved ZIP to the configured folder. The archive includes the finished report and any included screenshot.'
                : 'To enable private exports, run the server on a private Fly.io Sprite and give it access to a Box connector. Public demos cannot write to Box.'}
            </p>
            <a
              className="text-link"
              rel="noreferrer"
              target="_blank"
              href="https://docs.fly.io/sprites/sprites-2/connectors"
            >
              Read the Fly.io connector guide ↗
            </a>
          </>
        ) : (
          <>
            <h3>1. Bring the messy version</h3>
            <p>
              Paste English feedback, select a fictional example or attach a screenshot. A small local
              classifier and text rules sort the original sentences into a report. Select a section to
              inspect its source.
            </p>
            <h3>2. Check the details</h3>
            <p>
              BugBrief asks about missing evidence and compares the symptoms with approved cases. Select
              View evidence to see what matched and which cases were set aside. Checkout answers can
              change the next question and suggested title. Earlier cases cannot prove the cause.
            </p>
            <h3>3. Review before sharing</h3>
            <p>
              Edit any section to correct mistakes. Changing the notes resets edits and answers after
              confirmation. Common identifiers get masked in the draft. Mark any other text with double
              brackets, like <code>[[a private name]]</code>. Drag over pixels in a screenshot to cover
              them. Automatic detection can miss things.
            </p>
            <h3>Where your data goes</h3>
            <p>
              Notes and screenshots are processed in your browser. The planner receives a broad topic and
              flags for completed fields. It uses these to choose a question. No note text or pixels go
              to the planner. Saved briefs stay in this browser until deleted or site storage is cleared.
              Only a private workspace can send a reviewed ZIP to Box.
            </p>
          </>
        )}
      </div>
      <div className="modal-foot">
        <button className="btn primary" onClick={close}>
          Got it
        </button>
      </div>
    </Modal>
  )
}
