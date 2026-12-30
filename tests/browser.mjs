import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile, mkdir } from 'node:fs/promises'
import { AxeBuilder } from '@axe-core/playwright'
import { unzipSync, strFromU8 } from 'fflate'
import { makeServer } from '../server/app.mjs'
import { browser, screenshotFixture } from './helpers.mjs'

const server = makeServer()
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = 'http://127.0.0.1:' + server.address().port
const b = await browser()
const context = await b.newContext({
  viewport: { width: 1440, height: 900 },
  permissions: ['clipboard-read', 'clipboard-write'],
  reducedMotion: 'reduce',
})
const p = await context.newPage()
const errors = [],
  requests = [],
  issues = []
p.on('pageerror', (err) => errors.push(err.message))
p.on('console', (msg) => {
  if (msg.type() === 'error' && !/^Estimating resolution/.test(msg.text()))
    errors.push(msg.text().slice(0, 200))
})
p.on('request', (r) => requests.push({ url: r.url(), body: r.postData() }))
p.setDefaultTimeout(5500)
const btn = (name, group = p) => group.getByRole('button', { name, exact: typeof name === 'string' })
const txt = (text) => p.getByText(text, { exact: true }).first().waitFor()
const modal = p.getByRole('dialog')
const shot = async (name) => p.screenshot({ path: 'test-results/' + name + '.png', fullPage: true })
const click = async (name) => btn(name).click()
const dismiss = () => p.keyboard.press('Escape')
async function audit(stage) {
  const res = await new AxeBuilder({ page: p })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  for (const v of res.violations)
    issues.push({
      stage,
      id: v.id,
      nodes: v.nodes.slice(0, 4).map((n) => n.target + ' ' + n.failureSummary),
    })
}
async function dimensions(set) {
  for (const [width, height] of set) {
    await p.setViewportSize({ width, height })
    const [docWidth, overflow] = await p.evaluate(() => [
      document.documentElement.scrollWidth,
      [
        ...document.querySelectorAll(
          'button,.card,.modal,.section-text,.step,.follow,.source-foot,.paper-head',
        ),
      ]
        .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 2)
        .map((el) => [el.className, el.clientWidth, el.scrollWidth]),
    ])
    assert.ok(docWidth <= width, 'Page overflow at ' + width)
    assert.deepEqual(overflow, [], 'Element overflow at ' + width + ': ' + JSON.stringify(overflow))
  }
}
async function pixel(png, x, y) {
  return p.evaluate(
    async ({ png, x, y }) => {
      const img = new Image()
      img.src = 'data:image/png;base64,' + png
      await img.decode()
      const c = document.createElement('canvas')
      c.width = img.width
      c.height = img.height
      const ctx = c.getContext('2d')
      ctx.drawImage(img, 0, 0)
      return Array.from(ctx.getImageData(x, y, 1, 1).data)
    },
    { png: Buffer.from(png).toString('base64'), x, y },
  )
}
const screens = [
  [320, 650],
  [360, 760],
  [390, 844],
  [430, 932],
  [568, 740],
  [720, 930],
  [768, 1024],
  [960, 850],
  [1024, 768],
  [1180, 850],
  [1280, 720],
  [1366, 768],
  [1440, 900],
]
try {
  await mkdir('test-results', { recursive: true })
  await p.goto(origin, { waitUntil: 'networkidle' })
  await p.evaluate(() => document.fonts.ready)
  await txt('Two receipts')
  await txt('Order count unverified')
  await txt('How many orders appear in order history?')
  await shot('desktop')
  await audit('desk')
  await dimensions(screens)
  console.log('PASS  Desktop, tablet and mobile widths')
  await click('1 email masked in draft')
  assert.doesNotMatch(await p.getByLabel('Raw notes').inputValue(), /@/)
  assert.equal(await p.getByLabel('Raw notes').isEditable(), false)
  await click('Show original')
  await click(/View evidence/)
  await audit('comparison')
  await txt('3 similar cases')
  await click('Back to report')
  await click('One order')
  await txt('Do both receipts show the same order number?')
  await click('Same number')
  await click('Only once')
  await txt('Evidence reviewed')
  await txt('Two receipts for the same order')
  await click(/Actual result/)
  await txt('From the notes')
  await audit('source')
  await modal.getByRole('textbox').fill('Two receipts arrived at 10:42 AM for maya@example.org.')
  await click('Apply changes')
  await txt('Two receipts arrived at 10:42 AM for [email hidden].')
  await click('Copy Markdown')
  const copied = await p.evaluate(() => navigator.clipboard.readText())
  assert.match(copied, /10:42 AM/)
  assert.doesNotMatch(copied, /example.org|maya|Hey!/)
  await click('Review masks')
  await audit('mask')
  await click('Show original')
  assert.equal(await modal.locator('.shot>span').count(), 0)
  await click('Show masks')
  const pos = await modal.locator('.mask-canvas').boundingBox()
  assert(pos)
  await p.mouse.move(pos.x + pos.width * 0.37, pos.y + pos.height * 0.83)
  await p.mouse.down()
  await p.mouse.move(pos.x + pos.width * 0.12, pos.y + pos.height * 0.67, { steps: 8 })
  await p.mouse.up()
  await click('Apply 2 masks')
  await click('Review & export')
  assert.equal(await btn('Download ZIP').isEnabled(), false)
  await audit('review')
  await modal.getByLabel(/I checked/).check()
  const [zip] = await Promise.all([p.waitForEvent('download'), click('Download ZIP')])
  const files = unzipSync(new Uint8Array(await readFile(await zip.path())))
  assert.deepEqual(Object.keys(files).sort(), ['evidence.png', 'report.html', 'report.md'])
  const html = strFromU8(files['report.html']),
    md = strFromU8(files['report.md'])
  assert.doesNotMatch(html + md, /maya|example.org|Hey!|inbox\.png/)
  assert.match(md, /Only once/)
  assert.match(md, /One order appears in order history\./)
  assert.match(md, /The receipt references match\./)
  assert.match(md, /Payment status is unverified/)
  assert.doesNotMatch(md, /BB-\d+/)
  assert.deepEqual(await pixel(files['evidence.png'], 960, 95), [23, 44, 41, 255])
  assert.deepEqual(await pixel(files['evidence.png'], 352, 315), [23, 44, 41, 255])
  assert.notDeepEqual(await pixel(files['evidence.png'], 800, 80), [23, 44, 41, 255])
  console.log('PASS  Review, edit, mask, clipboard and ZIP pixel checks')
  await click(/Actual result/)
  await modal.getByText('I got two receipts.', { exact: true }).waitFor()
  await btn('Environment', modal).click()
  await modal.getByRole('textbox').fill('Test phone')
  await btn('Actual result', modal).click()
  await click('Use draft version')
  assert.equal(await modal.getByRole('textbox').inputValue(), 'I got two receipts.')
  await click('Apply changes')
  await txt('Test phone')
  await txt('Two receipts for the same order')
  await txt('Likely repeat email')
  console.log('PASS  Revert one field, keep edits to another, preserve quote and regenerate title')
  await click('Save brief')
  await modal.getByLabel(/I checked/).check()
  await btn('Save brief', modal).click()
  await txt('Saved in this browser')
  await click(/Saved briefs/)
  await p.locator('.saved').waitFor()
  await audit('library')
  await click('Manage history')
  await audit('casebook')
  await dismiss()
  await p.locator('.saved').click()
  assert.doesNotMatch(await modal.innerText(), /@example/)
  assert.equal(await modal.locator('img').count(), 1)
  await dismiss()
  await p.reload({ waitUntil: 'networkidle' })
  await btn(/Similar saved brief/).waitFor()
  await click(/Similar saved brief/)
  await click('Delete brief')
  await click('Delete')
  await txt('Brief deleted')
  console.log('PASS  IndexedDB, reload, similarity and removal')
  await click('New brief')
  const field = p.getByLabel('Raw notes')
  await field.fill(
    'I opened my reports and clicked Export. The file is blank. I expected charts. Chrome 132 on Windows 11. Contact me at morgan@example.com.',
  )
  await p.locator('input[type=file]').setInputFiles(await screenshotFixture(p))
  await p.waitForFunction(
    () =>
      document.querySelector('.filename')?.textContent.includes('screenshot.png') &&
      !document.querySelector('.scan-bar'),
    null,
    { timeout: 25000 },
  )
  assert.match(await p.locator('.filename').innerText(), /1 mask/)
  await click('Review & export')
  await modal.getByLabel(/I checked/).check()
  const [ocr] = await Promise.all([p.waitForEvent('download'), click('Download ZIP')])
  const check = unzipSync(new Uint8Array(await readFile(await ocr.path())))
  assert.deepEqual(await pixel(check['evidence.png'], 160, 145), [23, 44, 41, 255])
  assert.doesNotMatch(strFromU8(check['report.md']), /morgan/)
  await click('Review & export')
  await modal.getByLabel('Include screenshot').uncheck()
  await modal.getByLabel(/I checked/).check()
  const [without] = await Promise.all([p.waitForEvent('download'), click('Download ZIP')])
  const excluded = unzipSync(new Uint8Array(await readFile(await without.path())))
  assert.deepEqual(Object.keys(excluded).sort(), ['report.html', 'report.md'])
  console.log('PASS  Real browser OCR, redacted image pixels, opt-out export')
  await click('New brief')
  await click('Replace')
  await p.locator('input[type=file]').setInputFiles(await screenshotFixture(p))
  await btn('Use this text').waitFor({ timeout: 25000 })
  await click('Use this text')
  await txt('Export failed. Try again later.')
  await p.getByLabel('Your answer').fill('Click Export.')
  await click('Use answer')
  assert.match(await p.locator('.step').first().innerText(), /Click Export\./)
  await click('New brief')
  await click('Replace')
  await field.fill('I typed Sydney. The page is empty.')
  await field.press('Control+Home')
  for (let i = 0; i < 8; i++) await field.press('ArrowRight')
  for (let i = 0; i < 6; i++) await field.press('Shift+ArrowRight')
  await p.locator('.manual.selected').waitFor()
  await click('Mask selection')
  assert.equal(await field.inputValue(), 'I typed [private hidden]. The page is empty.')
  await click('Load example')
  await click(/Blank PDF/)
  await click('Replace')
  await txt('Exported PDF is blank')
  await p.setViewportSize({ width: 390, height: 844 })
  await shot('mobile')
  await audit('mobile')
  await click('Review & export')
  await dimensions([
    [320, 660],
    [390, 844],
    [728, 860],
    [800, 900],
    [1024, 768],
  ])
  await btn('Markdown', modal).click()
  await modal.getByLabel(/I checked/).check()
  const [markdown] = await Promise.all([p.waitForEvent('download'), click('Download Markdown')])
  assert.doesNotMatch(await readFile(await markdown.path(), 'utf8'), /riley|202-555|evidence.png/)
  assert.ok(
    requests.every(
      (r) => r.url.startsWith(origin + '/') || r.url.startsWith('data:') || r.url.startsWith('blob:'),
    ),
  )
  for (const r of requests.filter((r) => r.body)) {
    assert.equal(r.url, origin + '/api/plan')
    assert.deepEqual(Object.keys(JSON.parse(r.body)).sort(), ['known', 'topic'])
    assert.doesNotMatch(r.body, /sydney|maya|morgan|riley|@/i)
  }
  assert.ok(requests.some((r) => r.url === origin + '/api/plan'))
  console.log('PASS  OCR suggestion, manual selection, examples, phone export, request privacy')
  if (errors.length) console.error(errors)
  if (issues.length) console.error(JSON.stringify(issues, null, 2))
  assert.deepEqual(errors, [])
  assert.equal(issues.length, 0, 'Accessibility checks require attention')
  console.log('PASS  WCAG A/AA automated checks on 8 app screens')
} catch (err) {
  await shot('failure')
  console.error('Current screen:', (await p.locator('body').innerText()).slice(-1250))
  if (errors.length) console.error(errors)
  if (issues.length) console.error(JSON.stringify(issues, null, 2).slice(0, 3000))
  throw err
} finally {
  await b.close()
  server.closeAllConnections()
  server.close()
}
