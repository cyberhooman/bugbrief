import { useRef, useState } from 'react'
import {
  ArrowRight,
  BookMarked,
  Check,
  Clipboard,
  Download,
  FileArchive,
  FileText,
  FolderClosed,
  ImageOff,
  LoaderCircle,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { toMarkdown, type Report } from '../engine/agent.ts'
import type { Saved } from '../engine/library.ts'
import { save } from '../engine/library.ts'
import { flatten, type Evidence } from '../engine/evidence.ts'
import { sendBox } from '../engine/guides.ts'
import { archive, cleanReport, copyText, download, stem } from '../engine/export.ts'
import { BoxMark, Modal } from './Elements.tsx'
import { Shot } from './Evidence.tsx'
import { ReportBody } from './Report.tsx'

type Mode = 'download' | 'save' | 'box' | 'markdown'
export function Review({
  report,
  image,
  counts,
  box,
  initial,
  close,
  finish,
  editImage,
  profile,
}: {
  profile?: Saved['profile']
  report: Report
  image?: Evidence
  counts: Saved['counts']
  box: boolean
  initial: Mode
  close: () => void
  finish: (result: string) => void
  editImage: () => void
}) {
  const [mode, set] = useState<Mode>(initial),
    [busy, work] = useState(false),
    [include, attach] = useState(!!image)
  const [verified, confirm] = useState(false),
    [error, fail] = useState('')
  const request = useRef(crypto.randomUUID())
  const withShot = !!image && include && mode !== 'markdown'
  const options = [
    {
      id: 'download',
      icon: <FileArchive />,
      name: 'ZIP bundle',
      action: 'Download ZIP',
      description: 'Markdown, printable HTML' + (withShot ? ' and a flattened PNG' : '') + '.',
    },
    {
      id: 'markdown',
      icon: <FileText />,
      name: 'Markdown',
      action: 'Download Markdown',
      description: 'Text only. No images or raw notes.',
    },
    {
      id: 'save',
      icon: <BookMarked />,
      name: 'Save here',
      action: 'Save brief',
      description: 'Keep this reviewed version in your browser on this device.',
    },
    ...(box
      ? [
          {
            id: 'box',
            icon: <BoxMark />,
            name: 'Box',
            action: 'Upload to Box',
            description:
              'Upload one ZIP to the configured Box folder. Anyone with access to that folder can read it.',
          },
        ]
      : []),
  ] as const
  const destination = options.find((o) => o.id === mode) ?? options[0]
  async function go() {
    if (busy || !verified || (mode === 'box' && !box)) return
    work(true)
    fail('')
    try {
      const png = withShot ? await flatten(image) : undefined
      const cleaned = cleanReport(report)
      if (mode === 'save') {
        await save({
          id: request.current,
          report: cleaned,
          png,
          savedAt: Date.now(),
          profile,
          counts: { text: counts.text, image: withShot ? counts.image : 0 },
        })
        finish('Saved in this browser')
      } else if (mode === 'markdown') {
        download(new Blob([toMarkdown(cleaned)], { type: 'text/markdown' }), stem(cleaned) + '.md')
        finish('Markdown download started')
      } else {
        const zip = await archive(cleaned, png)
        if (mode === 'download') {
          download(zip, stem(cleaned) + '.zip')
          finish('ZIP download started')
        } else {
          const id = await sendBox(zip, request.current)
          finish('Saved in Box · file ' + id)
        }
      }
    } catch (err) {
      fail(
        mode === 'box' && err instanceof Error
          ? err.message
          : 'Could not finish. Try a smaller image or download Markdown.',
      )
      work(false)
    }
  }
  return (
    <Modal
      title="Review & export"
      subtitle="This is exactly what goes in the report. Check for anything the automatic masks missed."
      close={() => {
        if (!busy) close()
      }}
      wide
      className="review"
    >
      <div className="review-body">
        <div className="review-content">
          <ReportBody report={cleanReport(report)} />
          {image && withShot && (
            <div className="export-image">
              <Shot value={image} />
              <button className="text-link" disabled={busy} onClick={editImage}>
                Adjust masks
              </button>
            </div>
          )}
          {image && !withShot && (
            <span className="excluded">
              <ImageOff size={16} />
              Screenshot excluded
            </span>
          )}
        </div>
        <div className="export-prefs">
          <h3>Destination</h3>
          <div className="destinations">
            {options.map((opt) => (
              <button
                aria-pressed={mode === opt.id}
                disabled={busy}
                key={opt.id}
                onClick={() => {
                  set(opt.id as Mode)
                  confirm(false)
                  fail('')
                }}
              >
                {opt.icon}
                {opt.name}
                {mode === opt.id && <Check size={16} />}
              </button>
            ))}
          </div>
          <p>{destination.description}</p>
          {image && mode !== 'markdown' && (
            <label className="check">
              <input
                type="checkbox"
                checked={include}
                disabled={busy}
                onChange={(e) => {
                  attach(e.target.checked)
                  confirm(false)
                }}
              />
              Include screenshot
            </label>
          )}
          <div className="notice">
            <ShieldCheck size={18} />
            <span>Raw notes, original image files and source links are excluded.</span>
          </div>
          <label className="check agree">
            <input
              type="checkbox"
              checked={verified}
              disabled={busy}
              onChange={(e) => confirm(e.target.checked)}
            />
            I checked the report{withShot ? ' and image' : ''} for private details.
          </label>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button className="btn primary go" disabled={!verified || busy} onClick={go}>
            {busy ? (
              <LoaderCircle className="spin" size={18} />
            ) : mode === 'save' ? (
              <BookMarked size={18} />
            ) : (
              <Download size={18} />
            )}
            {busy ? 'Working…' : destination.action}
          </button>
        </div>
      </div>
    </Modal>
  )
}
export function Library({
  items,
  view,
  back,
  configure,
  count,
}: {
  configure: () => void
  count: number
  items: Saved[]
  view: (id: string) => void
  back: () => void
}) {
  const [q, search] = useState('')
  const filtered = items.filter((b) =>
    Object.values(b.report).join(' ').toLowerCase().includes(q.trim().toLowerCase()),
  )
  return (
    <section className="library">
      <div className="desk-heading">
        <h1>Saved briefs</h1>
        <label className="search">
          <Search size={18} />
          <input
            type="search"
            placeholder="Search saved reports"
            aria-label="Search saved reports"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      </div>
      {items.length > 0 && (
        <div className="history-banner">
          <div>
            <strong>{count ? count + ' approved for comparison' : 'Build a case history'}</strong>
            <p>Choose patterns to reuse without copying earlier notes or images.</p>
          </div>
          <button className="btn subtle" onClick={configure}>
            Manage history
          </button>
        </div>
      )}
      {filtered.length ? (
        <div className="library-grid">
          {filtered.map((b) => (
            <button className="card saved" key={b.id} onClick={() => view(b.id)}>
              <span className="eyebrow">
                <FileText size={16} />
                {new Date(b.savedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}
              </span>
              <b>{b.report.title || 'Untitled bug report'}</b>
              <span>{b.report.observed || b.report.steps || b.report.context}</span>
              <small>
                {b.png ? '1 screenshot · ' : ''}Saved on this device <ArrowRight size={16} />
              </small>
            </button>
          ))}
        </div>
      ) : (
        <div className="blank card">
          <FolderClosed size={41} strokeWidth={1.5} />
          <h3>{items.length ? 'No matching briefs' : 'No saved briefs yet'}</h3>
          <p>
            {items.length
              ? 'Try a shorter phrase.'
              : 'Choose Save here during review to keep a copy on this device.'}
          </p>
          <button className="btn subtle" onClick={() => (items.length ? search('') : back())}>
            {items.length ? 'Clear search' : 'Go to workspace'}
          </button>
        </div>
      )}
    </section>
  )
}
export function Past({
  item,
  close,
  remove,
  notify,
}: {
  item: Saved
  close: () => void
  remove: () => void
  notify: (s: string) => void
}) {
  const [confirm, ask] = useState(false)
  const [copied, set] = useState(false)
  async function get() {
    try {
      download(await archive(item.report, item.png), stem(item.report) + '.zip')
    } catch {
      notify('Could not create the file.')
    }
  }
  return (
    <Modal
      title="Saved brief"
      subtitle={`Stored on this device · ${new Date(item.savedAt).toLocaleString()}`}
      close={close}
    >
      <div className="past-content">
        <ReportBody report={item.report} />
        {item.png && <img className="past-shot" alt="Saved screenshot" src={item.png} />}
      </div>
      <div className="modal-foot past-foot">
        {confirm ? (
          <>
            <span>Delete this local copy?</span>
            <button className="btn subtle" onClick={() => ask(false)}>
              Keep
            </button>
            <button className="btn danger" onClick={remove}>
              Delete
            </button>
          </>
        ) : (
          <>
            <button className="icon delete" aria-label="Delete brief" onClick={() => ask(true)}>
              <Trash2 size={18} />
            </button>
            <button
              className="btn subtle"
              onClick={() =>
                copyText(toMarkdown(item.report))
                  .then(() => set(true))
                  .catch(() => notify('Clipboard unavailable'))
              }
            >
              {copied ? <Check size={16} /> : <Clipboard size={16} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button className="btn primary" onClick={get}>
              <Download size={17} />
              Download ZIP
            </button>
          </>
        )}
      </div>
    </Modal>
  )
}
