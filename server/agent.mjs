import { readFileSync } from 'node:fs'
import { checkedBook, lookup } from '../shared/casebook.ts'

// The agent receives a coarse category and completeness flags, never free-form input.
export const topics = [
  'checkout',
  'documents',
  'editor',
  'notification',
  'upload',
  'layout',
  'search',
  'general',
]
export const order = ['observed', 'steps', 'expected', 'environment', 'frequency']
export function validateGuide(spec) {
  if (
    spec?.format !== 'bugbrief-guides-v1' ||
    !Array.isArray(spec.guides) ||
    !spec.guides.length ||
    spec.guides.length > topics.length
  )
    throw new Error('Invalid guide format')
  const seen = new Set()
  const plain = (v, limit) =>
    typeof v === 'string' && v.trim().length > 0 && v.length <= limit && !/[<>\u0000-\u001f]/.test(v)
  return spec.guides.map(({ topic, name, question, choices, after }) => {
    if (
      !topics.includes(topic) ||
      seen.has(topic) ||
      !plain(name, 32) ||
      !plain(question, 170) ||
      !order.includes(after) ||
      !Array.isArray(choices) ||
      choices.length > 3 ||
      !choices.every((c) => plain(c, 26))
    )
      throw new Error('Invalid guide entry')
    seen.add(topic)
    return { topic, name, question, choices, after }
  })
}
export function parsePublication(spec) {
  return {
    guides: validateGuide(spec),
    book: spec.casebook === undefined ? null : checkedBook(spec.casebook),
  }
}
export const bundled = parsePublication(
  JSON.parse(readFileSync(new URL('../guides/bugbrief.json', import.meta.url), 'utf8')),
)
export const builtIn = bundled.guides
export function plan(state, knowledge) {
  if (
    !state ||
    Object.keys(state).sort().join(',') !== 'known,topic' ||
    !topics.includes(state.topic) ||
    !Number.isInteger(state.known) ||
    state.known < 0 ||
    state.known > 63
  )
    return null
  const guide = knowledge.guides.find((g) => g.topic === state.topic)
  const queue = order.filter((_, i) => (state.known & (1 << i)) === 0)
  const done = (state.known & 32) !== 0
  if (guide && !done) {
    const priority = order.indexOf(guide.after)
    const at = queue.findIndex((key) => order.indexOf(key) > priority)
    queue.splice(at < 0 ? queue.length : at, 0, 'context')
  }
  const next = queue[0] ?? null
  const book =
    knowledge.book === undefined && knowledge.guides === builtIn ? bundled.book : knowledge.book
  return {
    next,
    guide: next === 'context' ? guide : null,
    library: knowledge.library,
    index: book ? lookup(book, state.topic) : null,
    orderCheck:
      state.topic === 'checkout' &&
      guide?.choices.join('|') === 'One order|Two orders|Not checked' &&
      !!book,
  }
}
