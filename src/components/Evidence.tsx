import { useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import {
  Check,
  Eye,
  EyeOff,
  ImagePlus,
  Maximize2,
  MousePointer2,
  RotateCcw,
  ScanLine,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import { makeRect, type Evidence, type Rect } from '../engine/evidence.ts'
import { Modal } from './Elements.tsx'

export function Shot({
  value,
  boxes = value.boxes,
  show = true,
}: {
  value: Evidence
  boxes?: Rect[]
  show?: boolean
}) {
  const style = (box: Rect): CSSProperties => ({
    left: (box.x / value.width) * 100 + '%',
    top: (box.y / value.height) * 100 + '%',
    width: (box.w / value.width) * 100 + '%',
    height: (box.h / value.height) * 100 + '%',
  })
  return (
    <div className="shot">
      <img
        width={value.width}
        height={value.height}
        src={value.data}
        draggable={false}
        alt="Attached screenshot for review"
      />
      {show && boxes.map((box, i) => <span key={i} style={style(box)} />)}
    </div>
  )
}
export function Attachment({
  value,
  progress,
  select,
  remove,
  review,
  reviewed,
}: {
  value?: Evidence
  progress: number
  select: (file: File) => void
  remove: () => void
  review: () => void
  reviewed: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  const scanning = value?.status === 'scanning'
  return (
    <div className="attachment">
      <input
        hidden
        aria-label="Choose screenshot"
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const file = e.currentTarget.files?.[0]
          if (file) select(file)
          e.currentTarget.value = ''
        }}
      />
      {value ? (
        <>
          <div className="evidence-head">
            <div className="filename">
              <ScanLine size={17} />
              {value.filename}
              <span>·</span>
              <span>
                {scanning
                  ? 'Reading ' + progress + '%'
                  : value.status === 'manual'
                    ? 'Manual review'
                    : value.boxes.length + ' mask' + (value.boxes.length !== 1 ? 's' : '')}
                {reviewed ? ' · checked' : ''}
              </span>
            </div>
            <div className="inline">
              <button className="quiet mask-btn" disabled={scanning} onClick={review}>
                <Maximize2 size={13} />
                Review masks
              </button>
              <button
                aria-label="Replace screenshot"
                title="Replace screenshot"
                className="icon"
                onClick={() => input.current?.click()}
              >
                <ImagePlus size={16} />
              </button>
              <button
                aria-label="Remove screenshot"
                title="Remove screenshot"
                className="icon"
                onClick={remove}
              >
                <X size={17} />
              </button>
            </div>
          </div>
          <button
            className="thumb"
            aria-label="Review screenshot masks"
            onClick={review}
            disabled={scanning}
          >
            <Shot value={value} />
            {scanning && <span className="scan-bar" />}
          </button>
        </>
      ) : (
        <button className="drop" onClick={() => input.current?.click()}>
          <ImagePlus size={24} />
          <span>
            Attach a screenshot <small>Drop, paste, or browse · PNG, JPEG, WebP up to 12 MB</small>
          </span>
        </button>
      )}
    </div>
  )
}
export function MaskEditor({
  value,
  save,
  close,
}: {
  value: Evidence
  save: (boxes: Rect[]) => void
  close: () => void
}) {
  const [boxes, set] = useState(value.boxes),
    [start, begin] = useState<{ x: number; y: number }>(),
    [drag, preview] = useState<Rect>()
  const [show, toggle] = useState(true)
  const [zoom, zoomIn] = useState(false)
  const point = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) * value.width) / rect.width,
      y: ((e.clientY - rect.top) * value.height) / rect.height,
    }
  }
  const rect = (e: PointerEvent<HTMLDivElement>) => {
    const pos = point(e)
    return makeRect(start!.x, start!.y, pos.x - start!.x, pos.y - start!.y, value.width, value.height)
  }
  function startDrag(e: PointerEvent<HTMLDivElement>) {
    if (!show || !e.isPrimary || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    begin(point(e))
  }
  function finish(e: PointerEvent<HTMLDivElement>) {
    if (!start || !e.isPrimary) return
    const next = rect(e)
    if (next.w > 3 && next.h > 3) set([...boxes, next])
    begin(undefined)
    preview(undefined)
  }
  return (
    <Modal
      title="Review screenshot"
      subtitle="Draw over anything private. Each mask becomes solid pixels in the exported PNG."
      close={close}
      wide
    >
      <div className="mask-layout">
        <div className="mask-bar">
          <button className="btn small" onClick={() => toggle(!show)}>
            {show ? <Eye /> : <EyeOff />}
            {show ? 'Show original' : 'Show masks'}
          </button>
          <button className="btn small" onClick={() => zoomIn(!zoom)}>
            <Maximize2 />
            {zoom ? 'Fit image' : 'Zoom in'}
          </button>
          <button className="btn small" onClick={() => set(boxes.slice(0, -1))} disabled={!boxes.length}>
            <Undo2 />
            Undo
          </button>
          <button className="btn small" onClick={() => set(value.boxes)}>
            <RotateCcw />
            Reset
          </button>
        </div>
        <div className="canvas-stage">
          <div
            className="mask-canvas"
            style={{
              width: zoom ? '165%' : '100%',
              maxWidth: zoom ? 'none' : `min(100%, ${(value.width / value.height) * 43}vh)`,
              cursor: show ? 'crosshair' : 'default',
            }}
            onPointerDown={startDrag}
            onPointerMove={(e) => {
              if (start && e.isPrimary) preview(rect(e))
            }}
            onPointerUp={finish}
            onPointerCancel={() => {
              begin(undefined)
              preview(undefined)
            }}
          >
            <Shot value={value} boxes={drag ? [...boxes, drag] : boxes} show={show} />
          </div>
        </div>
        {value.status === 'manual' && (
          <p className="warn">Automatic reading was unavailable. Please add masks by hand.</p>
        )}
        <div className="mask-list">
          <span>
            <MousePointer2 size={15} />
            {show ? 'Drag to mask' : 'Viewing original'}
          </span>
          {boxes.map((b, i) => (
            <button
              key={i}
              className="mask-item"
              aria-label={'Remove mask ' + (i + 1) + ' ' + b.kind}
              onClick={() => set(boxes.filter((_, j) => j !== i))}
            >
              {i + 1} · {b.kind}
              <Trash2 size={13} />
            </button>
          ))}
        </div>
      </div>
      <div className="modal-foot">
        <button className="btn subtle" onClick={close}>
          Cancel
        </button>
        <button className="btn primary" onClick={() => save(boxes)}>
          <Check size={18} />
          Apply {boxes.length} mask{boxes.length === 1 ? '' : 's'}
        </button>
      </div>
    </Modal>
  )
}
