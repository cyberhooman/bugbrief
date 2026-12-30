import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { once } from 'node:events'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { unzipSync } from 'fflate'
import { makeServer } from '../server/app.mjs'
import { browser } from '../tests/helpers.mjs'

export const studio = '.scratch/studio'
export const release = 'showcase'
export const W = 1440,
  H = 988
// Chrome can momentarily lose its capture surface when a native dialog closes.
async function takeSnapshot(page, path, options = {}) {
  await page.evaluate(() => document.fonts.ready)
  for (let pass = 0; ; pass++) {
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))),
    )
    try {
      await page.screenshot({ path, animations: 'disabled', ...options })
      return
    } catch (error) {
      if (pass >= 2 || !String(error).includes('Unable to capture screenshot')) throw error
    }
  }
}
export async function capture() {
  await mkdir(studio, { recursive: true })
  await mkdir(release, { recursive: true })
  const deployed = process.env.BUGBRIEF_DEMO_ORIGIN
  if (deployed && !/^https:\/\/[a-z0-9-]+\.sprites\.app$/.test(deployed))
    throw new Error('Use the public HTTPS Sprite origin without a trailing slash.')
  const service = deployed ? null : makeServer()
  if (service) {
    service.listen(0, '127.0.0.1')
    await once(service, 'listening')
  }
  const b = await browser()
  try {
    const p = await b.newPage({
      viewport: { width: W, height: H },
      deviceScaleFactor: 2,
      reducedMotion: 'reduce',
    })
    const origin = deployed || 'http://127.0.0.1:' + service.address().port
    const replies = []
    if (deployed) {
      const status = await p.request.get(origin + '/api/status').then((r) => r.json())
      if (status.mode !== 'public' || status.library !== 'box' || status.archive)
        throw new Error('Live read-only Box mode is required.')
      p.on('response', async (res) => {
        if (res.url() === origin + '/api/plan') {
          const plan = await res.json().catch(() => null)
          replies.push(
            plan?.library === 'box' && plan.index?.kind === 'example' && plan.index?.revision === 1,
          )
        }
      })
    }
    const button = (name) => p.getByRole('button', { name, exact: typeof name === 'string' })
    const box = async (q) => {
      const r = await (typeof q === 'string' ? p.locator(q) : q).boundingBox()
      if (!r) throw new Error('Element not visible')
      return [r.x, r.y, r.width, r.height].map(Math.round)
    }
    const pos = { live: !!deployed }
    const still = async (name) => {
      if (deployed && ['desk', 'switch', 'branch', 'answered', 'matched', 'both'].includes(name)) {
        await p
          .locator('.case-strip')
          .getByText(/Box sample/)
          .waitFor()
      }
      await p.mouse.move(13, 24)
      await takeSnapshot(p, studio + '/' + name + '.png')
    }
    await p.goto(origin, { waitUntil: 'networkidle' })
    await still('desk')
    pos.inbox = await box('.thumb .shot')
    pos.note = await box('.entry')
    pos.steps = await box('button.section.steps')
    pos.prompt = await box('.follow')
    pos.answer = await box(button('One order'))
    pos.box = await box(button('Box connection'))
    pos.hide = await box('.toggle-mask')
    await p.locator('button.section.steps').click()
    await still('source')
    pos.source = await box('dialog')
    pos.quote = await box('.quote-box')
    await p.keyboard.press('Escape')
    await button('Box connection').click()
    await p.getByText(deployed ? 'Sprite planner request' : 'Local planner request').waitFor()
    if (deployed) await p.getByText('Read-only guides connected').waitFor()
    await still('box')
    pos.connection = await box('dialog')
    pos.packet = await box('.packet')
    await p.keyboard.press('Escape')
    pos.evidence = await box('button.case-strip')
    await button(/View evidence/).click()
    await still('history')
    pos.history = await box('dialog')
    pos.compare = await box('.comparison')
    pos.two = await box(p.getByRole('dialog').getByRole('button', { name: 'Two orders', exact: true }))
    await p.getByRole('dialog').getByRole('button', { name: 'Two orders', exact: true }).click()
    await still('switch')
    pos.match = await box(button('Both match'))
    await button('Both match').click()
    await still('branch')
    pos.second = await box('button.case-strip')
    await button(/View evidence/).click()
    await still('revise')
    pos.first = await box(button('One order'))
    await button('One order').click()
    await still('answered')
    pos.same = await box(button('Same number'))
    await button('Same number').click()
    await still('matched')
    pos.once = await box(button('Only once'))
    await button('Only once').click()
    await still('both')
    pos.delivery = await box('button.case-strip')
    pos.hide = await box('.toggle-mask')
    await p.locator('.toggle-mask').click()
    await still('complete')
    pos.result = await box('button.section.context')
    pos.check = await box(button('Review masks'))
    pos.export = await box(button('Review & export'))
    await button('Review masks').click()
    await still('mask')
    pos.viewer = await box('dialog')
    const [x, y, w, h] = (pos.canvas = await box('.mask-canvas'))
    for (const i of [0, 1]) {
      const x1 = x + (w * 174) / 1280,
        y1 = y + (h * (165 + i * 126)) / 426,
        x2 = x + (w * 406) / 1280,
        y2 = y + (h * (207 + i * 126)) / 426
      pos['rect' + i] = [x1, y1, x2 - x1, y2 - y1]
      await p.mouse.move(x1, y1)
      await p.mouse.down()
      await p.mouse.move(x2, y2, { steps: 8 })
      await p.mouse.up()
      await still('mask' + (i + 1))
    }
    pos.apply = await box(button('Apply 3 masks'))
    await button('Apply 3 masks').click()
    await still('applied')
    await button('Review & export').click()
    await p.getByLabel(/I checked/).evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await still('review')
    pos.review = await box('dialog')
    pos.agree = await box(p.getByLabel(/I checked/))
    await p.getByLabel(/I checked/).check()
    pos.download = await box(button('Download ZIP'))
    await still('verified')
    const [download] = await Promise.all([p.waitForEvent('download'), button('Download ZIP').click()])
    await download.saveAs(release + '/BugBrief-example.zip')
    const files = unzipSync(await readFile(await download.path()))
    for (const name of ['report.md', 'report.html', 'evidence.png'])
      await writeFile(studio + '/' + name, files[name])
    const output = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 })
    await output.goto(pathToFileURL(resolve(studio, 'report.html')).href)
    await output.evaluate(() => document.querySelector('img').decode())
    pos.html = await output.locator('main').boundingBox()
    await takeSnapshot(output, studio + '/report.png', { fullPage: true })
    if (deployed && (replies.length < 3 || !replies.every(Boolean)))
      throw new Error('The capture must use the live Box sample throughout.')
    await writeFile(studio + '/positions.json', JSON.stringify(pos, null, 2))
    await p.reload({ waitUntil: 'networkidle' })
    await takeSnapshot(p, release + '/BugBrief-desktop.png', { scale: 'css', fullPage: true })
    await p.setViewportSize({ width: 390, height: 844 })
    await takeSnapshot(p, release + '/BugBrief-mobile.png', { scale: 'css', fullPage: true })
    return pos
  } finally {
    await b.close()
    service?.closeAllConnections()
    service?.close()
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await capture()
