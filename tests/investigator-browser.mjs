import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'
import { makeServer } from '../server/app.mjs'
import { connector } from '../server/box.mjs'
import { browser } from './helpers.mjs'
import examples from './feedback.json' with { type: 'json' }
import rules from '../guides/bugbrief.json' with { type: 'json' }

const servers = []
async function serve(app) {
  servers.push(app)
  app.listen(0, '127.0.0.1')
  await once(app, 'listening')
  return 'http://127.0.0.1:' + app.address().port
}
const b = await browser()
try {
  const root = await serve(makeServer())
  const p = await b.newPage({ viewport: { width: 1440, height: 972 }, reducedMotion: 'reduce' })
  const errors = [],
    sent = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    if (r.method() === 'POST') sent.push([new URL(r.url()).pathname, r.postDataJSON()])
  })
  p.setDefaultTimeout(6000)
  const btn = (name, scope = p) => scope.getByRole('button', { name, exact: typeof name === 'string' })
  const click = (name, scope = p) => btn(name, scope).click()
  const modal = p.getByRole('dialog')
  const capture = async (name) => {
    const [stream] = await Promise.all([p.waitForEvent('download'), click(name, modal)])
    return readFile(await stream.path())
  }
  await p.goto(root, { waitUntil: 'networkidle' })
  const data = await p.locator('.thumb img').getAttribute('src')
  const field = p.getByLabel('Raw notes')
  for (const row of examples) {
    await field.fill(row.raw)
    const expected =
      row.check === 'known'
        ? rules.casebook.checks.one.question
        : row.series === 'Notification about a payment'
          ? 'Were other push notifications arriving on this device?'
          : rules.guides.find((g) => g.topic === row.topic).question
    await p.locator('.follow').getByText(expected, { exact: true }).waitFor()
  }
  console.log(
    'PASS  All ' +
      examples.length +
      ' original synthetic notes prompted the expected follow-up in Chrome',
  )
  await p.reload({ waitUntil: 'networkidle' })
  const checkZip = async (heading, action, cited = false) => {
    assert.equal(await p.locator('.report-title').innerText(), heading)
    await click('Review & export')
    await modal.getByLabel(/I checked/).check()
    const files = unzipSync(await capture('Download ZIP'))
    assert.ok(files['evidence.png'])
    for (const key of ['report.md', 'report.html']) {
      const body = strFromU8(files[key])
      assert.ok(body.includes(heading))
      assert.match(body, action)
      assert.match(body, /Payment status is unverified/)
      assert.doesNotMatch(body, /maya|@example|BB-122/i)
      if (cited) assert.match(body, /BB-108, BB-115/)
      else assert.doesNotMatch(body, /BB-\d+/)
    }
  }
  await click('One order')
  await click('Same number')
  await click('Only once')
  await click(/View evidence/)
  assert.equal(await modal.locator('.case-row.aside').count(), 1)
  await modal.locator('.cite-choice input').check()
  await click('Back to report')
  await checkZip('Two receipts for the same order', /notifications team/, true)
  await click('Save brief')
  await modal.getByLabel(/I checked/).check()
  await click('Save brief', modal)
  await p.getByText('Saved in this browser', { exact: true }).waitFor()
  await click(/View evidence/)
  await click('Two orders', modal)
  await click('Both match')
  await checkZip('Two matching orders reported', /checkout team/)
  await click(/View evidence/)
  await click('Not checked', modal)
  await click('Can’t check')
  await checkZip('Two receipts, order count unknown', /Leave the order count open/)
  console.log(
    'PASS  Three distinct ZIP exports, opt-in citations and automatic removal after a changed answer',
  )
  await click(/Saved briefs/)
  await click('Manage history')
  const share = btn('Download for Box', modal)
  assert.ok(await share.isDisabled())
  await modal.locator('.history-choices input').check()
  assert.ok(await share.isDisabled())
  await modal.locator('.cite-choice input').check()
  const raw = (await capture('Download for Box')).toString('utf8')
  assert.doesNotMatch(raw, /maya|@|BB-108|tote|safari|inbox\.png|iPhone/i)
  const publication = JSON.parse(raw)
  assert.equal(publication.casebook.kind, 'reviewed')
  assert.equal(publication.casebook.records.length, 1)
  assert.deepEqual(publication.casebook.records[0].signs.sort(), [
    'mobile',
    'one',
    'payOnce',
    'receipts',
    'same',
  ])
  await click('Use selected cases')
  await p.reload({ waitUntil: 'networkidle' })
  await p
    .locator('.case-strip')
    .getByText(/1 similar case · Personal history/)
    .waitFor()
  console.log(
    'PASS  One explicitly approved case survived a reload and its Box file contained only approved codes, default rules and a new identifier',
  )
  await click('New brief')
  await p
    .locator('input[type=file]')
    .setInputFiles({
      name: 'inbox.png',
      mimeType: 'image/png',
      buffer: Buffer.from(data.split(',')[1], 'base64'),
    })
  await btn('Use this text').waitFor({ timeout: 30000 })
  assert.match(await p.locator('.follow').innerText(), /Two receipt messages appear/)
  assert.equal(await p.locator('.report-title').count(), 0)
  await click('Use this text')
  await btn('One order').waitFor()
  assert.equal(await p.locator('.report-title').innerText(), 'Two receipt messages appear in the inbox')
  console.log('PASS  Local OCR proposes the two-message observation and waits for confirmation')
  publication.casebook.checks.one = {
    check: 'timing',
    question: 'Did both messages arrive at the same time?',
  }
  const config = { mode: 'public', file: '123456' }
  const reads = []
  const integration = connector(
    config,
    async () => 'http://sprite.internal/v1/gateway/box/fixture',
    async (url, options) => {
      reads.push([url, options.method || 'GET'])
      return Response.json(publication)
    },
  )
  const served = await serve(makeServer(config, integration))
  await p.goto(served, { waitUntil: 'networkidle' })
  await p
    .locator('.case-strip')
    .getByText(/1 similar case · Box/)
    .waitFor()
  await click('One order')
  await btn('Different times').waitFor()
  assert.match(await p.locator('.follow').innerText(), /Did both messages arrive/)
  await click('Different times')
  await click('Only once')
  await click(/View evidence/)
  await modal.getByText(/The messages arrived at different times/).waitFor()
  await modal.getByText(/request to resend/).waitFor()
  await modal.getByText(/Box · reviewed cases · v2/).waitFor()
  assert.deepEqual(reads, [
    ['http://sprite.internal/v1/gateway/box/fixture/2.0/files/123456/content', 'GET'],
  ])
  assert.ok(sent.length >= 2)
  for (const [url, packet] of sent) {
    assert.equal(url, '/api/plan')
    assert.deepEqual(Object.keys(packet).sort(), ['known', 'topic'])
    assert.ok(Number.isInteger(packet.known))
    assert.ok(['general', ...rules.guides.map((g) => g.topic)].includes(packet.topic))
  }
  assert.deepEqual(errors, [])
  console.log(
    'PASS  Simulated Box readback changed the question and answers without a rebuild. Only topic and flags went to the planner.',
  )
} finally {
  await b.close()
  for (const server of servers) {
    server.closeAllConnections()
    server.close()
  }
}
