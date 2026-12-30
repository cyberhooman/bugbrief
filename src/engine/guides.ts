import { checkedBook, lookup, type Index } from '../../shared/casebook.ts'
import support from '../../guides/bugbrief.json' with { type: 'json' }
import { requirements, type Field } from './agent.ts'

export type Guide = { topic: string; name: string; question: string; choices: string[]; after: Field }
export type Capabilities = {
  mode: 'local' | 'public' | 'private'
  library: 'built-in' | 'box' | 'unavailable'
  archive: boolean
  planner: boolean
}
export type Plan = {
  next: Field | null
  guide: Guide | null
  library: Capabilities['library']
  index: Index | null
  orderCheck: boolean
}
export const sampleBook = checkedBook(support.casebook)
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
// Score the specific broken action or symptom above its surrounding nouns.
// A PDF is a file type, for example, but it can be uploaded or exported.
type Route = [string, RegExp, RegExp, RegExp]
const routes: Route[] = [
  [
    'upload',
    /\b(?:upload(?:ing|s|ed)?|attach(?:ed|ing)? (?:a |an |the )?file)\b/i,
    /\b(?:upload(?:ing)? (?:fails?|failed|stops?|stuck|hangs?)|progress (?:bar|stuck)|stuck at \d+|file too large)\b/i,
    /\b(?:upload\w*|attach\w*|file size)\b/i,
  ],
  [
    'layout',
    /\b(?:rotate[ds]?|turn(?:ed)? .{0,20}sideways|resiz(?:e|ed|ing)|landscape|zoom)\b/i,
    /\b(?:overlaps?|overlapping|cut off|truncated|clipped|misaligned|off screen|offscreen|partially hidden)\b/i,
    /\b(?:layout|viewport|width|landscape|sideways)\b/i,
  ],
  [
    'search',
    /\b(?:search(?:ed|ing)?|filter(?:ed|ing)?) (?:for|by|the|a|my|results?)\b/i,
    /\b(?:no (?:matches|results)|search results?|results? (?:are |is )?(?:empty|blank|missing|wrong|unrelated)|empty results?)\b/i,
    /\b(?:search(?:ed|ing)?|results?|filters?|filtering)\b/i,
  ],
  [
    'notification',
    /\b(?:enable[ds]?|expect(?:ed)?|missing|missed|no|never|received) (?:a |an |my |the )?(?:push |email )?(?:alert|reminder|notification|push message)s?\b/i,
    /\b(?:notifications?|reminders?|push (?:message|alert)s?)\b/i,
    /\b(?:alerts?|reminders?|push)\b/i,
  ],
  [
    'documents',
    /\b(?:export(?:s|ed|ing)?|print(?:ed|ing)?|download(?:ed)? (?:a |the )?(?:pdf|csv))\b/i,
    /\b(?:(?:exported |downloaded )?(?:pdf|csv|export) (?:file )?(?:is |was |comes out )?(?:blank|empty|missing|failed)|blank (?:pdf|export)|failed to export)\b/i,
    /\b(?:pdf|charts?|csv|documents?|reports?)\b/i,
  ],
  [
    'checkout',
    /\b(?:checkout|check out|pay|buy|place(?:d)? (?:an? |my |the )?order|purchased?|cart)\b/i,
    /\b(?:receipts?|charged twice|duplicate orders?|order (?:history|confirmations?)|(?:two|2|duplicate) (?:order )?confirmation (?:e-?mails?|messages?))\b/i,
    /\b(?:payment|orders?|card|purchase)\b/i,
  ],
  [
    'editor',
    /\b(?:autosave|writ(?:e|ing)|save(?:d)? (?:a |the |my )?(?:note|draft)|switch(?:ed)? tabs)\b/i,
    /\b(?:(?:changes?|draft|note) (?:was |is |has |went )?(?:lost|gone|missing|disappeared|vanished)|lost (?:an? |my |the )?(?:note|draft)|unsaved changes)\b/i,
    /\b(?:editor|notes?|drafts?|writing|autosave)\b/i,
  ],
]
export function topicFor(text: string) {
  let topic = 'general',
    best = 0
  for (const [name, action, symptom, subject] of routes) {
    const score =
      (action.test(text) ? 4 : 0) + (symptom.test(text) ? 7 : 0) + (subject.test(text) ? 1 : 0)
    if (score > best) {
      topic = name
      best = score
    }
  }
  return topic
}
export function signals(s: string, missing: Field[], done: boolean) {
  const topic = topicFor(s)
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
  const memo = {
    index: lookup(sampleBook, state.topic),
    orderCheck: state.topic === 'checkout',
    library: 'built-in' as const,
  }
  if (
    guide &&
    !(state.known & 32) &&
    (!next || requirements.indexOf(next) > requirements.indexOf(guide.after))
  )
    return { ...memo, next: 'context', guide }
  return { ...memo, next, guide: null }
}
export function refineGuide(guide: Guide | null, expected: string, library: Plan['library']) {
  if (
    guide?.topic === 'notification' &&
    library !== 'box' &&
    /\bpush (?:alert|notification|message)s?\b/i.test(expected)
  ) {
    return {
      ...guide,
      question: 'Were other push notifications arriving on this device?',
      choices: ['Yes', 'No', 'Not checked'],
    }
  }
  return guide ?? undefined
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
