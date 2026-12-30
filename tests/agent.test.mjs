import test from 'node:test'
import assert from 'node:assert/strict'
import { compose, toMarkdown, empties } from '../src/engine/agent.ts'
import { detect, hideSelection, mask } from '../src/engine/privacy.ts'
import { masksForLine, makeRect } from '../src/engine/evidence.ts'
import { stem, archive, portableHTML } from '../src/engine/export.ts'
import { similar } from '../src/engine/library.ts'
import { samples } from '../src/engine/examples.ts'
import { predict } from '../src/engine/classifier.ts'
import { unzipSync, strFromU8 } from 'fflate'

test('checkout draft only contains supported facts', () => {
  const { report, missing, sources } = compose(samples[0].notes)
  assert.equal(report.title, 'Two receipts')
  assert.equal(report.context, 'Did I pay twice?')
  assert.doesNotMatch(report.observed, /same order|pay twice/i)
  assert.deepEqual(report.steps.split('\n'), [
    'Add a canvas tote to the cart.',
    'Go to checkout.',
    'Tap Pay once.',
  ])
  assert.equal(report.environment, 'Safari 18.2 on iPhone 15')
  assert.deepEqual(missing, ['frequency'])
  assert.equal(sources.steps.length, 3)
  assert.doesNotMatch(JSON.stringify(report), /charged|maya|example.com|severity/i)
})
test('the other fixtures do not borrow data or make up the expected result', () => {
  const pdf = compose(samples[1].notes)
  assert.deepEqual(pdf.missing, [])
  assert.equal(pdf.findings.length, 2)
  const note = compose(samples[2].notes)
  assert.deepEqual(note.missing, ['expected'])
  assert.equal(note.report.steps.split('\n').length, 3)
  assert.doesNotMatch(JSON.stringify(note.report), /Ticket|kai|48372|tote/)
})
test('the small sentence model recognizes paraphrases', () => {
  assert.equal(predict('I selected another file'), 'steps')
  assert.equal(predict('I am using a laptop'), 'environment')
  assert.equal(predict('An empty page is visible'), 'observed')
})
test('handles action followed by a consequence', () => {
  const { report } = compose('I clicked Save and got an error. I expected it to save.')
  assert.equal(report.steps, 'Click Save.')
  assert.equal(report.expected, 'It should save.')
  assert.match(report.observed, /got an error/i)
})
test('separates device, trigger and frequency without dropping provenance', () => {
  const raw = 'On Chrome 123 the page freezes every time I open settings. I expect it to load.'
  const { report, sources } = compose(raw)
  assert.equal(report.steps, 'Open settings.')
  assert.equal(report.frequency, 'Every time')
  assert.equal(report.environment, 'Chrome 123')
  assert.equal(report.observed, 'The page freezes.')
  const { start, end, text } = sources.observed[0]
  assert.equal(raw.slice(start, end), text)
})
test('headings, numbers, decimal versions and arrow steps', () => {
  const { report } = compose(
    'Steps:\n1. Open the menu\n2. Tap Save\nActual: It fails\nExpected: The change persists\nEnvironment: Chrome 123.0.14.2 on Windows 11',
  )
  assert.equal(report.steps, 'Open the menu.\nTap Save.')
  assert.equal(report.observed, 'It fails.')
  assert.equal(report.expected, 'The change persists.')
  assert.equal(report.environment, 'Chrome 123.0.14.2 on Windows 11')
  assert.equal(
    compose('Open settings -> click save -> the page is blank.').report.observed,
    'The page is blank.',
  )
})
test('omits absent fields, respects corrections and masks new identifiers', () => {
  assert.deepEqual(compose('').report, empties)
  const { report, sources } = compose(
    'I saw an error.',
    { observed: 'Message for tom@example.com' },
    { steps: 'Tap Save', observed: 'Discarded' },
  )
  assert.equal(report.observed, 'Message for [email hidden]')
  assert.equal(sources.steps[0].origin, 'answer')
  assert.equal(sources.observed[0].origin, 'edit')
  assert.doesNotMatch(toMarkdown(report), /Expected|Frequency|tom@|Discarded/)
})
test('identifier masking is idempotent and works before segmentation', () => {
  const raw =
    'I entered [[Ada Jones. 5 Example Street.\nPrivate City]] and pressed Go. The page froze. Contact me at user+tag@example.net.'
  const { report, sources } = compose(raw)
  assert.doesNotMatch(
    JSON.stringify({ report, sources }),
    /Ada|Street|Example|Private City|user\+tag|example.net/,
  )
  const span = sources.observed[0]
  assert.equal(raw.slice(span.start, span.end), 'The page froze.')
  assert.equal(mask(mask(raw)), mask(raw))
  assert.equal(hideSelection('I typed Alex today', 8, 12), 'I typed [private hidden] today')
})
test('masks common identifiers, preserves normal numbers and times', () => {
  for (const str of [
    '202-555-0144',
    '+66 81 555 1234',
    'qa+north@example.com',
    '[[hide me]]',
    '@alex',
    'order #4934',
    '192.0.2.4',
    'https://example.org/download?ref=123',
    'Authorization: Bearer fixture-only',
    'password="fixture word"',
    '4111 1111 1111 1111',
  ]) {
    assert.match(mask(str), /^\[\w+ hidden\]$/, str)
  }
  for (const str of [
    'Safari 18.2',
    'Chrome 134.0.6998.35',
    '10:42 AM',
    '2026-12-27',
    'Android 15',
    'order twice',
  ])
    assert.deepEqual(detect(str), [])
})
test('converts word boxes and reverse drags to bounded image coordinates', () => {
  const line = [
    { text: 'Contact', bbox: { x0: 0, y0: 0, x1: 54, y1: 20 } },
    { text: 'may@example.com', bbox: { x0: 65, y0: 0, x1: 215, y1: 20 } },
  ]
  const [box] = masksForLine(line, 225, 100)
  assert.equal(box.kind, 'email')
  assert.ok(box.x > 54 && box.x < 65 && box.x + box.w >= 215 && box.y === 0)
  assert.deepEqual(makeRect(30, 60, -50, -30, 100, 100), { x: 0, y: 30, w: 30, h: 30, kind: 'manual' })
})
test('HTML and Markdown escape markup and file names use a stable prefix', () => {
  const report = {
    ...empties,
    title: '../<img src=x> [[private]]',
    observed: '<script>fake()</script> a@example.org',
  }
  const html = portableHTML(report, false)
  assert.doesNotMatch(html, /<script>|<img|example.org/)
  assert.match(html, /&lt;script&gt;/)
  assert.doesNotMatch(toMarkdown(report), /<script>|example.org/)
  assert.match(stem(report), /^bugbrief-[a-z0-9-]+$/)
})
test('archive contains no raw note, missing fields, or original attachment name', async () => {
  const { report } = compose(samples[0].notes)
  const zip = await archive(report)
  const files = unzipSync(new Uint8Array(await zip.arrayBuffer()))
  assert.deepEqual(Object.keys(files).sort(), ['report.html', 'report.md'])
  for (const bytes of Object.values(files))
    assert.doesNotMatch(strFromU8(bytes), /maya|example.com|inbox.png|Frequency|Hey!/)
})
test('device prefixes, disabled controls, context changes and duplicate items', () => {
  const r = compose('On Safari I added an item and clicked Save but the page froze.').report
  assert.equal(r.environment, 'Safari')
  assert.equal(r.steps, 'Add an item.\nClick Save.')
  assert.equal(r.observed, 'The page froze.')
  assert.equal(
    compose('The checkout button is disabled.').report.observed,
    'The checkout button is disabled.',
  )
  assert.equal(compose('When I click Save, nothing happens.').report.steps, 'Click Save.')
  const copies = compose('I hit Save twice, and it created two copies of my note.').report
  assert.equal(copies.observed, 'It created two copies of my note.')
})
test('saved brief matching is scoped to local reviewed reports', () => {
  const report = compose(samples[0].notes).report
  const saved = [{ id: 'prior', report }]
  assert.equal(similar(report, saved).id, 'prior')
  assert.equal(similar(compose(samples[1].notes).report, saved), undefined)
})
