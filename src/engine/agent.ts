import { detect, mask, maskWithOffsets } from './privacy.ts'
import { predict, roles, type Role } from './classifier.ts'

export const fields = [
  'title',
  'steps',
  'observed',
  'expected',
  'environment',
  'frequency',
  'context',
] as const
export type Field = (typeof fields)[number]
export type Report = Record<Field, string> & { investigation?: string }
export type Edits = Partial<Report>
export type Origin = 'note' | 'answer' | 'edit' | 'suggestion'
export type Source = { text: string; start: number; end: number; origin: Origin }
export const labels: Report = {
  title: 'Report title',
  steps: 'Steps to reproduce',
  observed: 'Actual result',
  expected: 'Expected result',
  environment: 'Environment',
  frequency: 'Frequency',
  context: 'Additional context',
}
export const questions: Report = {
  title: 'What short title would help you find this later?',
  observed: 'What actually happened on screen?',
  steps: 'What did you do just before it happened?',
  expected: 'What did you expect to happen instead?',
  environment: 'Which device, app or browser were you using?',
  frequency: 'How often did it happen?',
  context: 'Is there any other context to include?',
}
export const empties: Report = {
  title: '',
  steps: '',
  observed: '',
  expected: '',
  environment: '',
  frequency: '',
  context: '',
}
export const requirements: Field[] = ['observed', 'steps', 'expected', 'environment', 'frequency']
const headingNames: [Field, RegExp][] = [
  ['title', /(?:title|summary|subject)/i],
  ['steps', /(?:steps?(?: to reproduce)?|repro(?:duction)?|how to reproduce|action)/i],
  [
    'observed',
    /(?:actual(?: result| behavio[u]?r)?|observed(?: result)?|problem|result|issue|what happened|bug)/i,
  ],
  ['expected', /(?:expected(?: result| behavio[u]?r)?|desired(?: result)?)/i],
  ['environment', /(?:environment|env|device|browser|os|version|platform)/i],
  ['frequency', /(?:frequency|occurrence|how often)/i],
  ['context', /(?:context|notes?|impact|details)/i],
]
const headings: [Field, RegExp][] = headingNames.map(([field, name]) => [
  field,
  new RegExp('^' + name.source + '\\s*[:–-]\\s*', 'i'),
])
// Replace exactly one whitespace character before an inline heading. Keeping the
// text length constant lets every quote map back to the original note.
const beforeHeading = new RegExp(
  '(^|[ \\t])((?:' + headingNames.map(([, name]) => name.source).join('|') + ')\\s*:)',
  'gim',
)
const countedAttempts =
  /^(?:(?:(?:it|this|that) (?:has )?(?:happened|happens|occurred|occurs)|I (?:tried|retried|reproduced (?:it|this))) )?(?:only )?(?:once|twice|(?:\d+|two|three|four|five|several) times)\b(?: (?:today|yesterday|so far|in a row))?[.!]?$/i
