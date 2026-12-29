import assert from 'node:assert/strict'
import test from 'node:test'
import { compose } from '../src/engine/agent.ts'

test('inline headings preserve the right section and the exact original source offsets', () => {
  const raw =
    'Contact me at riley@example.org. Expected result: It saves. Actual result: It freezes. Steps to reproduce: 1. Open Settings 2. Click Save.'
  const { report, sources } = compose(raw)
  assert.equal(report.expected, 'It saves.')
  assert.equal(report.observed, 'It freezes.')
  assert.equal(report.steps, 'Open Settings.\nClick Save.')
  for (const key of ['observed', 'expected', 'steps']) {
    for (const s of sources[key]) assert.equal(raw.slice(s.start, s.end), s.text)
  }
  const labels = compose(
    'Actual result: A white screen.\r\nExpected result: The list.\r\nSteps: Open menu → Tap Recent → Scroll down',
  )
  assert.equal(labels.report.observed, 'A white screen.')
  assert.equal(labels.report.expected, 'The list.')
  assert.equal(labels.report.steps, 'Open menu.\nTap Recent.\nScroll down.')
})
test('questions about payment are kept separate from the observed result', () => {
  for (const question of [
    'Was I charged twice?',
    'Not sure if I was charged twice.',
    'I can’t tell if I paid twice.',
    'Maybe I paid twice?',
  ]) {
    const { report } = compose('I clicked Pay once, then got two emails. ' + question)
    assert.equal(report.steps, 'Click Pay once.')
    assert.equal(report.observed, 'Got two emails.')
    assert.equal(report.context, question)
    assert.equal(report.title, 'Two emails')
  }
  assert.ok(compose('Was I charged twice?').missing.includes('observed'))
})
test('frequency, platform names, and actions are distinct', () => {
  const sample = compose(
    'On iPhone 14, I opened Settings and tapped Save. Nothing happened. I expected it to update my profile. It happened twice.',
  )
  assert.equal(sample.report.frequency, 'It happened twice')
  assert.equal(sample.report.environment, 'iPhone 14')
  assert.equal(sample.report.steps, 'Open Settings.\nTap Save.')
  assert.deepEqual(sample.missing, [])
  const { report } = compose('The order failed on iOS 16.1 after I clicked Pay. I tried 3 times.')
  assert.equal(report.steps, 'Click Pay.')
  assert.equal(report.frequency, 'I tried 3 times')
  assert.equal(report.environment, 'iOS 16.1')
  assert.equal(compose('It failed 3 times.').report.frequency, '3 times')
  assert.equal(compose('I tapped Pay twice.').report.frequency, '')
  assert.equal(compose('The app crashes every time on macOS 15.').report.environment, 'macOS 15')
})
test('search actions and follow-up clauses do not leak into the observation', () => {
  const { report } = compose(
    'When I search for shoes, the page goes blank on Safari. It should show results.',
  )
  assert.equal(report.steps, 'Search for shoes.')
  assert.equal(report.observed, 'The page goes blank.')
  assert.equal(report.expected, 'It should show results.')
  assert.equal(report.environment, 'Safari')
  const delayed = compose('The search button is disabled even after I entered a search term.')
  assert.equal(delayed.report.observed, 'The search button is disabled.')
  assert.equal(delayed.report.steps, 'Enter a search term.')
})
test('a generated title follows corrections and a supplied title stays put', () => {
  const note = 'The chart is blank.'
  const cleared = compose(note, { observed: '' })
  assert.equal(cleared.report.title, '')
  assert.deepEqual(cleared.sources.title, [])
  const corrected = compose(note, { observed: 'The chart is blurry.' })
  assert.equal(corrected.report.title, 'Chart is blurry')
  assert.equal(corrected.sources.title[0].origin, 'edit')
  assert.equal(
    compose('Title: Display problem\n' + note, { observed: 'The chart is blurry.' }).report.title,
    'Display problem',
  )
})
