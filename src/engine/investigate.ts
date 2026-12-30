import { type Draft, type Report } from './agent.ts'
import { type Plan, signals } from './guides.ts'
import {
  align,
  readFacts,
  observedSigns,
  reportText,
  isDoubleReceipt,
  classify,
  type Answers,
  type Match,
} from './observations.ts'
import { type Check, type Index, type Marker } from '../../shared/casebook.ts'

export type Question = {
  key: keyof Answers
  question: string
  choices: { text: string; value: string }[]
}
export type Investigation = {
  topic: string
  stage: 'check' | 'conflict' | 'open' | 'review' | 'supported'
  status: string
  takeaway: string
  action: string
  facts: string[]
  title?: string
  prompt?: Question
  checks: Answers
  signs: Marker[]
  candidates: Match[]
  related: Match[]
  index: Index | null
  library: Plan['library']
  receipt: boolean
  countSource?: string
  conflict: boolean
}
export const choiceOptions: Record<keyof Answers, [string, string][]> = {
  count: [
    ['One order', 'one'],
    ['Two orders', 'two'],
    ['Not checked', 'unknown'],
  ],
  purchase: [
    ['Both match', 'both'],
    ['Only one', 'unrelated'],
    ['Not sure', 'unsure'],
  ],
  reference: [
    ['Same number', 'same'],
    ['Different', 'different'],
    ['Can’t check', 'unsure'],
  ],
  timing: [
    ['Same time', 'together'],
    ['Different times', 'apart'],
    ['Not sure', 'unsure'],
  ],
  defer: [['Leave open', 'later']],
}
const ask = (key: keyof Answers, question: string): Question => ({
  key,
  question,
  choices: choiceOptions[key].map(([text, value]) => ({ text, value })),
})
export function recordCheck(state: Answers, q: Question, value: string): Answers {
  if (!q.choices.some((c) => c.value === value)) return state
  if (q.key === 'count') return { count: value as Answers['count'] }
  if (q.key === 'purchase') return { count: state.count, purchase: value as Answers['purchase'] }
  return { ...state, [q.key]: value }
}
export function requestFor(draft: Draft, answers: Answers, hasAnswer: boolean, useCount = true) {
  const text = reportText(draft.report)
  const count =
    classify(draft.report) === 'checkout' &&
    isDoubleReceipt(text) &&
    !!(answers.count || readFacts(draft.report).count)
  return signals(text, draft.missing, hasAnswer || (useCount && count))
}
const suggestions: Record<string, string> = {
  upload:
    'Record the file type, approximate size and where the upload stopped. Keep the original file private.',
  documents: 'Compare the source preview with the exported file using the same settings.',
  search: 'Compare the same search with and without filters.',
  layout: 'Record the window size and orientation. Compare with a wider view.',
  editor: 'Check whether the save indicator appeared before switching away.',
  notification: 'Compare notification settings with the channel where delivery was expected.',
}
function guidance(topic: string, r: Report, signs: Marker[]) {
  if (signs.includes('visible'))
    return 'The source preview had content. Check the export step using the same settings.'
  if (signs.includes('invisible'))
    return 'The content was already missing in the preview. Check the source view first.'
  if (signs.includes('saved'))
    return 'A save was indicated. Compare the reopened draft with the last saved state.'
  if (signs.includes('unsaved')) return 'Check whether saving finishes before the tab changes.'
  if (signs.includes('filter'))
    return 'Repeat the query without the filter and compare the result count.'
  if (topic === 'layout' && /full screen|narrow/i.test(r.context))
    return 'Compare the same view at both widths and note where the control stops fitting.'
  return suggestions[topic] || ''
}
export function investigate(report: Report, choices: Answers, plan: Plan): Investigation | undefined {
  const topic = classify(report)
  const receipt = topic === 'checkout' && isDoubleReceipt(reportText(report))
  const prior = readFacts(report)
  const count = choices.count ?? prior.count
  const checks: Answers = receipt
    ? { ...choices, count, reference: choices.reference ?? prior.reference }
    : {}
  const signs = observedSigns(report, topic, checks)
  const rows = (plan.index?.groups ?? []).filter((g) => signs.includes(g.sign)).flatMap((g) => g.cases)
  const candidates = align(signs, [...new Map(rows.map((row) => [row.ref, row])).values()])
  const related = candidates.filter((hit) => !hit.conflicts.length)
  if (!receipt && !related.length) return
  const facts: string[] = []
  const base: Investigation = {
    topic,
    stage: 'check',
    status: 'Related reports',
    takeaway: 'The same symptom appears in earlier reports.',
    action: guidance(topic, report, signs),
    facts,
    checks,
    signs,
    candidates,
    related,
    index: plan.index,
    library: plan.library,
    receipt,
    countSource: !choices.count ? prior.source : undefined,
    conflict: false,
  }
  if (!receipt) return base
  const firstClaim = /\b(?:for|from|about) (?:the )?(?:same|one) order\b/i.test(report.observed)
  const conflict =
    (!choices.count && prior.clash) ||
    (firstClaim &&
      ((count === 'two' && checks.purchase !== 'unrelated') || checks.reference === 'different')) ||
    (!!choices.reference && !!prior.reference && choices.reference !== prior.reference) ||
    (checks.purchase === 'both' && checks.reference === 'same') ||
    (!!choices.count && !!prior.count && prior.count !== 'unknown' && choices.count !== prior.count)
  base.conflict = conflict
  if (conflict) facts.push('The initial account and the follow-up need reconciliation.')
  if (count)
    facts.push(
      count === 'one'
        ? 'One order appears in order history.'
        : count === 'two'
          ? 'Two orders appear in order history.'
          : 'Order history has not been checked.',
    )
  if (checks.purchase)
    facts.push(
      checks.purchase === 'both'
        ? 'Both entries match this checkout.'
        : checks.purchase === 'unrelated'
          ? 'Only one entry matches this checkout.'
          : 'The link between the orders and this purchase is unclear.',
    )
  if (checks.reference)
    facts.push(
      checks.reference === 'same'
        ? 'The receipt references match.'
        : checks.reference === 'different'
          ? 'The receipt references differ.'
          : 'Receipt references could not be compared.',
    )
  if (checks.timing)
    facts.push(
      checks.timing === 'together'
        ? 'The messages have matching timestamps.'
        : checks.timing === 'apart'
          ? 'The messages arrived at different times.'
          : 'The message times are unknown.',
    )
  const question = (key: Check, question: string) => (checks[key] ? undefined : ask(key, question))
  const book = plan.index?.checks
  const pending = (
    stage: Investigation['stage'],
    status: string,
    title: string | undefined,
    takeaway: string,
    action: string,
    prompt?: Question,
  ): Investigation => ({
    ...base,
    stage: conflict ? 'conflict' : stage,
    status: conflict ? 'Check conflicting details' : status,
    title: conflict ? 'Two receipts with conflicting order details' : title,
    takeaway: conflict ? 'The order details disagree. A cause cannot be inferred yet.' : takeaway,
    action: conflict
      ? 'Recheck the order list and receipt numbers, then correct the note or the follow-up.'
      : action,
    prompt,
  })
  if (!count) {
    const query =
      plan.orderCheck && plan.next === 'context' && plan.guide
        ? ask(
            'count',
            prior.clash ? 'The counts disagree. What does order history show now?' : plan.guide.question,
          )
        : undefined
    return pending(
      'check',
      'Order count unverified',
      firstClaim ? 'Two receipt messages reported' : undefined,
      'The messages alone cannot establish a second payment.',
      'Check order history for this checkout.',
      query,
    )
  }
  if (count === 'two') {
    if (checks.purchase === 'both') {
      return pending(
        'review',
        'Possible duplicate order',
        'Two matching orders reported',
        'Two order entries match this purchase.',
        'Ask the checkout team to compare both order records before drawing conclusions about payment.',
      )
    }
    if (checks.purchase !== 'unrelated') {
      return pending(
        'open',
        'Two orders to verify',
        'Two receipts and two orders visible',
        'A second entry could belong to another purchase.',
        'Compare checkout time and items for both orders.',
        book && plan.orderCheck ? question('purchase', book.two.question) : undefined,
      )
    }
  }
  const unverified = count === 'unknown'
  const spec = unverified ? book?.unknown : book?.one
  const prompt = spec && plan.orderCheck ? question(spec.check, spec.question) : undefined
  if (checks.reference === 'different') {
    return pending(
      'review',
      'Different references',
      'Two receipts with different references',
      'The messages refer to different order numbers.',
      'Check which reference belongs to this checkout and whether the order list is current.',
    )
  }
  if (checks.reference === 'same' && !unverified && !(spec?.check === 'timing' && prompt)) {
    return pending(
      'supported',
      'Likely repeat email',
      'Two receipts for the same order',
      'One matching order and the same reference point to repeated email delivery.',
      'Ask the notifications team to compare delivery events for this order.',
    )
  }
  if (unverified) {
    return pending(
      'open',
      'Order count unknown',
      'Two receipts, order count unknown',
      checks.reference === 'same'
        ? 'The references agree. The order count is still unknown.'
        : 'Receipt count alone cannot confirm an order count.',
      'Leave the order count open until someone checks order history.',
      checks.reference ? undefined : prompt,
    )
  }
  if (checks.timing === 'apart')
    return pending(
      'open',
      'Separate delivery times',
      'Two receipts at different times',
      'The receipts arrived at different times for one visible purchase.',
      'Compare the delivery timestamps with any request to resend the receipt.',
    )
  if (checks.timing === 'together')
    return pending(
      'open',
      'Matching delivery times',
      'Two receipts at the same time',
      'Matching timestamps alone cannot identify the cause.',
      'Ask the notifications team whether the same order triggered two messages together.',
    )
  return pending(
    'open',
    'One matching order',
    count === 'two' ? 'Two receipts, one matching order' : 'Two receipts, one order visible',
    'One relevant order is visible. Receipt delivery still needs a check.',
    spec?.check === 'timing' && prompt
      ? 'Compare the two delivery times.'
      : 'Compare the order numbers privately or check delivery records.',
    prompt,
  )
}

