import support from '../../guides/bugbrief.json' with { type: 'json' }
import { anchors, checkedBook, checkedCard, type RecordCard } from '../../shared/casebook.ts'
import { classify, observedSigns } from './observations.ts'
import type { Saved } from './library.ts'
import { sampleBook } from './guides.ts'

const pref = 'bugbrief-approved-v1'
export type Selection = { keys: string[]; revision: number }
export const emptySelection: Selection = { keys: [], revision: 1 }
export function readSelection(): Selection {
  try {
    const input = JSON.parse(localStorage.getItem(pref) ?? 'null')
    if (
      input &&
      Number.isInteger(input.revision) &&
      input.revision > 0 &&
      input.revision <= 999999 &&
      Array.isArray(input.keys) &&
      input.keys.length <= 200 &&
      input.keys.every((v: unknown) => typeof v === 'string')
    )
      return { keys: [...new Set<string>(input.keys)], revision: input.revision }
  } catch {
    /* Private browsing may disable storage. */
  }
  return emptySelection
}
export function saveSelection(value: Selection) {
  localStorage.setItem(pref, JSON.stringify(value))
}
// Source IDs never become case references. Refs are scoped to this edition.
export function cardFor(item: Saved, n: number): RecordCard | undefined {
  const topic = item.profile?.topic ?? classify(item.report)
  const signs = item.profile?.signs ?? observedSigns(item.report, topic)
  if (!Object.hasOwn(anchors, topic) || !anchors[topic].some((k) => signs.includes(k))) return
  try {
    return checkedCard({ ref: 'BB-' + String(n + 1).padStart(3, '0'), topic, signs, approved: true })
  } catch {
    return
  }
}
export function createBook(saved: Saved[], selection: Selection) {
  const byId = new Map(saved.map((item) => [item.id, item]))
  const records: RecordCard[] = []
  for (const [n, id] of [...new Set(selection.keys)].entries()) {
    const found = byId.get(id)
    if (!found) continue
    const value = cardFor(found, n)
    if (value) records.push(value)
  }
  return checkedBook({
    revision: selection.revision,
    kind: 'reviewed',
    records,
    checks: sampleBook.checks,
  })
}
export function publication(saved: Saved[], selection: Selection) {
  const casebook = createBook(saved, selection)
  if (!casebook.records.length) throw new Error('Select a supported case.')
  const text = JSON.stringify({ format: support.format, guides: support.guides, casebook })
  if (new TextEncoder().encode(text).length > 65536) throw new Error('Choose fewer reports.')
  return text
}
