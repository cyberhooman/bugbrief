import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { bundled, parsePublication } from './agent.mjs'

const run = promisify(execFile)
const number = /^[1-9]\d{0,24}$/
const uniqueId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
export function gatewayFrom(discovery) {
  if (discovery?.match !== 'connected') throw new Error('Box is not connected to this Sprite')
  const url = new URL(discovery.connector?.gateway_base_url)
  if (
    url.origin !== 'http://sprite.internal' ||
    !url.pathname.startsWith('/v1/gateway/') ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error('Expected a Sprites 2 connector URL')
  return url.href.replace(/\/+$/, '')
}
export async function discover() {
  const { stdout } = await run('sprite-env', ['connectors', 'find', 'box'], {
    timeout: 4500,
    maxBuffer: 512 * 1024,
  })
  return gatewayFrom(JSON.parse(stdout))
}
export async function readPublication(base, id, send = fetch) {
  if (!number.test(id)) throw new Error('Invalid Box guide ID')
  const options = { redirect: 'manual', signal: AbortSignal.timeout(5500) }
  let response = await send(base + '/2.0/files/' + id + '/content', options)
  for (let i = 0; i < 3 && [301, 302, 303, 307, 308].includes(response.status); i++) {
    const target = new URL(response.headers.get('location'))
    if (
      target.protocol !== 'https:' ||
      target.username ||
      target.password ||
      target.port ||
      !/\.(?:boxcloud\.com|box\.com)$/.test(target.hostname)
    )
      throw new Error('Unexpected Box download host')
    response = await send(target.href, options)
  }
  if (!response.ok || !response.body) throw new Error('Could not read published guides')
  const chunks = []
  let count = 0
  for await (const chunk of response.body) {
    count += chunk.length
    if (count > 65536) throw new Error('File exceeds guide limit')
    chunks.push(chunk)
  }
  return parsePublication(JSON.parse(Buffer.concat(chunks).toString('utf8')))
}
export async function readGuide(base, id, send = fetch) {
  return (await readPublication(base, id, send)).guides
}
export async function postFile(base, folder, name, blob, send = fetch) {
  if (!number.test(folder)) throw new Error('Set a dedicated Box folder ID')
  const form = new FormData()
  form.set('attributes', JSON.stringify({ name, parent: { id: folder } }))
  form.set('file', blob, name)
  const res = await send(base + '/upload/files/content', {
    method: 'POST',
    body: form,
    redirect: 'error',
    signal: AbortSignal.timeout(35000),
  })
  if (res.status === 409) return { status: 409 }
  if (!res.ok) throw new Error('Upload not confirmed')
  const id = (await res.json())?.entries?.[0]?.id
  if (!number.test(id)) throw new Error('No file ID returned')
  return { status: 201, id }
}
export function validID(id) {
  return typeof id === 'string' && uniqueId.test(id)
}
export function connector(config, resolve = discover, send = fetch) {
  const { mode = 'local', file, folder } = config
  if (!['local', 'public', 'private'].includes(mode)) throw new Error('Unknown workspace mode')
  if (
    (mode !== 'private' && folder) ||
    (mode === 'local' && file) ||
    (folder && !number.test(folder)) ||
    (file && !number.test(file))
  )
    throw new Error('Check workspace mode and numeric Box IDs')
  let cached,
    expiry = 0,
    loading
  async function refresh() {
    const fallback = { ...bundled, archive: false, library: 'built-in', mode }
    if (!file && !folder) return fallback
    try {
      const base = await resolve()
      const published = file ? await readPublication(base, file, send) : bundled
      return {
        ...published,
        mode,
        archive: mode === 'private' && !!folder,
        library: file ? 'box' : 'built-in',
      }
    } catch {
      return { ...fallback, library: 'unavailable' }
    }
  }
  return {
    async knowledge() {
      if (cached && Date.now() < expiry) return cached
      loading ??= refresh()
        .then((result) => {
          cached = result
          expiry = Date.now() + (result.library === 'unavailable' ? 10000 : 30000)
          return result
        })
        .finally(() => {
          loading = undefined
        })
      return loading
    },
    async archive(bytes, id) {
      if (mode !== 'private' || !folder || !validID(id)) return { status: 403 }
      const base = await resolve()
      return postFile(
        base,
        folder,
        'BugBrief-' + id + '.zip',
        new Blob([bytes], { type: 'application/zip' }),
        send,
      )
    },
  }
}
