import support from '../../guides/bugbrief.json' with { type: 'json' }
import { requirements, type Field } from './agent.ts'

export type Guide = { topic: string; name: string; question: string; choices: string[]; after: Field }
export type Capabilities = {
  mode: 'local' | 'public' | 'private'
  library: 'built-in' | 'box' | 'unavailable'
  archive: boolean
  planner: boolean
}
export type Plan = { next: Field | null; guide: Guide | null; library: Capabilities['library'] }
export const local: Capabilities = { mode: 'local', library: 'built-in', archive: false, planner: false }
export async function capabilities(): Promise<Capabilities> {
  try {
    const response = await fetch('/api/status', {
      cache: 'no-store',
      signal: AbortSignal.timeout(11500),
    })
    if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) return local
    return (await response.json()) as Capabilities
  } catch {
    return local
  }
}
const topics: [RegExp, string][] = [
  [/\b(receipt|receipts|checkout|charged twice|duplicate order|payment)\b/i, 'checkout'],
  [/\b(pdf|charts?|csv|exports?|exported|print)\b/i, 'documents'],
  [/\b(editor|notes?|drafts?|autosave|writing)\b/i, 'editor'],
  [/\b(notifications?|reminder|alert|push messages?)\b/i, 'notification'],
  [/\b(upload|attachment|file size|uploading|uploads)\b/i, 'upload'],
  [/\b(overlaps?|overlapping|cut off|truncated|layout|clipped)\b/i, 'layout'],
  [/\b(search|results?|filters?|filtering)\b/i, 'search'],
]
export function signals(s: string, missing: Field[], done: boolean) {
  const topic = topics.find(([expression]) => expression.test(s))?.[1] ?? 'general'
  const known = requirements.reduce(
    (n, field, i) => (missing.includes(field) ? n : n | (1 << i)),
    done ? 32 : 0,
  )
  return { topic, known }
}
// Only expand the exact built-in question. Custom wording stays as a literal Q&A.
export function answerText(guide: Guide, choice: string) {
  if (guide.topic === 'checkout' && guide.question === support.guides[0].question) {
    if (choice === 'One order') return 'One order appears in order history.'
    if (choice === 'Two orders') return 'Two orders appear in order history.'
    if (choice === 'Not checked') return 'Order history has not been checked.'
  }
  return guide.question + ' ' + choice
}
type Signals = ReturnType<typeof signals>
export function estimate(state: Signals): Plan {
  const guide = support.guides.find((g) => g.topic === state.topic) as Guide | undefined
  const next = requirements.find((_, i) => !(state.known & (1 << i))) ?? null
  if (
    guide &&
    !(state.known & 32) &&
    (!next || requirements.indexOf(next) > requirements.indexOf(guide.after))
  )
    return { next: 'context', guide, library: 'built-in' }
  return { next, guide: null, library: 'built-in' }
}
export async function consult(state: Signals, signal: AbortSignal): Promise<Plan> {
  const response = await fetch('/api/plan', {
    method: 'POST',
    signal: AbortSignal.any([signal, AbortSignal.timeout(11500)]),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topic: state.topic, known: state.known }),
  })
  if (!response.ok) throw new Error('Planner offline')
  return response.json()
}
export async function sendBox(blob: Blob, requestId: string): Promise<string> {
  const response = await fetch('/api/archive', {
    method: 'POST',
    headers: { 'Content-Type': 'application/zip', 'X-BugBrief-Request': requestId },
    body: blob,
    signal: AbortSignal.timeout(45000),
  })
  if (!response.ok)
    throw new Error(
      response.status === 409
        ? 'That file already exists in Box. Check your BugBrief folder.'
        : 'Box could not confirm the upload. Check the folder before retrying.',
    )
  const { id } = await response.json()
  if (!/^\d+$/.test(id)) throw new Error('Check Box for the new file.')
  return id
}
