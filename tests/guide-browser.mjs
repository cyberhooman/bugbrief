import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { makeServer } from '../server/app.mjs'
import { connector } from '../server/box.mjs'
import { browser } from './helpers.mjs'

const rules = JSON.parse(await readFile(new URL('../guides/bugbrief.json', import.meta.url), 'utf8'))
rules.guides[0].question = 'How many orders are in the mobile app?'
rules.guides[0].choices = ['One entry', 'Two entries']
const config = { mode: 'public', file: '234567' }
const requests = []
const integration = connector(
  config,
  async () => 'http://sprite.internal/v1/gateway/box/fixture',
  async (url, opts) => {
    requests.push({ url, opts })
    return Response.json(rules)
  },
)
const api = makeServer(config, integration)
api.listen(0, '127.0.0.1')
await once(api, 'listening')
const b = await browser()
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } })
  p.setDefaultTimeout(6000)
  const root = 'http://127.0.0.1:' + api.address().port
  await p.goto(root, { waitUntil: 'networkidle' })
  await p.getByText('How many orders are in the mobile app?').waitFor()
  await p.getByText('Box guide · Checkout').waitFor()
  await p.getByRole('button', { name: 'Box connection' }).click()
  await p.getByText('Read-only guides connected').waitFor()
  const request = JSON.parse(await p.locator('.packet code').innerText())
  assert.deepEqual(request, { topic: 'checkout', known: 15 })
  await p.keyboard.press('Escape')
  await p.getByRole('button', { name: 'One entry' }).click()
  await p.getByText('How many orders are in the mobile app? One entry').waitFor()
  await p.getByRole('button', { name: 'Only once' }).click()
  await p.getByRole('button', { name: 'Review & export' }).click()
  assert.equal(await p.locator('.destinations .boxmark').count(), 0)
  assert.equal(requests.length, 1)
  assert.equal(requests[0].url, 'http://sprite.internal/v1/gateway/box/fixture/2.0/files/234567/content')
  console.log(
    'PASS  Browser displayed the edited guide from the simulated Box adapter. No public write option.',
  )
  await p.keyboard.press('Escape')
  await p.route('**/api/plan', (r) => r.abort())
  await p.getByRole('button', { name: 'Reset manual edits' }).click()
  await p.getByRole('button', { name: 'Reset draft' }).click()
  await p.getByText('How many orders appear in order history?').waitFor()
  await p.getByRole('button', { name: 'Box connection' }).click()
  await p.getByText('Box guide unavailable').waitFor()
  await p.getByText('On-device plan').waitFor()
  await p.keyboard.press('Escape')
  await p.unroute('**/api/plan')
  await p.getByRole('button', { name: 'One order', exact: true }).click()
  await p.getByRole('button', { name: 'Box connection' }).click()
  await p.getByText('Read-only guides connected').waitFor()
  await p.getByText('Sprite planner request').waitFor()
  console.log('PASS  Offline fallback labelled accurately and live status restored on the next answer')
} finally {
  await b.close()
  api.closeAllConnections()
  api.close()
}
