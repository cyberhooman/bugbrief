import type { Decision, Marker, RecordCard } from '../../shared/casebook.ts'
import { anchors, incompatible, markers } from '../../shared/casebook.ts'
import type { Report } from './agent.ts'
import { topicFor } from './guides.ts'

export type Answers = {
  count?: Decision
  purchase?: 'both' | 'unrelated' | 'unsure'
  reference?: 'same' | 'different' | 'unsure'
  timing?: 'together' | 'apart' | 'unsure'
  defer?: 'later'
}
export type HistoryRead = {
  count?: Decision
  source?: string
  clash: boolean
  reference?: Answers['reference']
}
export function historyRead(text: string): HistoryRead {
  let count: Decision | undefined,
    source: string | undefined,
    reference: Answers['reference'],
    clash = false
  const sentences = text.split(/(?<=[.?!;])\s+|\n+/)
  for (const sentence of sentences) {
    const correction =
      /\b(?:correction|actually|update|on second look|checked again|double.checked|looked again)\b/i.test(
        sentence,
      )
    const s = sentence
      .split(/\b(?:correction|actually|update)\b[: ,]*/i)
      .at(-1)!
      .trim()
    if (
      s.endsWith('?') ||
      /\b(?:if|expect\w*|thought|might|maybe|perhaps|possibly|think|may|would|unsure|not sure|could|believe|should|hypothetical|assume[ds]?)\b/i.test(
        s,
      )
    )
      continue
    if (
      /\b(?:same|identical|matching) (?:order |receipt )?(?:numbers?|references?|ids?)\b/i.test(s) &&
      !/\b(?:no|not|never|different)\b/i.test(s)
    )
      reference = 'same'
    if (
      /\b(?:different|distinct) (?:order |receipt )?(?:numbers?|references?|ids?)\b/i.test(s) &&
      !/\b(?:no|not|never)\b/i.test(s)
    )
      reference = 'different'
    const notChecked =
      /\b(?:(?:have(?:n['’]t| not)|has(?:n['’]t| not)|did(?:n['’]t| not)|can(?:['’]t|not)|not|never) (?:yet )?(?:check|verify|confirm|access)(?:ed)? (?:my |the )?(?:order|history)|(?:order (?:history|count)|orders?) (?:is |was |has |been |still )*(?:unknown|unchecked|not (?:checked|confirmed|verified)))\b/i.test(
        s,
      )
    if (!notChecked && /\b(?:not|never|no|without|haven['’]t|didn['’]t|can['’]t)\b/i.test(s)) continue
    // Mentioning "the same order", a purchase action or two confirmation emails
    // is not a count. Require a statement about what the reporter checked.
    const verified =
      /\b(?:order history|(?:my|the) orders(?: page| screen| tab)?|history (?:shows?|lists?|has)|(?:I |we )(?:see|saw|counted|checked|found|can see|only see|can only see|verified|confirmed)|there (?:is|are|was|were)|there['’]s)\b/i.test(
        s,
      )
    const matches = [
      ...s.matchAll(
        /\b(one|1|two|2)\s+(?:matching |separate |distinct )?orders?\b(?! (?:confirmations?|receipts?|emails?|numbers?|references?|ids?|items?|records? sent)\b)/gi,
      ),
    ]
    const tail = s.match(
      /\b(?:history|orders (?:tab|page)) (?:shows?|lists?|has) (?:only |just )?(one|1|two|2)[.!]?$/i,
    )
    const numbers = matches.map((m) => m[1])
    if (!numbers.length && tail) numbers.push(tail[1])
    if (notChecked) {
      count = 'unknown'
      source = s
      clash = false
      continue
    }
    if (!verified || !numbers.length) continue
    if (correction) {
      count = undefined
      clash = false
    }
    for (const n of numbers) {
      const choice = /^(?:1|one)$/i.test(n) ? 'one' : 'two'
      if (count && count !== 'unknown' && count !== choice) clash = true
      count = choice
      source = s
    }
  }
  return { count: clash ? undefined : count, source, clash, reference }
}

export function reportText(report: Report) {
  return [report.title, report.observed, report.steps].filter(Boolean).join(' ')
}
export function readFacts(report: Report) {
  return historyRead([report.observed, report.context, report.steps].join('\n'))
}
export function isDoubleReceipt(s: string) {
  return (
    /\b(?:(?:two|2|double|duplicated?) (?:order |payment |purchase |e-?mail )?(?:receipts?|confirmations?|confirmation e-?mails?)|(?:receipts?|confirmation (?:e-?mails?|messages?)) (?:arrived |sent |received |came )?twice|(?:another|second) (?:order )?receipt|(?:two|2) e-?mails? confirming (?:my |the |this )?(?:purchase|order|payment))\b/i.test(
      s,
    ) &&
    !/\b(?:no|did(?:n['’]t| not) (?:get|receive)|not|never got|never received) (?:two|2|duplicate) (?:order |payment )?(?:receipts?|confirmations?)\b/i.test(
      s,
    )
  )
}

export function observedSigns(report: Report, topic: string, checks: Answers = {}): Marker[] {
  const s = reportText(report)
  const all = s + ' ' + report.environment + ' ' + report.frequency
  const out = new Set<Marker>()
  const on = (key: Marker, valid: boolean | undefined) => {
    if (valid) out.add(key)
  }
  if (topic === 'checkout') {
    on('receipts', isDoubleReceipt(s))
    on(
      'payOnce',
      /\b(?:pay|buy|place order|checkout|paid|submit|button) (?:just |only )?(?:one time|once)\b/i.test(
        s,
      ),
    )
    if (checks.count && checks.count !== 'unknown') out.add(checks.count)
    if (checks.purchase && checks.purchase !== 'unsure') out.add(checks.purchase)
    if (checks.reference && checks.reference !== 'unsure') out.add(checks.reference)
  }
  if (topic === 'upload') {
    on(
      'stalled',
      /\b(stuck|hangs|stalled?|stops?|hang|stalling|stopped|pending|spinning|never (?:finishes|completes))\b/i.test(
        s,
      ),
    )
    on('uploadError', /\b(fails?|failed|error|could not|unable|can['’]t)\b/i.test(s))
    on('image', /\b(image|photo|jpg|jpeg|png|picture)\b/i.test(s))
  }
  if (topic === 'documents') {
    on('exportBlank', /\b(?:blank|empty|white|missing|invisible)\b/i.test(s))
    on('exportError', /\b(?:fails?|failed|error|could not|unable)\b/i.test(s))
    on('csv', /\bcsv\b/i.test(s))
    on('visible', /visible before the export\? Yes\b/.test(report.context))
    on('invisible', /visible before the export\? No\b/.test(report.context))
  }
  if (topic === 'documents' || topic === 'upload') on('pdf', /\bpdf\b/i.test(s))
  if (topic === 'editor') {
    on('lost', /\b(?:disappear\w*|missing|gone|lost|empty|vanished|reset|revert\w*)\b/i.test(s))
    on('edit', /\b(?:draft|note|typed?|edit\w*)\b/i.test(s))
    on('switchTabs', /\b(?:tab|tabs)\b/i.test(s))
    on('saved', /indicator before leaving\? Yes\b/.test(report.context))
    on('unsaved', /indicator before leaving\? No\b/.test(report.context))
  }
  if (topic === 'notification') {
    on('missing', /\b(?:no|nothing|never|missing|didn['’]t|did not|absent)\b/i.test(s))
    on('delayed', /\b(?:late|delay\w*|hours later)\b/i.test(s))
    on('push', /\bpush\b/i.test(s + ' ' + report.expected))
  }
  if (topic === 'layout') {
    on('clipped', /\b(?:cut off|clipped|truncated|partially hidden|off.?screen)\b/i.test(s))
    on('overlap', /\b(?:overlap\w*|misaligned)\b/i.test(s))
    on('sideways', /\b(?:landscape|sideways)\b/i.test(all))
  }
  if (topic === 'search') {
    on('empty', /\b(?:empty|no (?:matches|results)|blank|nothing|zero results|0 results)\b/i.test(s))
    on('unrelatedResults', /\b(?:unrelated|wrong|irrelevant|incorrect)\b/i.test(s))
    on('filter', /filter applied\? Yes\b/.test(report.context))
  }
  const mobile = /\b(?:mobile|iPhone|Android|iOS|iPad|Pixel|phone)\b/i.test(report.environment)
  const desktop = /\b(?:Windows|macOS|desktop|MacBook|Ubuntu|Linux|laptop)\b/i.test(report.environment)
  on('mobile', mobile && !desktop)
  on('desktop', desktop && !mobile)
  on('always', /\b(?:every time|always|each time|consistently)\b/i.test(report.frequency))
  return [...out]
}

export function classify(report: Report) {
  return topicFor(reportText(report))
}
export type Match = { card: RecordCard; shared: Marker[]; conflicts: Marker[]; score: number }
export function align(signs: Marker[], candidates: RecordCard[]): Match[] {
  const here = new Set(signs)
  return candidates
    .filter((c) => anchors[c.topic]?.some((k) => here.has(k) && c.signs.includes(k)))
    .map((card) => {
      const shared = card.signs.filter((k) => here.has(k))
      const conflicts = card.signs.filter(
        (k) =>
          !here.has(k) &&
          incompatible.some(
            (pair) => !pair.includes('desktop') && pair.includes(k) && pair.some((v) => here.has(v)),
          ),
      )
      const score = shared.reduce(
        (sum, k) => sum + (['mobile', 'desktop', 'always'].includes(k) ? 1 : 3),
        0,
      )
      return { card, shared, conflicts, score }
    })
    .sort(
      (a, b) =>
        a.conflicts.length - b.conflicts.length ||
        b.score - a.score ||
        a.card.ref.localeCompare(b.card.ref),
    )
}
export function explain(signs: Marker[]) {
  return signs.map((k) => markers[k]).join(' · ')
}
