import assert from 'node:assert/strict'
import test from 'node:test'
import examples from './feedback.json' with { type: 'json' }
import { compose } from '../src/engine/agent.ts'
import { samples } from '../src/engine/examples.ts'
import { estimate, sampleBook, refineGuide } from '../src/engine/guides.ts'
import {
  investigate,
  requestFor,
  withInvestigation,
  summary,
  recordCheck,
} from '../src/engine/investigate.ts'
import { historyRead, isDoubleReceipt } from '../src/engine/observations.ts'
import { publication } from '../src/engine/history.ts'
import { checkedBook, lookup } from '../shared/casebook.ts'
import { parsePublication, plan, bundled } from '../server/agent.mjs'

function run(answers = {}, text = samples[0].notes, knowledge = bundled) {
  const draft = compose(text)
  const state = requestFor(draft, answers, false)
  const result = plan(state, { ...knowledge, library: 'box' })
  const info = investigate(draft.report, answers, result)
  return { draft, state, info, report: withInvestigation(draft, info, false).report }
}
for (const row of examples)
  test('Feedback regression / ' + row.series, () => {
    const { draft, state, info } = run({}, row.raw)
    assert.equal(state.topic, row.topic)
    assert.ok(info.related.length)
    if (row.check === 'known') {
      assert.equal(info.checks.count, 'one')
      assert.equal(info.prompt.key, 'reference')
      assert.equal(state.known & 32, 32)
    }
    if (row.check === 'uncertain') {
      assert.equal(info.prompt.key, 'count')
      assert.match(draft.report.context, /Was I charged twice\?/)
    }
    if (row.series === 'Notification about a payment') {
      const guide = estimate(state).guide
      assert.match(refineGuide(guide, draft.report.expected, 'built-in').question, /other push/)
      assert.equal(refineGuide(guide, draft.report.expected, 'box'), guide)
    }
  })
