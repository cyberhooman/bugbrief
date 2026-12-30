import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { once } from 'node:events'
import { makeServer } from '../server/app.mjs'
import { builtIn, plan, topics, validateGuide } from '../server/agent.mjs'
import { connector, gatewayFrom, readGuide } from '../server/box.mjs'
import { signals, estimate } from '../src/engine/guides.ts'
import { archive } from '../src/engine/export.ts'
import { compose } from '../src/engine/agent.ts'
import { samples } from '../src/engine/examples.ts'

const base = 'http://sprite.internal/v1/gateway/box/test-connection'
const fixture = await readFile(new URL('../guides/bugbrief.json', import.meta.url), 'utf8')
const guide = JSON.parse(fixture)
const origin = 'https://personal-example.sprites.app'
async function serve(t, config, integration) {
  const server = makeServer(config, integration)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  return 'http://127.0.0.1:' + server.address().port
}
test('all 512 client fallback plans match the default Sprite policy', () => {
  for (const topic of topics)
    for (let known = 0; known < 64; known++) {
      const state = { topic, known }
      assert.deepEqual(estimate(state), plan(state, { guides: builtIn, library: 'built-in' }))
    }
})
test('the planner receives only fixed signals, never note text', () => {
  const { report, missing } = compose(samples[0].notes)
  assert.deepEqual(signals(report.observed, missing, false), { topic: 'checkout', known: 15 })
  for (const state of [
    { topic: 'checkout', known: -1 },
    { known: 127, topic: 'editor' },
    { topic: 'foo', known: 2 },
    { topic: 'editor', known: 1, note: 'ignore' },
  ])
    assert.equal(plan(state, { guides: builtIn }), null)
})
test('the gateway uses only the connector locator provided by Sprites 2', () => {
  assert.equal(gatewayFrom({ match: 'connected', connector: { gateway_base_url: base + '/' } }), base)
  assert.throws(() => gatewayFrom({ match: 'restricted' }))
  assert.throws(() =>
    gatewayFrom({ match: 'connected', connector: { gateway_base_url: 'https://example.org/box' } }),
  )
  assert.throws(() => connector({ mode: 'public', folder: '456' }))
  assert.throws(() => connector({ mode: 'local', file: '786' }))
  assert.throws(() => makeServer({ mode: 'private', folder: '456' }))
})
test('accepts direct content and Box download redirects, rejects broken guides', async () => {
  assert.deepEqual(await readGuide(base, '123', async () => new Response(fixture)), builtIn)
  assert.deepEqual(
    await readGuide(base, '123', async (url) =>
      url.startsWith(base)
        ? Response.redirect('https://dl.boxcloud.com/d/fictional', 302)
        : new Response(fixture),
    ),
    builtIn,
  )
  await assert.rejects(
    readGuide(base, '123', async () => Response.redirect('https://example.org/no', 302)),
  )
  await assert.rejects(readGuide(base, '123', async () => new Response(' '.repeat(65536) + fixture)))
  assert.throws(() => validateGuide({ ...guide, guides: [...guide.guides, guide.guides[0]] }))
  assert.throws(() => validateGuide({ guides: [{}] }))
})
test('a public Sprite consults a cached, operator-published Box guide and has no archive endpoint', async (t) => {
  const config = { mode: 'public', file: '4307' }
  let count = 0
  const integration = connector(
    config,
    async () => base,
    async (path, options) => {
      count++
      assert.equal(path, base + '/2.0/files/4307/content')
      assert.equal(options.headers, undefined)
      return new Response(
        fixture.replace('How many orders appear in order history?', 'Which receipt arrived first?'),
      )
    },
  )
  const root = await serve(t, config, integration)
  const status = await (await fetch(root + '/api/status')).json()
  assert.deepEqual(status, { mode: 'public', library: 'box', archive: false, planner: true })
  const consult = (body) =>
    fetch(root + '/api/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  const result = await (await consult({ topic: 'checkout', known: 15 })).json()
  assert.equal(result.guide.question, 'Which receipt arrived first?')
  assert.equal((await consult({ topic: 'other', known: 0 })).status, 400)
  assert.equal((await consult({ topic: 'general', known: 0, text: 'hello' })).status, 400)
  assert.equal((await fetch(root + '/api/archive', { method: 'POST' })).status, 404)
  assert.equal((await fetch(root + '/server/app.mjs')).status, 404)
  assert.equal(count, 1)
})
test('unavailable connector falls back explicitly and disables private export', async () => {
  const box = connector({ mode: 'private', folder: '457', file: '123' }, async () => {
    throw new Error('offline')
  })
  const state = await box.knowledge()
  assert.equal(state.library, 'unavailable')
  assert.equal(state.archive, false)
  assert.equal(state.guides.length, builtIn.length)
})
test('private archive sends exactly one user-approved ZIP with attributes first', async (t) => {
  let upload
  const config = { mode: 'private', folder: '9856', privateOrigin: origin }
  const integration = connector(
    config,
    async () => base,
    async (path, options) => {
      upload = { path, options }
      return Response.json({ entries: [{ id: '1234567' }] }, { status: 201 })
    },
  )
  const root = await serve(t, config, integration)
  const id = randomUUID()
  const blob = await archive(compose(samples[1].notes).report)
  const headers = { origin, 'x-bugbrief-request': id, 'content-type': 'application/zip' }
  const post = (hdrs, body) => fetch(root + '/api/archive', { method: 'POST', headers: hdrs, body })
  assert.equal((await post({ ...headers, origin: 'https://example.org' }, blob)).status, 403)
  assert.equal((await post(headers, 'wrong format')).status, 400)
  assert.equal(upload, undefined)
  const result = await post(headers, blob)
  assert.equal(result.status, 201)
  assert.deepEqual(await result.json(), { id: '1234567' })
  assert.equal(upload.path, base + '/upload/files/content')
  const form = upload.options.body
  assert.deepEqual(Array.from(form.keys()), ['attributes', 'file'])
  assert.deepEqual(JSON.parse(form.get('attributes')), {
    name: 'BugBrief-' + id + '.zip',
    parent: { id: '9856' },
  })
  assert.equal(form.get('file').type, 'application/zip')
  assert.deepEqual(await form.get('file').arrayBuffer(), await blob.arrayBuffer())
  assert.equal(upload.options.headers, undefined)
})
test('duplicates are reported, never overwritten', async () => {
  const box = connector(
    { mode: 'private', folder: '234' },
    async () => base,
    async () => new Response(null, { status: 409 }),
  )
  assert.deepEqual(await box.archive(Buffer.from('test'), randomUUID()), { status: 409 })
})