export function sourceLabel(i: Investigation) {
  const source =
    i.library === 'box'
      ? 'Box'
      : i.library === 'unavailable'
        ? 'Offline fallback'
        : i.index?.kind === 'reviewed'
          ? 'On this device'
          : 'Built-in'
  return i.index
    ? source +
        ' · ' +
        (i.index.kind === 'example' ? 'example cases' : 'reviewed cases') +
        ' · v' +
        i.index.revision
    : source
}
export function summary(i: Investigation, cite = false) {
  const detail = i.receipt ? [...i.facts, i.takeaway, 'Payment status is unverified.'] : []
  if (i.action) detail.push('Next step — ' + i.action)
  if (cite && i.related.length) {
    detail.push(
      'Similar symptoms only — ' +
        sourceLabel(i) +
        ' · ' +
        i.related
          .slice(0, 5)
          .map((hit) => hit.card.ref)
          .join(', ') +
        '.',
    )
  }
  return detail.join('\n')
}
export function withInvestigation(
  draft: Draft,
  i: Investigation | undefined,
  customTitle: boolean,
  cite = false,
): Draft {
  if (!i) return draft
  const report: Report = { ...draft.report, investigation: summary(i, cite) }
  const sources = { ...draft.sources }
  if (i.title && !customTitle) {
    report.title = i.title
    sources.title = [
      ...draft.sources.observed,
      ...i.facts.map((text) => ({ text, start: -1, end: -1, origin: 'suggestion' as const })),
    ]
  }
  return { ...draft, report, sources }
}
