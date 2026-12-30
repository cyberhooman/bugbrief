import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronRight,
  FileSearch,
  GitBranch,
  Layers,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react'
import { markers } from '../../shared/casebook.ts'
import { type Investigation, type Question, sourceLabel, choiceOptions } from '../engine/investigate.ts'
import { explain, type Answers } from '../engine/observations.ts'
import { Modal } from './Elements.tsx'

export function Related({
  info,
  open,
  cited,
}: {
  info: Investigation
  open: () => void
  cited: boolean
}) {
  const n = info.related.length
  const count = n === 0 ? 'No close matches' : n === 1 ? '1 similar case' : n + ' similar cases'
  const source =
    info.library === 'box'
      ? 'Box' + (info.index?.kind === 'example' ? ' sample' : '')
      : info.library === 'unavailable'
        ? 'Offline sample'
        : info.index?.kind === 'reviewed'
          ? 'Personal history'
          : info.index
            ? 'Example history'
            : 'Guide only'
  return (
    <button
      className={'case-strip ' + info.stage}
      onClick={open}
      title="View evidence and earlier reports"
    >
      <span className="branch-icon">
        {info.conflict || info.stage === 'review' ? <AlertCircle size={19} /> : <GitBranch size={19} />}
      </span>
      <span className="case-line">
        <strong>{info.status}</strong>
        <span>
          {count} · {source}
          {cited && n > 0 ? ' · Cited' : ''}
        </span>
      </span>
      <span className="case-action">
        View evidence <ChevronRight size={16} />
      </span>
    </button>
  )
}
export function CheckQuestion({
  question,
  source,
  answer,
  revise,
  canRevise,
}: {
  question: Question
  source: string
  answer: (value: string) => void
  revise: () => void
  canRevise: boolean
}) {
  return (
    <div className="follow check-follow">
      <div className="spark">
        <FileSearch size={21} />
      </div>
      <div className="question">
        <div className="eyebrow">{source === 'box' ? 'Box guide' : 'Follow-up'} · Checkout</div>
        <h3>{question.question}</h3>
        <div className="choices">
          {question.choices.map((c) => (
            <button key={c.value} className="choice" onClick={() => answer(c.value)}>
              {c.text}
            </button>
          ))}
          {canRevise && (
            <button
              className="icon"
              title="Change order count"
              aria-label="Change order count"
              onClick={revise}
            >
              <RotateCcw size={15} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function patterns(info: Investigation) {
  const total = info.related.length
  if (!total) return 'No report fits the current evidence. Keep this case separate.'
  const spread = info.related.length === info.candidates.length ? info.index?.orderCounts : undefined
  const one = spread?.one ?? info.related.filter((row) => row.card.signs.includes('one')).length
  const two = spread?.two ?? info.related.filter((row) => row.card.signs.includes('two')).length
  if (one && two)
    return (
      one +
      ' ' +
      (one === 1 ? 'case had' : 'cases had') +
      ' one order. ' +
      two +
      ' had two. The receipt count alone did not distinguish them.'
    )
  if (info.receipt && one === total)
    return total === 1
      ? 'The earlier case showed one order.'
      : 'All ' + total + ' similar cases showed one order.'
  if (info.receipt && two === total)
    return total === 1
      ? 'The earlier case showed two orders.'
      : 'All ' + total + ' similar cases showed two orders.'
  return total === 1
    ? 'One earlier report shares this symptom.'
    : total + ' earlier reports share this symptom.'
}

export function Findings({
  info,
  cite,
  setCite,
  change,
  reset,
  close,
  canReset,
}: {
  info: Investigation
  cite: boolean
  setCite: (value: boolean) => void
  change: (v: Answers['count']) => void
  reset: () => void
  close: () => void
  canReset: boolean
}) {
  return (
    <Modal
      title="Evidence review"
      subtitle="Compare the current account with earlier reports. A match is a lead, never proof of a shared cause."
      close={close}
      className="findings"
      wide
    >
      <div className="evidence-grid">
        <div className="reasoning">
          <div className="eyebrow">
            <FileSearch size={16} /> Current report
          </div>
          <h3>{info.status}</h3>
          <p>{info.takeaway}</p>
          {!!info.facts.length && (
            <ul className="fact-log">
              {info.facts.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
          {info.countSource && (
            <p className="from-note">
              From your note
              <br />
              <q>{info.countSource}</q>
            </p>
          )}
          {info.receipt && (
            <p className="open-fact">
              <ShieldCheck size={15} /> Payment status is unverified.
            </p>
          )}
          {info.action && (
            <div className="recommendation">
              <div className="eyebrow">Next step</div>
              {info.action}
            </div>
          )}
          {info.receipt && (
            <div className="revise">
              <b>Update order history</b>
              <div className="choices">
                {choiceOptions.count.map(([text, value]) => (
                  <button
                    key={value}
                    aria-pressed={info.checks.count === value}
                    className="choice"
                    onClick={() => change(value as Answers['count'])}
                  >
                    {text}
                  </button>
                ))}
              </div>
              {canReset && (
                <button className="text-link" onClick={reset}>
                  <RotateCcw size={13} /> Clear checkout answers
                </button>
              )}
            </div>
          )}
        </div>
        <div className="comparison">
          <div className="eyebrow">
            <Layers size={16} />
            {sourceLabel(info)}
          </div>
          <h3>
            {info.related.length} similar {info.related.length === 1 ? 'case' : 'cases'}
          </h3>
          <p>{patterns(info)}</p>
          <div className="matches">
            {info.candidates.slice(0, 8).map(({ card, shared, conflicts }) => {
              const other = card.signs.filter((k) => !shared.includes(k))
              return (
                <div key={card.ref} className={'case-row' + (conflicts.length ? ' aside' : '')}>
                  <div>
                    <b>{card.ref}</b>
                    <span>{conflicts.length ? 'Set aside' : 'Shared symptom'}</span>
                  </div>
                  <p>{explain(shared)}</p>
                  {!!other.length && <small>Earlier report · {explain(other)}</small>}
                  {!!conflicts.length && (
                    <small>Differs on · {conflicts.map((k) => markers[k]).join(', ')}</small>
                  )}
                </div>
              )
            })}
          </div>
          {info.candidates.length > 8 && <p>Showing the eight closest comparisons.</p>}
          {info.related.length > 0 && (
            <label className="cite-choice">
              <input type="checkbox" checked={cite} onChange={(e) => setCite(e.target.checked)} />
              <span>
                Include {Math.min(5, info.related.length)} case{' '}
                {info.related.length > 1 ? 'references' : 'reference'} in my report
              </span>
            </label>
          )}
        </div>
      </div>
      <div className="modal-foot">
        <button className="btn primary" onClick={close}>
          <Check size={16} /> Back to report
        </button>
      </div>
    </Modal>
  )
}

export function InvestigationNote({ info, open }: { info: Investigation; open: () => void }) {
  const pending = info.stage !== 'supported'
  return (
    <div className={'follow complete ' + (pending ? 'unresolved' : '')}>
      <div className="spark">{pending ? <AlertCircle size={21} /> : <Check size={21} />}</div>
      <div>
        <div className="eyebrow">{pending ? 'Open check' : 'Evidence reviewed'}</div>
        <h3>{info.action}</h3>
        <button className="text-link" onClick={open}>
          Review findings <ArrowRight size={14} />
        </button>
      </div>
    </div>
  )
}