const uncertain =
  /^(?:(?:I(?:'m| am|’m) )?(?:unsure|not sure|uncertain)|I (?:wonder|don't know|don’t know|can['’]t tell)|(?:is it )?possible that|perhaps|maybe)\b/i
const device =
  /\b(?:macOS|win(?:dows)?\s*\d+|linux|ubuntu|safari|chrome|chromium|firefox|edge\s*\d+|brave\s*\d+|iPad(?:OS)?|iOS|iPhone|Android|Pixel\s*\d+|macbook|desktop|mobile|build\s+\d+|version\s+\d+)\b/i
const expected =
  /\b(?:should(?:n['’]t)?|supposed to|expect(?:ed|ing)?|ought to|wanted|would expect|normally|thought (?:this|it) would)\b/i
const frequency =
  /\b(?:every (?:single )?time|each time|[a-z\d]+ (?:times|of \d+ attempts)|\d+\/\d+|sometimes|always|intermittent(?:ly)?|occasionally|consistently|often|every attempt|every day|daily|both attempts|once so far|twice (?:today|this week|yesterday))\b/i
const outcome =
  /\b(?:crash(?:ed|es)?|fail(?:ed|s)?|freez(?:es|ing)|froze|missing|blank|stuck|empty|empties|gone|disappear(?:s|ed)?|won['’]t|can['’]t|cannot|didn['’]t|doesn['’]t|isn['’]t|not (?:work|visible|saved|shown)|nothing|wrong|instead|error|broken|disabled|greyed out|grayed out|inaccessible|stopped working|revert(?:ed|s)?|vanish(?:ed|es)?|turned (?:gray|grey|white|black)|won['’]t open|too (?:slow|small|large)|opens twice|timed out|timeout|times out|misaligned|invisible|overwrote|stalls?|spins?|redirects?|(?:shows?|creates?|created|sent|charged|loaded|posted|received|saved|added) (?:me )?(?:two|twice|duplicate|extra|only|nothing|the wrong)|(?:two|multiple|2) (?:copies|receipts?|confirmation (?:emails?|messages?))|forgot|hangs|duplicate[ds]?|never|lost|unable|spinning|unresponsive|no longer|wonky|out of sync|cut off|partially hidden|no (?:matches|results|(?:push |email )?(?:alert|notification|reminder)s?)|keeps|resets|flickers|unexpectedly|incorrect|overlap[s]?|blurry|(?:white|black) screen|(?:got|saw|received) (?:an?|two|several|multiple)|i (?:only )?(?:see|saw|got|received|get))\b/i
const verbs: Record<string, string> = {
  added: 'Add',
  add: 'Add',
  went: 'Go',
  go: 'Go',
  typed: 'Type',
  type: 'Type',
  opened: 'Open',
  open: 'Open',
  selected: 'Select',
  select: 'Select',
  clicked: 'Click',
  click: 'Click',
  tapped: 'Tap',
  tap: 'Tap',
  saved: 'Save',
  save: 'Save',
  entered: 'Enter',
  enter: 'Enter',
  pressed: 'Press',
  press: 'Press',
  hit: 'Hit',
  changed: 'Change',
  change: 'Change',
  switched: 'Switch',
  switch: 'Switch',
  created: 'Create',
  create: 'Create',
  chose: 'Choose',
  choose: 'Choose',
  signed: 'Sign',
  sign: 'Sign',
  started: 'Start',
  start: 'Start',
  launched: 'Launch',
  launch: 'Launch',
  scrolled: 'Scroll',
  scroll: 'Scroll',
  dragged: 'Drag',
  drag: 'Drag',
  applied: 'Apply',
  apply: 'Apply',
  navigated: 'Navigate',
  navigate: 'Navigate',
  refreshed: 'Refresh',
  refresh: 'Refresh',
  uploaded: 'Upload',
  upload: 'Upload',
  tried: 'Try',
  try: 'Try',
  returned: 'Return',
  return: 'Return',
  closed: 'Close',
  close: 'Close',
  logged: 'Log',
  log: 'Log',
  ran: 'Run',
  run: 'Run',
  moved: 'Move',
  move: 'Move',
  sent: 'Send',
  send: 'Send',
  reloaded: 'Reload',
  reload: 'Reload',
  enabled: 'Enable',
  enable: 'Enable',
  rotated: 'Rotate',
  rotate: 'Rotate',
  turned: 'Turn',
  turn: 'Turn',
  paid: 'Pay',
  pay: 'Pay',
  searched: 'Search',
  search: 'Search',
  filtered: 'Filter',
  filter: 'Filter',
  picked: 'Pick',
  pick: 'Pick',
  expanded: 'Expand',
  expand: 'Expand',
  installed: 'Install',
  install: 'Install',
  submitted: 'Submit',
  submit: 'Submit',
  reopened: 'Reopen',
  reopen: 'Reopen',
  restarted: 'Restart',
  restart: 'Restart',
  exported: 'Export',
  export: 'Export',
  downloaded: 'Download',
  download: 'Download',
}
const action = new RegExp(
  '^(?:(?:first|then|next|finally|after that),? +)?(?:I +(?:only +)?)?(' +
    Object.keys(verbs).join('|') +
    ')\\b',
  'i',
)
const joiner = new RegExp(
  '(?:, *(?:(?:and then|and|then|but) +)?| +(?:and then|and|then|but) +)(?=(?:I +)?(?:' +
    Object.keys(verbs).join('|') +
    ')\\b)',
  'gi',
)
const capitalize = (s: string) =>
  !s || /^(?:i(?:OS|Pad|Phone|Cloud|Mac)|macOS)/.test(s) ? s : s[0].toUpperCase() + s.slice(1)
const trimEnd = (s: string) => s.replace(/[.!;,]+$/, '').trim()
const sentence = (s: string) => capitalize(s) + (s && !/[.!?…]$/.test(s) ? '.' : '')
const noMarkers = (s: string) => s.replace(/\[[a-z]+ hidden\]/g, '').trim()
function role(text: string): Role {
  if (countedAttempts.test(text)) return 'frequency'
  if (expected.test(text) && !/\bas expected\b/i.test(text)) return 'expected'
  if (outcome.test(text)) return 'observed'
  if (action.test(text)) return 'steps'
  if (frequency.test(text)) return 'frequency'
  if (device.test(text)) return 'environment'
  const guess = predict(text)
  // A contact, a greeting, or a vague statement is not evidence of an expected result.
  if (guess === 'expected' && !/\b(?:want|thought|meant|intended|would)\b/i.test(text)) return 'context'
  if (guess === 'environment' && !/\b(?:laptop|tablet|phone|browser|app version)\b/i.test(text))
    return 'context'
  if (
    guess === 'frequency' &&
    !/\b(?:once|twice|times|attempts|repeat|reproduce|occasion|inconsistent)\b/i.test(text)
  )
    return 'context'
  return guess
}
// Keep noun lists intact. A coordinating conjunction splits only if the
// incoming phrase describes an outcome or a clearly labelled expectation.
function splitClauses(text: string) {
  const result: string[] = []
  for (const part of text.split(/\s*(?:→|->|=>|\s+but\s+|,\s*but\s+)\s*/i)) {
    const joint =
      /(?:,\s*|\s+)(?:(?:and then|and|then)\s+)?(?=(?:I (?:expected|expect|got|see|received)|it |nothing |my |the |this |there |now |(?:an? )?error )\b)|(?:,\s*(?:(?:and then|and|then)\s+)?|\s+(?:and then|and|then)\s+)(?=(?:got|saw|received|found)\b)/gi
    let offset = 0
    for (const match of part.matchAll(joint)) {
      const left = part.slice(offset, match.index).trim()
      const right = part.slice(match.index + match[0].length)
      if (
        !left ||
        /^(?:i|when|after|once|every time|on|using|from|in|the|a|my|but|then|it|as|as soon as|actually|correction|update|on second look)$/i.test(
          left,
        )
      )
        continue
      if (/^(?:the |my |this |there |it |an? error )/i.test(right) && !/(?:and|then|,)/i.test(match[0]))
        continue
      if (!(outcome.test(right) || expected.test(right) || /^(?:got|saw|received|found)\b/i.test(right)))
        continue
      result.push(left)
      offset = match.index + match[0].length
    }
    result.push(part.slice(offset))
  }
  return result
}
function format(text: string, field: Field) {
  const plain = trimEnd(text)
  if (field === 'steps')
    return sentence(
      plain.replace(action, (_, verb: string) => verbs[verb.toLowerCase()]).replace(/\bmy\b/gi, 'the'),
    )
  if (field === 'expected') {
    const target = plain.replace(
      /^(?:(?:i|we) (?:would )?(?:expected|expect|was expecting|were expecting|wanted) |expecting |expected )/i,
      '',
    )
    if (/^to /i.test(target)) return sentence(plain)
    const desire = target.match(/^(it|this|(?:the|my) [\w -]{1,50}?) to (.+)$/i)
    if (desire) return sentence(desire[1] + ' should ' + desire[2])
    return sentence(target)
  }
  if (field === 'frequency' || field === 'environment' || field === 'title') return capitalize(plain)
  return sentence(text)
}
function titleOf(actual: string) {
  const first = actual.split(/(?<=[.!?])\s+/)[0]
  const title = capitalize(
    trimEnd(first)
      .replace(/^(?:I )?(?:got|received|saw|see|get) /i, '')
      .replace(/^(?:the |a |an )/i, ''),
  )
  return title.length > 85 ? title.slice(0, 82).replace(/\s+\S*$/, '') + '…' : title
}
export function compose(raw: string, fixes: Edits = {}, answers: Edits = {}) {
  const findings = detect(raw)
  const { safe, map } = maskWithOffsets(raw, findings)
  const sources = Object.fromEntries(fields.map((key) => [key, []])) as unknown as Record<
    Field,
    Source[]
  >
  const report = { ...empties }
  const group: Record<Field, string[]> = {
    title: [],
    steps: [],
    observed: [],
    expected: [],
    environment: [],
    frequency: [],
    context: [],
  }
  function add(key: Field, text: string, from: Source) {
    const value = format(text, key)
    if (!value || group[key].includes(value)) return
    group[key].push(value)
    sources[key].push(from)
  }
  let inside: Field | undefined
  const lines = safe.replace(
    beforeHeading,
    (_, space: string, name: string) => (space ? '\n' : '') + name,
  )
  for (const entry of lines.matchAll(/[^\r\n]+/gu)) {
    const line = entry[0].trim()
    const header = headings.find(([, re]) => re.test(line))
    if (header) inside = header[0]
    const body = header ? line.replace(header[1], '') : line
    const numberedLine = /^\d+[.)]\s+/.test(body)
    if (!body) continue
    const bodyStart = entry.index + entry[0].lastIndexOf(body)
    const sentenceBreaks = numberedLine
      ? /(?:\d+[.)]\s+)?\S.*?(?:[.!?;]+(?=\s|$)|(?=\s+\d{1,2}[.)]\s)|$)/gu
      : /\S.*?(?:[.!?;]+(?=\s|$)|$)/gu
    const matches = body.matchAll(sentenceBreaks)
    for (const part of matches) {
      const numbered = numberedLine || /^\s*(?:\d+[.)]\s+|[-•*]\s+)/.test(part[0])
      const content = part[0].replace(/^\s*(?:\d+[.)]\s+|[-•*]\s+)?/, '').trim()
      if (!content) continue
      const from = bodyStart + part.index + part[0].indexOf(content)
      const source: Source = {
        text: content,
        start: map[from],
        end: map[from + content.length],
        origin: 'note',
      }
      let clean = source.text
        .replace(/^(?:hey|hi|hello|help|ugh|okay|ok)(?: there)?[!,.\s]+/i, '')
        .trim()
      if (!/[\p{L}\p{N}]/u.test(noMarkers(clean))) continue
      if (
        /^(?:my )?(?:e-?mail(?: address)?|account|phone|contact(?: me)?|reach me|user id|sent by|customer|reported by)(?: is| at|\s*[:=])?.*\[\w+ hidden\]/i.test(
          clean,
        )
      )
        continue
      if (/^(?:thanks|please help|thank you|see attached|hello|hi|hey)[\s!.]*$/i.test(clean)) continue
      clean = clean.replace(/^(?:then|next),?\s+/i, '')
      // A question about a possible outcome is not an observation.
      if (
        !inside &&
        (uncertain.test(clean) ||
          /^(?:did|can|could|was|were|has|have|is|are|do|does|will|would|who|why|how|what|where|when)\b.*\?$/i.test(
            clean,
          ))
      ) {
        add('context', clean, source)
        continue
      }
      const pieces =
        inside === 'steps' ? clean.split(/\s*(?:→|->|=>)\s*/) : inside ? [clean] : splitClauses(clean)
      for (const piece of pieces) {
        let value = piece.trim().replace(/^and\s+/i, '')
        if (!value) continue
        if (!inside && !expected.test(value)) {
          const env = value.match(
            /\b(?:on|using|in|with)\s+(?:my |an? )?((?:chrome|safari|firefox|macos|android|ios|iphone|windows|ipad|linux|ubuntu|edge)(?:\s*v?\d+(?:\.\d+)*)?(?:\s+on\s+(?:windows|macos|ios|android|ipad|iphone)(?:\s+\d+(?:\.\d+)*)?)?)\b/i,
          )
          if (
            env &&
            (outcome.test(value) ||
              frequency.test(value) ||
              action.test(
                value
                  .replace(env[0], '')
                  .trim()
                  .replace(/^[, ]+/, ''),
              ))
          ) {
            add('environment', env[1], source)
            value = value
              .replace(env[0], '')
              .trim()
              .replace(/^[, ]+/, '')
              .replace(/\s+([.!?,])/g, '$1')
          }
          const often = value.match(
            /\b(?:every (?:single )?time|each time|sometimes|always|intermittently|occasionally|every day|daily|every attempt)\b/i,
          )
          if (often && (outcome.test(value) || action.test(value))) add('frequency', often[0], source)
          const repeated = value.match(
            /\b(?:\d+|several|two|three|four|five) (?:times|of \d+ attempts)\b/i,
          )
          if (repeated && outcome.test(value) && !action.test(value))
            add('frequency', repeated[0], source)
          const when = value.match(
            /\b(?:every (?:single )?time|each time|when|(?:even )?after|whenever)\s+(I [^,.!?]+)/i,
          )
          if (when && outcome.test(value) && action.test(when[1]) && !outcome.test(when[1])) {
            add('steps', when[1], source)
            value = value
              .replace(when[0], '')
              .trim()
              .replace(/^[, ]+/, '')
              .replace(/\s+([.!?,])/g, '$1')
          }
        }
        if (!value || /^i$/i.test(value)) continue
        const combined = value.match(
          /^(?:when|after|whenever) (I .{1,65}) ((?:the|my|this|that) .{1,60}? (?:is|was|becomes|looks) .+)$/i,
        )
        if (!inside && combined && action.test(combined[1]) && outcome.test(combined[2])) {
          add('steps', combined[1], source)
          value = combined[2]
        }
        const trigger = value.replace(/^(?:when|whenever|after|once)\s+(?=I\s+)/i, '')
        if (action.test(trigger)) value = trigger
        const key =
          inside === 'steps' && !numbered && outcome.test(value)
            ? 'observed'
            : (inside ?? (numbered && !outcome.test(value) ? 'steps' : role(value)))
        if (key === 'steps') {
          for (const step of value.split(joiner).filter(Boolean)) add(key, step, source)
        } else add(key, value, source)
      }
    }
    if (header || (inside && inside !== 'steps')) inside = undefined
  }
  for (const key of fields) {
    report[key] = group[key].join(
      key === 'steps' ? '\n' : key === 'environment' || key === 'frequency' ? ' · ' : ' ',
    )
    if (fixes[key] !== undefined || answers[key] !== undefined) {
      const text = mask((fixes[key] ?? answers[key] ?? '').trim())
      report[key] = text
      sources[key] = text
        ? [{ text, start: -1, end: -1, origin: fixes[key] !== undefined ? 'edit' : 'answer' }]
        : []
    }
  }
  // Keep a supplied title, but always derive automatic titles from the final
  // observation. Clearing or correcting it must also clear any stale summary.
  if (!group.title.length && fixes.title === undefined && answers.title === undefined) {
    report.title = titleOf(report.observed)
    sources.title = sources.observed.slice(0, 1)
  }
  const missing = requirements.filter((k) => !report[k])
  return { report, sources, findings, missing }
}
export type Draft = ReturnType<typeof compose>
export function toMarkdown(report: Report, attachment = false) {
  const safe = (s: string) => mask(s).replace(/([\\`*_[\]<>#|~])/g, '\\$1')
  const parts = ['# ' + safe(report.title || 'Untitled bug report')]
  for (const key of roles) {
    if (!report[key]) continue
    const value =
      key === 'steps'
        ? report.steps
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean)
            .map((s, i) => i + 1 + '. ' + safe(s))
            .join('\n')
        : safe(report[key])
    parts.push('## ' + labels[key] + '\n\n' + value)
  }
  if (report.investigation)
    parts.push('## Investigation\n\n' + safe(report.investigation).split('\n').join('  \n'))
  if (attachment) parts.push('## Screenshot\n\n![Reviewed screenshot](evidence.png)')
  return parts.join('\n\n') + '\n'
}
