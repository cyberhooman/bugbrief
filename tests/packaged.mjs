import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, mkdir, unlink, rmdir } from 'node:fs/promises'
import { join, resolve, dirname, sep } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { once } from 'node:events'
import { unzipSync } from 'fflate'
import { browser, screenshotFixture } from './helpers.mjs'
const files = unzipSync(await readFile('release/BugBrief-app.zip'))
const temp = await mkdtemp(join(tmpdir(), 'BugBrief-runtime-'))
const extracted = [],
  dirs = new Set()
let instance, b
try {
  for (const [filename, bytes] of Object.entries(files)) {
    const dest = resolve(temp, filename)
    assert(dest.startsWith(temp + sep))
    await mkdir(dirname(dest), { recursive: true })
    for (let dir = dirname(dest); dir !== temp; dir = dirname(dir)) {
      assert(dir.startsWith(temp + sep))
      dirs.add(dir)
    }
    dirs.add(temp)
    await writeFile(dest, bytes, { flag: 'wx' })
    extracted.push(dest)
  }
  const { makeServer } = await import(pathToFileURL(join(temp, 'server/app.mjs')).href)
  instance = makeServer()
  instance.listen(0, '127.0.0.1')
  await once(instance, 'listening')
  const origin = 'http://127.0.0.1:' + instance.address().port
  b = await browser()
  const p = await b.newPage({ viewport: { width: 1366, height: 768 } })
  const outbound = []
  await p.route('**/*', (r) => {
    const url = r.request().url()
    if (url.startsWith(origin + '/')) return r.continue()
    outbound.push(url)
    return r.abort()
  })
  await p.goto(origin, { waitUntil: 'networkidle' })
  await p.getByText('Two receipts for the same order', { exact: true }).waitFor()
  await p.locator('input[type=file]').setInputFiles(await screenshotFixture(p))
  await p.getByRole('button', { name: 'Use this text' }).waitFor({ timeout: 25000 })
  assert.match(await p.locator('.filename').innerText(), /1 mask/)
  assert.deepEqual(outbound, [])
  console.log('PASS  Isolated runtime, bundled OCR, local planner, no outside requests')
} finally {
  await b?.close()
  instance?.closeAllConnections()
  instance?.close()
  for (const path of extracted) await unlink(path)
  for (const path of [...dirs].sort((a, b) => b.length - a.length)) {
    assert(path === temp || path.startsWith(temp + sep))
    await rmdir(path)
  }
}
