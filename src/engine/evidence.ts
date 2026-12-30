import { detect } from './privacy.ts'
import type { SampleID } from './examples.ts'

export type Rect = { x: number; y: number; w: number; h: number; kind: string }
export type Evidence = {
  data: string
  width: number
  height: number
  boxes: Rect[]
  filename: string
  status: 'example' | 'scanning' | 'scanned' | 'manual'
  hint?: string
}
export const imageLimit = 12 * 1024 * 1024

export function makeRect(
  x: number,
  y: number,
  w: number,
  h: number,
  width: number,
  height: number,
  kind = 'manual',
): Rect {
  const right = Math.min(width, Math.max(x, x + w)),
    bottom = Math.min(height, Math.max(y, y + h))
  const left = Math.max(0, Math.min(x, x + w)),
    top = Math.max(0, Math.min(y, y + h))
  return { x: left, y: top, w: Math.max(0, right - left), h: Math.max(0, bottom - top), kind }
}
function canvas(width: number, height: number) {
  const surface = document.createElement('canvas')
  surface.width = width
  surface.height = height
  const ctx = surface.getContext('2d', { alpha: false })
  if (!ctx) throw new Error('Image editing needs browser canvas support.')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, width, height)
  return ctx
}
function toPng(ctx: CanvasRenderingContext2D) {
  const img = ctx.canvas.toDataURL('image/png')
  if (!img.startsWith('data:image/png;base64,'))
    throw new Error('This image is too large for this browser.')
  return img
}
export async function decode(file: File): Promise<Evidence> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > imageLimit)
    throw new Error('Choose a PNG, JPEG or WebP file up to 12 MB.')
  const source = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 2200 / Math.max(source.width, source.height))
    const width = Math.max(1, Math.round(source.width * scale)),
      height = Math.max(1, Math.round(source.height * scale))
    const ctx = canvas(width, height)
    ctx.drawImage(source, 0, 0, width, height)
    return { data: toPng(ctx), width, height, boxes: [], status: 'scanning', filename: 'screenshot.png' }
  } finally {
    source.close()
  }
}
type Word = { text: string; bbox: { x0: number; y0: number; x1: number; y1: number } }
export function masksForLine(words: Word[], width: number, height: number) {
  let line = ''
  const parts = words.map((word) => {
    const start = line.length
    line += word.text + ' '
    return { ...word, start, end: line.length - 1 }
  })
  const matches = detect(line)
  // OCR can insert spaces around punctuation or substitute a symbol for @.
  if (
    !matches.length &&
    /[@©®]|\b(?:phone|e-?mail|password|card number|passcode|api key|auth token)\b/i.test(line)
  ) {
    matches.push({ start: 0, end: line.length, kind: 'possible identifier' })
  }
  return matches.flatMap((hit) => {
    const near = parts.filter((p) => p.start < hit.end && p.end > hit.start)
    if (!near.length) return []
    const x = Math.min(...near.map((w) => w.bbox.x0)),
      y = Math.min(...near.map((w) => w.bbox.y0))
    const endX = Math.max(...near.map((w) => w.bbox.x1)),
      endY = Math.max(...near.map((w) => w.bbox.y1))
    const pad = Math.max(5, Math.round((endY - y) * 0.32))
    return [makeRect(x - pad, y - pad, endX - x + 2 * pad, endY - y + 2 * pad, width, height, hit.kind)]
  })
}
// Repeated lines are useful even without an error keyword. Return only a
// suggested observation, never an inference about orders or charges.
export function repeatedReceipt(
  lines: { text: string; confidence: number; bbox: { y0: number; y1: number } }[],
) {
  const rows = lines.filter(
    (l) =>
      l.confidence >= 55 &&
      /\b(?:receipt|order confirmation)\b/i.test(l.text) &&
      !/\b(?:no|missing|without|receipt number)\b/i.test(l.text),
  )
  if (rows.length !== 2 || rows[1].bbox.y0 <= rows[0].bbox.y1) return
  if (!lines.some((l) => /\binbox\b/i.test(l.text))) return
  return 'Two receipt messages appear in the inbox.'
}
export async function scan(evidence: Evidence, progress: (n: number) => void, signal: AbortSignal) {
  const { createWorker, OEM, PSM } = await import('tesseract.js')
  signal.throwIfAborted()
  const root = location.origin + '/ocr'
  let rejectWorker: (e: Error) => void = () => {}
  const failed = new Promise<never>((_, reject) => {
    rejectWorker = reject
  })
  const worker = await Promise.race([
    failed,
    createWorker('eng', OEM.LSTM_ONLY, {
      workerPath: root + '/worker.min.js',
      corePath: root,
      langPath: root,
      workerBlobURL: false,
      cacheMethod: 'none',
      errorHandler: () => rejectWorker(new Error('Cannot read this image automatically.')),
      logger: (m) => {
        if (m.status === 'recognizing text') progress(Math.round(m.progress * 100))
      },
    }),
  ])
  function stop() {
    rejectWorker(new Error('Image removed.'))
  }
  signal.addEventListener('abort', stop, { once: true })
  try {
    signal.throwIfAborted()
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT })
    const { data } = await Promise.race([
      failed,
      worker.recognize(evidence.data, {}, { text: true, blocks: true }),
    ])
    const lines = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines))
    const boxes = lines.flatMap((line) => masksForLine(line.words, evidence.width, evidence.height))
    const hint =
      repeatedReceipt(lines) ??
      lines
        .find(
          (l) =>
            l.confidence > 78 &&
            !masksForLine(l.words, evidence.width, evidence.height).length &&
            /\b(?:error|wrong|could not|failed|unavailable|unable|missing|cannot|try again|empty|sorry|unexpected|declined)\b/i.test(
              l.text,
            ),
        )
        ?.text.trim()
    return { boxes, hint: hint?.slice(0, 130) }
  } finally {
    signal.removeEventListener('abort', stop)
    await worker.terminate()
  }
}
export async function flatten(e: Evidence) {
  const img = new Image()
  img.src = e.data
  await img.decode()
  const ctx = canvas(e.width, e.height)
  ctx.drawImage(img, 0, 0)
  ctx.fillStyle = '#172c29'
  for (const b of e.boxes)
    ctx.fillRect(Math.floor(b.x), Math.floor(b.y), Math.ceil(b.w) + 1, Math.ceil(b.h) + 1)
  return toPng(ctx)
}
export function exampleScreenshot(id: SampleID): Evidence {
  const width = 1280,
    height = 426,
    ctx = canvas(width, height),
    boxes: Rect[] = []
  function rect(x: number, y: number, w: number, h: number, r: number, color: string) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
    ctx.fill()
  }
  function text(value: string, x: number, y: number, size: number, weight: number, color: string) {
    ctx.fillStyle = color
    ctx.font = weight + ' ' + size + 'px Arial, sans-serif'
    ctx.fillText(value, x, y)
    return Math.ceil(ctx.measureText(value).width)
  }
  function privateText(value: string, x: number, y: number, kind: string) {
    const w = text(value, x, y, 30, 400, '#6d7083')
    boxes.push({ x: x - 5, y: y - 30, w: w + 12, h: 40, kind })
  }
  if (id === 'receipt') {
    rect(0, 0, width, height, 0, '#e6e7ff')
    rect(36, 32, 1208, 362, 27, '#ffffff')
    text('Inbox', 80, 103, 44, 700, '#212642')
    privateText('maya.lee@example.com', 844, 101, 'email')
    rect(80, 134, 1118, 2, 0, '#e8e8f3')
    for (const i of [0, 1]) {
      const y = 199 + i * 126
      rect(76, y - 39, 80, 80, 40, '#e4ddff')
      ctx.strokeStyle = '#6047a6'
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.arc(116, y - 7, 10, Math.PI, 2 * Math.PI)
      ctx.stroke()
      rect(95, y - 8, 42, 30, 5, '#6047a6')
      text('Studio Goods', 184, y - 1, 32, 700, '#252841')
      text('Your order receipt', 184, y + 39, 30, 400, '#61627a')
      text('10:42 AM', 1034, y + 8, 28, 500, '#595c72')
      rect(1152, y - 29, 14, 14, 7, '#7662d6')
      if (!i) rect(184, y + 66, 1012, 2, 0, '#e8e8f3')
    }
  } else if (id === 'export') {
    rect(0, 0, width, height, 0, '#eef2fb')
    rect(0, 0, width, 94, 0, '#263453')
    text('▤   Monthly report.pdf', 40, 60, 34, 600, '#ffffff')
    text('1 / 1      −    100%   +', 913, 60, 31, 500, '#ffffff')
    rect(210, 126, 860, 360, 4, '#ffffff')
    privateText('riley@example.org', 765, 179, 'email')
  } else {
    rect(0, 0, width, height, 0, '#efeee9')
    rect(307, 0, 973, height, 0, '#fff')
    text('Field notes', 50, 80, 38, 700, '#163a33')
    for (const [i, s] of ['All notes', 'Starred', 'Drafts', 'Archive'].entries()) {
      if (i === 2) rect(24, 248, 258, 64, 14, '#d6e4cc')
      text(s, 51, 157 + i * 67, 29, 500, '#163a33')
    }
    text('Drafts', 365, 80, 39, 700, '#163a33')
    privateText('kai@example.net', 969, 77, 'email')
    rect(368, 120, 842, 2, 0, '#ddd')
    text('No drafts yet', 652, 245, 42, 700, '#163a33')
    text('New drafts will appear here.', 576, 301, 33, 400, '#616a66')
  }
  return {
    data: toPng(ctx),
    width,
    height,
    boxes,
    filename: id === 'receipt' ? 'inbox.png' : id === 'export' ? 'report.png' : 'drafts.png',
    status: 'example',
  }
}