test('Questions, wishes, payment count and a number of messages are not verified orders', () => {
  for (const text of [
    'Are there two orders?',
    'I thought there were two orders.',
    'There might be two orders.',
    'I expected one order.',
    'I paid once.',
    'I see two order confirmations.',
    'I see one order number.',
    'There are not two orders.',
  ])
    assert.equal(historyRead(text).count, undefined, text)
  assert.equal(historyRead('I have not checked my order history.').count, 'unknown')
  assert.equal(historyRead('Order history shows two. Correction: I see only one order.').count, 'one')
  assert.equal(historyRead('I see one order. There are two orders.').clash, true)
  for (const text of [
    'I never received two receipts.',
    'I got multiple receipts.',
    'I got three receipts.',
  ])
    assert.equal(isDoubleReceipt(text), false)
})
test('The same browser packet can lead to three different investigations', () => {
  const one = run({ count: 'one', reference: 'same' })
  const two = run({ count: 'two', purchase: 'both' })
  const unknown = run({ count: 'unknown', reference: 'unsure' })
  assert.deepEqual(one.state, two.state)
  assert.deepEqual(one.state, unknown.state)
  assert.deepEqual(
    one.info.related.map((h) => h.card.ref),
    ['BB-108', 'BB-115'],
  )
  assert.deepEqual(
    two.info.related.map((h) => h.card.ref),
    ['BB-122'],
  )
  assert.equal(unknown.info.related.length, 3)
  assert.match(one.report.investigation, /notifications team/)
  assert.match(two.report.investigation, /checkout team/)
  assert.match(unknown.report.investigation, /Leave the order count open/)
  assert.equal(new Set([one.report.title, two.report.title, unknown.report.title]).size, 3)
  for (const { report } of [one, two, unknown]) {
    assert.match(report.investigation, /Payment status is unverified/)
    assert.doesNotMatch(report.investigation, /BB-\d/)
  }
  assert.match(summary(two.info, true), /BB-122/)
  assert.doesNotMatch(summary(two.info, true), /BB-115/)
})
test('Correcting the count discards irrelevant answers and respects title edits', () => {
  const { info, draft } = run()
  assert.deepEqual(recordCheck({ count: 'one', reference: 'same' }, info.prompt, 'two'), {
    count: 'two',
  })
  assert.deepEqual(recordCheck({}, info.prompt, 'bad'), {})
  const revised = run({ count: 'two', purchase: 'unrelated' }).info
  assert.equal(revised.prompt.key, 'reference')
  assert.equal(withInvestigation(draft, revised, true).report.title, draft.report.title)
  assert.equal(run({ count: 'one', reference: 'different' }).info.status, 'Different references')
})
test('Conflicting evidence overrides confident headlines and next steps', () => {
  const { report, info } = run({ count: 'two', purchase: 'both' }, examples[0].raw)
  assert.equal(info.stage, 'conflict')
  assert.match(report.title, /conflicting/)
  assert.match(report.investigation, /Recheck/)
  assert.doesNotMatch(report.investigation, /checkout team|notifications team/)
})
test('The Sprite indexes one topic and can change the next check without rebuilding', () => {
  const data = structuredClone(bundled)
  data.book.revision = 2
  data.book.checks.one = { check: 'timing', question: 'Did both emails arrive together?' }
  const result = run({ count: 'one' }, undefined, data)
  assert.equal(result.info.prompt.key, 'timing')
  assert.equal(result.info.index.revision, 2)
  assert.deepEqual(result.info.index.orderCounts, { one: 2, two: 1 })
  assert.ok(result.info.index.groups.flatMap((g) => g.cases).every((r) => r.topic === 'checkout'))
  assert.equal(lookup(sampleBook, 'layout').checks, undefined)
  const late = run({ count: 'one', timing: 'apart' }, undefined, data).info
  assert.equal(late.prompt, undefined)
  assert.match(late.action, /resend/)
  assert.match(run({ count: 'one', timing: 'together' }, undefined, data).info.action, /together/)
})
test('An explicit correction keeps its meaning after splitting sentences', () => {
  const corrected = run(
    {},
    'I received two receipts. Order history shows one order. Actually, I see two orders.',
  )
  assert.equal(corrected.info.conflict, false)
  assert.equal(corrected.info.checks.count, 'two')
  assert.equal(corrected.info.prompt.key, 'purchase')
  const mixed = run({}, 'I received two receipts. I see one order. I see two orders.')
  assert.equal(mixed.info.stage, 'conflict')
  assert.equal(mixed.info.prompt.key, 'count')
})
test('Payment action counts and confirmation email variants stay separate from order counts', () => {
  const { report, info } = run(
    {},
    'I only tapped Pay once, but I got two emails confirming the purchase.',
  )
  assert.equal(report.steps, 'Tap Pay once.')
  assert.equal(report.frequency, '')
  assert.equal(info.prompt.key, 'count')
})
test('Compound reports retain their action, symptom and category', () => {
  for (const [topic, note] of [
    ['documents', 'Exported the chart to CSV and got an empty file.'],
    ['search', 'I searched for a saved draft and the search returned no matches.'],
    ['layout', 'When I rotate my phone the last button is partially hidden.'],
  ]) {
    const { info, report } = run({}, note)
    assert.equal(info.topic, topic)
    assert.ok(report.observed && report.steps)
  }
  const n = run({}, 'After checkout, no push alert arrived on Android.')
  assert.equal(n.info.topic, 'notification')
  assert.equal(n.report.environment, 'Android')
  assert.match(n.report.observed, /no push alert/)
})
test('Only chosen observation codes survive publication and re-import', () => {
  const { report, info } = run({ count: 'one', reference: 'same' })
  const item = {
    id: 'private-key',
    report: { ...report, title: 'Private title' },
    image: 'private.png',
    profile: { topic: info.topic, signs: info.signs },
  }
  const json = publication([item, { ...item, id: 'skipped' }], { keys: [item.id], revision: 5 })
  assert.doesNotMatch(json, /private|maya|@|safari|BB-108|tote|skipped/i)
  const { book } = parsePublication(JSON.parse(json))
  assert.equal(book.revision, 5)
  assert.deepEqual(book.records, [
    { ref: 'BB-001', approved: true, topic: 'checkout', signs: info.signs },
  ])
  assert.throws(() => publication([item], { keys: [], revision: 6 }))
})
test('Reject invalid comparison records, conflicting labels and inappropriate checks', () => {
  const first = sampleBook.records[0]
  for (const patch of [
    { approved: false },
    { note: 'full text' },
    { signs: ['one', 'two', 'receipts'] },
    { ref: 'customer-name' },
    { signs: ['unknown'] },
    { topic: 'invalid' },
  ]) {
    assert.throws(() => checkedBook({ ...sampleBook, records: [{ ...first, ...patch }] }))
  }
  assert.throws(() => checkedBook({ ...sampleBook, records: [first, first] }))
  assert.throws(() =>
    checkedBook({ ...sampleBook, checks: { ...sampleBook.checks, one: sampleBook.checks.two } }),
  )
})
