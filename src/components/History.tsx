import { useState } from 'react'
import { Check, Download, Layers } from 'lucide-react'
import type { Saved } from '../engine/library.ts'
import { explain } from '../engine/observations.ts'
import { download } from '../engine/export.ts'
import { cardFor, publication, type Selection } from '../engine/history.ts'
import { Modal } from './Elements.tsx'
export function History({
  items,
  selection,
  apply,
  close,
  local,
}: {
  items: Saved[]
  selection: Selection
  apply: (value: Selection) => void
  close: () => void
  local: boolean
}) {
  const choices = items.map((item) => ({ item, card: cardFor(item, 0) }))
  const [keys, set] = useState(
    selection.keys.filter((k) => choices.some(({ item, card }) => card && item.id === k)),
  )
  const [v, version] = useState(Math.min(selection.revision + 1, 999999))
  const valid = Number.isInteger(v) && v > selection.revision && v <= 999999 && keys.length <= 200
  const [error, fail] = useState('')
  const [approved, confirm] = useState(false)
  const prepared = () => publication(items, { keys, revision: v })
  function exportFile() {
    try {
      download(new Blob([prepared()], { type: 'application/json' }), 'bugbrief-v' + v + '.json')
    } catch {
      fail('The file could not be prepared. Try fewer cases.')
    }
  }
  return (
    <Modal
      title="Case history"
      close={close}
      className="history-dialog"
      subtitle="Choose reviewed observations to compare with future reports."
    >
      <div className="history-body">
        <p>
          {local
            ? 'Using a selection replaces the examples for this browser. Clear every selection to restore the examples.'
            : 'This workspace uses the guide on its Sprite. Prepare a replacement file locally and review it before updating Box.'}
        </p>
        <p>
          Only the listed categories and observations enter the file, with new case IDs and the default
          questions. Titles, notes, timestamps and screenshots stay here.
        </p>
        <div className="history-choices">
          {choices.map(({ item, card }) => (
            <label key={item.id}>
              <input
                type="checkbox"
                checked={keys.includes(item.id)}
                disabled={!card}
                onChange={(e) => {
                  confirm(false)
                  set(e.target.checked ? [...keys, item.id] : keys.filter((k) => k !== item.id))
                }}
              />
              <span>
                <b>{item.report.title || 'Untitled brief'}</b>
                {card ? (
                  <small>
                    {card.topic} · {explain(card.signs)}
                  </small>
                ) : (
                  <small>No supported symptom to share</small>
                )}
              </span>
            </label>
          ))}
        </div>
        <div className="history-revision">
          <label>
            Edition{' '}
            <input
              type="number"
              step="1"
              min={selection.revision + 1}
              max={999999}
              value={v || ''}
              onChange={(e) => {
                version(Number(e.target.value))
                confirm(false)
              }}
            />
          </label>
          <span>
            {keys.length} of {items.length} selected
          </span>
        </div>
        {!valid && (
          <p role="alert" className="error">
            Use a newer edition up to 999999 and at most 200 reports.
          </p>
        )}
        {!!keys.length && valid && (
          <details>
            <summary>Inspect the exact file</summary>
            <pre>{JSON.stringify(JSON.parse(prepared()), null, 2)}</pre>
          </details>
        )}
        {!!keys.length && (
          <label className="cite-choice">
            <input type="checkbox" checked={approved} onChange={(e) => confirm(e.target.checked)} /> I
            checked the selected labels. I approve their use as comparison cases.
          </label>
        )}
        <p className="history-caution">
          Downloading creates a file on this device. If published to a public Sprite, anyone can see its
          case labels. Use only information cleared for that audience.
        </p>
        {error && <p role="alert">{error}</p>}
      </div>
      <div className="modal-foot">
        <button
          className="btn subtle"
          disabled={!valid || !keys.length || !approved}
          onClick={exportFile}
        >
          <Download size={15} />
          Download for Box
        </button>
        {local && (
          <button
            className="btn primary"
            disabled={!valid || (!!keys.length && !approved)}
            onClick={() => {
              try {
                apply({ keys, revision: v })
              } catch {
                fail('Could not save preferences in this browser.')
              }
            }}
          >
            {keys.length ? (
              <>
                <Check size={16} />
                Use selected cases
              </>
            ) : (
              <>
                <Layers size={16} />
                Use example cases
              </>
            )}
          </button>
        )}
      </div>
    </Modal>
  )
}
