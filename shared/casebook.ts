// The public memory contains controlled observations only. Never publish the
// raw text of a saved report, a screenshot, customer identifiers or file names.
export const markers = {
  receipts: 'Two receipt messages',
  payOnce: 'One payment action',
  one: 'One order visible',
  two: 'Two orders visible',
  same: 'Same receipt reference',
  different: 'Different receipt references',
  both: 'Both orders match this checkout',
  unrelated: 'One matching order',
  missing: 'Missing notification',
  delayed: 'Late notification',
  push: 'Push alert',
  exportBlank: 'Blank export',
  pdf: 'PDF',
  csv: 'CSV',
  exportError: 'Export failed',
  lost: 'Draft disappeared',
  edit: 'Editing a draft',
  switchTabs: 'Switched tabs',
  stalled: 'Upload stalled',
  uploadError: 'Upload failed',
  image: 'Image file',
  clipped: 'Clipped control',
  overlap: 'Overlapping text',
  sideways: 'Landscape view',
  empty: 'Empty results',
  unrelatedResults: 'Unrelated results',
  filter: 'Filter applied',
  visible: 'Visible before export',
  invisible: 'Absent before export',
  saved: 'Save confirmed',
  unsaved: 'Save unconfirmed',
  mobile: 'Mobile device',
  desktop: 'Desktop device',
  always: 'Repeated every time',
} as const
export type Marker = keyof typeof markers
export const anchors: Record<string, Marker[]> = {
  checkout: ['receipts'],
  documents: ['exportBlank', 'exportError'],
  editor: ['lost'],
  notification: ['missing', 'delayed'],
  upload: ['stalled', 'uploadError'],
  layout: ['clipped', 'overlap'],
  search: ['empty', 'unrelatedResults'],
}
export const incompatible: Marker[][] = [
  ['one', 'two'],
  ['same', 'different'],
  ['both', 'unrelated'],
  ['visible', 'invisible'],
  ['saved', 'unsaved'],
  ['mobile', 'desktop'],
]
export type RecordCard = { ref: string; topic: string; signs: Marker[]; approved: true }
export type Decision = 'one' | 'two' | 'unknown'
export type Check = 'reference' | 'purchase' | 'timing' | 'defer'
export type CheckSpec = { check: Check; question: string }
export type Playbook = {
  revision: number
  kind: 'example' | 'reviewed'
  records: RecordCard[]
  checks: Record<Decision, CheckSpec>
}
export type Index = Omit<Playbook, 'records' | 'checks'> & {
  total: number
  orderCounts?: { one: number; two: number }
  groups: { sign: Marker; cases: RecordCard[] }[]
  checks?: Playbook['checks']
}
function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && !!v && !Array.isArray(v)
}
function only(obj: Record<string, unknown>, keys: string[]) {
  if (Object.keys(obj).some((k) => !keys.includes(k))) throw new Error('Unexpected casebook field')
}
export function checkedCard(value: unknown): RecordCard {
  if (!isObject(value)) throw new Error('Malformed report')
  only(value, ['ref', 'topic', 'approved', 'signs'])
  const { ref, topic, approved, signs } = value
  if (
    typeof ref !== 'string' ||
    !/^BB-\d{3,6}$/.test(ref) ||
    typeof topic !== 'string' ||
    !Object.hasOwn(anchors, topic) ||
    approved !== true ||
    !Array.isArray(signs) ||
    signs.length < 1 ||
    signs.length > 12 ||
    new Set(signs).size !== signs.length ||
    !signs.every((s) => typeof s === 'string' && Object.hasOwn(markers, s)) ||
    !anchors[topic].some((s) => signs.includes(s)) ||
    incompatible.some((pair) => pair.every((v) => signs.includes(v)))
  )
    throw new Error('Use an approved, coded case with consistent observations')
  return { ref, topic, approved: true, signs: [...signs] }
}
export function checkedBook(value: unknown): Playbook {
  if (!isObject(value)) throw new Error('Expected a casebook')
  only(value, ['revision', 'kind', 'records', 'checks'])
  const { revision, kind, records, checks } = value
  if (
    typeof revision !== 'number' ||
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    revision > 999999 ||
    (kind !== 'example' && kind !== 'reviewed') ||
    !Array.isArray(records) ||
    records.length > 200 ||
    !isObject(checks)
  )
    throw new Error('Invalid casebook edition')
  only(checks, ['one', 'two', 'unknown'])
  const safe = records.map(checkedCard)
  if (new Set(safe.map((r) => r.ref)).size !== safe.length) throw new Error('Repeated report ID')
  const approvedChecks = {} as Playbook['checks']
  const allowed: Record<Decision, string[]> = {
    one: ['reference', 'timing'],
    two: ['purchase'],
    unknown: ['reference', 'defer'],
  }
  for (const code of ['one', 'two', 'unknown'] as const) {
    const spec = checks[code]
    if (!isObject(spec)) throw new Error('Expected a check')
    only(spec, ['check', 'question'])
    const { question, check } = spec
    if (
      typeof check !== 'string' ||
      !allowed[code].includes(check) ||
      typeof question !== 'string' ||
      question.trim().length < 4 ||
      question.length > 125 ||
      /[<>\u0000-\u001f]/.test(question)
    )
      throw new Error('Invalid checkout check')
    approvedChecks[code] = { check: check as Check, question }
  }
  return { kind, revision, records: safe, checks: approvedChecks }
}
// The Sprite builds an index per symptom family from the approved Box records.
// Return only the topic requested. Verification answers never travel upstream.
export function lookup(book: Playbook, topic: string): Index {
  const candidates = book.records.filter((r) => r.topic === topic)
  const groups = (Object.hasOwn(anchors, topic) ? anchors[topic] : [])
    .map((sign) => ({
      sign,
      cases: candidates.filter((r) => r.signs.includes(sign)),
    }))
    .filter((x) => x.cases.length > 0)
  return {
    revision: book.revision,
    kind: book.kind,
    total: book.records.length,
    groups,
    ...(topic === 'checkout'
      ? {
          checks: book.checks,
          orderCounts: {
            one: candidates.filter((c) => c.signs.includes('one')).length,
            two: candidates.filter((c) => c.signs.includes('two')).length,
          },
        }
      : {}),
  }
}
