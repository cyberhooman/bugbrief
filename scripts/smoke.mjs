import { setTimeout as wait } from 'node:timers/promises'
const url = process.argv[2] || 'http://127.0.0.1:8080'
const expect = process.argv[3] || 'public'
if (!['private', 'public', 'local'].includes(expect)) throw new Error('Select local, private or public.')
const root = new URL(url)
if (
  root.origin !== url ||
  !(
    (root.protocol === 'https:' && root.hostname.endsWith('.sprites.app')) ||
    (root.protocol === 'http:' && root.hostname === '127.0.0.1')
  )
)
  throw new Error('Pass a Sprite HTTPS origin or local server, without a trailing slash.')
for (let attempt = 0; attempt < 5; attempt++) {
  try {
    const status = await fetch(root.origin + '/api/status', {
      redirect: 'error',
      signal: AbortSignal.timeout(14500),
    }).then((r) => r.json())
    if (status.mode !== expect || !status.planner) throw new Error('Unexpected server mode')
    if (expect !== 'local' && status.library !== 'box')
      throw new Error('The planner is using built-in guides. Verify connector access and guide format.')
    if (status.archive !== (expect === 'private')) throw new Error('Unexpected archive permissions')
    const output = await fetch(root.origin + '/api/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic: 'checkout', known: 31 }),
      redirect: 'error',
      signal: AbortSignal.timeout(14000),
    }).then((r) => r.json())
    if (output.library !== status.library || output.next !== 'context' || !output.guide?.question)
      throw new Error('Missing checkout guide question')
    if (
      !output.orderCheck ||
      !output.index?.total ||
      !output.index.revision ||
      !output.index.checks?.one ||
      !output.index.checks?.two ||
      !output.index.checks?.unknown
    )
      throw new Error('Missing checkout rules or approved case history')
    console.log(
      'Casebook v' +
        output.index.revision +
        ' · ' +
        output.index.kind +
        ' · ' +
        output.index.total +
        ' approved cases',
    )
    console.log(
      'Verified ' +
        status.mode +
        ' workspace, ' +
        status.library +
        ' guide, checkout follow-up, archive ' +
        (status.archive ? 'enabled' : 'disabled') +
        '.',
    )
    break
  } catch (error) {
    if (attempt === 4) {
      console.error('App verification failed. ' + error.message)
      process.exitCode = 1
      break
    }
    await wait(1100 * (attempt + 1))
  }
}
