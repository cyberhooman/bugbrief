import { useState, type ReactNode } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Check,
  CircleCheck,
  CircleX,
  Clipboard,
  Clock3,
  CornerDownLeft,
  FileCheck2,
  FileText,
  Highlighter,
  Layers,
  ListOrdered,
  MonitorSmartphone,
  Pencil,
  Quote,
  RefreshCcw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import {
  fields,
  labels,
  questions,
  type Draft,
  type Edits,
  type Field,
  type Report,
} from '../engine/agent.ts'
import { mask } from '../engine/privacy.ts'
import type { Guide } from '../engine/guides.ts'
import { Modal } from './Elements.tsx'

type SectionProps = { field: Field; icon: ReactNode; report: Report; inspect?: (key: Field) => void }
function Section({ field, report, icon, inspect }: SectionProps) {
  if (!report[field] && (!inspect || field === 'context')) return null
  const filled = !!report[field]
  const child = (
    <>
      <span className={'section-label ' + field}>
        {icon}
        {labels[field]}
        {inspect && <span className="cite">{filled ? <Quote size={13} /> : <Pencil size={13} />}</span>}
      </span>
      {!filled ? (
        <span className="empty-field">
          Add {field === 'steps' ? 'steps' : labels[field].toLowerCase()}…
        </span>
      ) : field === 'steps' ? (
        <span className="steps-list">
          {report.steps
            .split('\n')
            .filter((s) => s.trim())
            .map((s, i) => (
              <span className="step" key={i}>
                <span>{i + 1}</span>
                {s}
              </span>
            ))}
        </span>
      ) : (
        <span className="section-text">{report[field]}</span>
      )}
    </>
  )
  return inspect ? (
    <button
      className={'section ' + field}
      title={filled ? 'View source or edit' : 'Add a detail'}
      onClick={() => inspect(field)}
    >
      {child}
    </button>
  ) : (
    <div className={'section ' + field}>{child}</div>
  )
}
export function ReportBody({
  report,
  inspect,
  insight,
}: {
  report: Report
  inspect?: (key: Field) => void
  insight?: ReactNode
}) {
  const s = (key: Field, icon: ReactNode) => (
    <Section field={key} icon={icon} report={report} inspect={inspect} />
  )
  return (
    <div className="report">
      <h2>
        {inspect ? (
          <button
            className="report-title"
            title="View title source or edit"
            onClick={() => inspect('title')}
          >
            {report.title || 'Untitled bug report'}
          </button>
        ) : (
          report.title || 'Untitled bug report'
        )}
      </h2>
      {insight}
      <div className="main-fields">
        {s('steps', <ListOrdered />)}
        {s('observed', <CircleX />)}
        {s('expected', <CircleCheck />)}
        {s('context', <Layers />)}
      </div>
      <div className="meta-fields">
        {s('environment', <MonitorSmartphone />)}
        {s('frequency', <Clock3 />)}
      </div>
      {!inspect && report.investigation && (
        <section className="analysis-text">
          <h3>
            <Sparkles size={15} />
            Investigation
          </h3>
          <p>{report.investigation}</p>
        </section>
      )}
    </div>
  )
}
export function Preview({
  draft,
  inspect,
  copy,
  review,
  copied,
  count,
  active,
  reading,
  changed,
  reset,
  like,
  openSimilar,
  insight,
}: {
  insight?: ReactNode
  draft: Draft
  inspect: (field: Field) => void
  copy: () => void
  review: (action: 'download' | 'save') => void
  copied: boolean
  count: number
  active: boolean
  reading: boolean
  changed: boolean
  reset: () => void
  like?: string
  openSimilar: () => void
}) {
  const reportable = !!(
    draft.report.observed ||
    draft.report.title ||
    draft.report.steps ||
    draft.report.context
  )
  return (
    <article className="paper card" aria-label="Draft preview">
      <div className="paper-head">
        <div className="heading">
          <FileText size={19} />
          <h2>Report preview</h2>
          {active && (
            <span className="live">
              <i />
              Live
            </span>
          )}
        </div>
        <div className="inline">
          {changed && (
            <button
              className="icon"
              aria-label="Reset manual edits"
              title="Reset manual edits"
              onClick={reset}
            >
              <RotateCcw size={16} />
            </button>
          )}
          <button className="quiet edit" onClick={() => inspect('title')}>
            <Pencil size={15} />
            Edit
          </button>
        </div>
      </div>
      {active ? (
        <>
          <ReportBody report={draft.report} inspect={inspect} insight={insight} />
          {like && (
            <button className="similar" onClick={openSimilar}>
              <Bookmark size={15} />
              Similar saved brief <b>{like}</b>
              <ArrowUpRight size={15} />
            </button>
          )}
        </>
      ) : (
        <div className="blank">
          <div className="empty-art">
            <FileCheck2 size={54} strokeWidth={1.4} />
            <span>
              <Sparkles size={21} />
            </span>
          </div>
          <h3>Your brief starts here</h3>
          <p>Describe what happened in Raw notes. Your editable report will take shape as you type.</p>
          <button className="btn subtle" onClick={() => inspect('title')}>
            <Pencil size={16} />
            Write manually
          </button>
        </div>
      )}
      <div className="paper-end">
        {active && (
          <div className="proof">
            <ShieldCheck size={16} />
            {count
              ? count + ' ' + (count === 1 ? 'mask' : 'masks') + ' applied'
              : 'Check for private details'}
            <span>·</span>Select any section to verify
          </div>
        )}
        <div className="actions">
          <button
            className="btn subtle square"
            aria-label="Save brief"
            title="Save brief"
            disabled={!reportable || reading}
            onClick={() => review('save')}
          >
            <Bookmark size={18} />
          </button>
          <button
            className="btn subtle"
            disabled={!reportable}
            onClick={copy}
            title="Copy Markdown without the screenshot"
          >
            {copied ? <Check size={17} /> : <Clipboard size={17} />}
            {copied ? 'Copied' : 'Copy'}
            <span className="copy-long">{copied ? '' : ' Markdown'}</span>
          </button>
          <button
            className="btn primary"
            disabled={!reportable || reading}
            onClick={() => review('download')}
          >
            Review &amp; export <ArrowRight size={18} />
          </button>
        </div>
      </div>
    </article>
  )
}
export function EditDialog({
  field,
  draft,
  fixes,
  original,
  save,
  close,
}: {
  field: Field
  draft: Draft
  fixes: Edits
  original: Draft
  save: (edits: Edits) => void
  close: () => void
}) {
  const [values, set] = useState({ ...draft.report })
  const [key, choose] = useState<Field>(field)
  const derived =
    key === 'title' &&
    draft.sources.title.some((s) => s.origin === 'suggestion') &&
    fixes.title === undefined
  const sources = derived
    ? draft.sources.title
    : original.sources[key].length
      ? original.sources[key]
      : draft.sources[key]
  const title = key === 'steps' ? 'Write one step per line.' : 'Keep it specific to what you saw.'
  function commit() {
    const patch = { ...fixes }
    for (const f of fields) {
      if (fixes[f] !== undefined && values[f] === original.report[f]) delete patch[f]
      else if (values[f] !== draft.report[f]) patch[f] = mask(values[f].trim())
    }
    save(patch)
  }
  return (
    <Modal title="Check your report" close={close}>
      <div className="edit-body">
        <div className="edit-tabs">
          {fields.map((f) => (
            <button key={f} aria-pressed={f === key} onClick={() => choose(f)}>
              {labels[f]}
              {values[f] !== draft.report[f] ? ' •' : ''}
            </button>
          ))}
        </div>
        <div className="quote-box">
          <h3>
            <Quote size={16} />
            {derived
              ? 'From your note and checks'
              : sources[0]?.origin === 'suggestion'
                ? 'Confirmed screenshot clue'
                : sources[0]?.origin === 'edit'
                  ? 'Your saved edit'
                  : sources[0]?.origin === 'answer'
                    ? 'Your answer'
                    : sources.length
                      ? 'From the notes'
                      : 'Missing detail'}
          </h3>
          {[...new Set(sources.map((s) => s.text))].map((s, i) => (
            <p key={i}>{s}</p>
          ))}
          {!sources.length && <p>{questions[key]}</p>}
          {fixes[key] !== undefined && values[key] !== original.report[key] && (
            <button
              className="text-link"
              onClick={() => set({ ...values, [key]: original.report[key] })}
            >
              <RefreshCcw size={14} />
              Use draft version
            </button>
          )}
        </div>
        <label className="field">
          {labels[key]}
          <textarea
            maxLength={3000}
            value={values[key]}
            rows={key === 'steps' ? 5 : 3}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => set({ ...values, [key]: e.target.value })}
          />
        </label>
        <small>{title} Common identifiers are masked on save.</small>
      </div>
      <div className="modal-foot">
        <button className="btn subtle" onClick={close}>
          Cancel
        </button>
        <button className="btn primary" onClick={commit}>
          <Check size={18} />
          Apply changes
        </button>
      </div>
    </Modal>
  )
}
export function Followup({
  next,
  answer,
  guide,
  reset,
  origin,
  hint,
  addHint,
}: {
  next: Field | null
  answer: (f: Field, s: string) => void
  guide?: Guide
  reset: () => void
  origin: string
  hint?: string
  addHint: () => void
}) {
  const key = next
  const [value, set] = useState(''),
    [custom, type] = useState(false)
  const choices = key === 'frequency' ? ['Only once', 'Sometimes', 'Every time'] : (guide?.choices ?? [])
  const question = key === 'context' ? guide?.question : key ? questions[key] : ''
  const send = (s: string) => {
    if (s.trim() && key) {
      answer(key, s)
      set('')
      type(false)
    }
  }
  if (hint)
    return (
      <div className="follow">
        <div className="spark">
          <Highlighter size={21} />
        </div>
        <div>
          <div className="eyebrow">Screenshot clue</div>
          <h3>Include “{hint}” as the actual result?</h3>
          <button className="choice" onClick={addHint}>
            Use this text <Check size={14} />
          </button>
        </div>
      </div>
    )
  if (!key)
    return (
      <div className="follow complete">
        <div className="spark">
          <Check size={21} />
        </div>
        <div>
          <div className="eyebrow">Brief ready</div>
          <h3>All five essentials are covered.</h3>
          <button className="text-link" onClick={reset}>
            Review answers
          </button>
        </div>
      </div>
    )
  return (
    <div className="follow">
      <div className="spark">
        <Sparkles size={22} />
      </div>
      <div className="question">
        <div className="eyebrow">
          {key === 'context'
            ? (origin === 'box' ? 'Box guide' : 'Follow-up') + ' · ' + guide?.name
            : 'BugBrief asks'}
        </div>
        <h3>{question}</h3>
        {!!choices.length && !custom ? (
          <div className="choices">
            {choices.map((c) => (
              <button key={c} className="choice" onClick={() => send(c)}>
                {c}
              </button>
            ))}
            <button className="choice other" onClick={() => type(true)}>
              Other
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              send(value)
            }}
          >
            <input
              aria-label="Your answer"
              autoComplete="off"
              placeholder="Add a detail…"
              value={value}
              maxLength={500}
              onChange={(e) => set(e.target.value)}
            />
            {custom && (
              <button
                type="button"
                className="icon"
                aria-label="Back to choices"
                onClick={() => type(false)}
              >
                <X size={15} />
              </button>
            )}
            <button type="submit" className="icon" aria-label="Use answer" disabled={!value.trim()}>
              <CornerDownLeft size={17} />
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
