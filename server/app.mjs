import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join, extname } from 'node:path'
import { connector, validID } from './box.mjs'
import { plan } from './agent.mjs'

const root = fileURLToPath(new URL('../dist/', import.meta.url))
const mime = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.gz': 'application/gzip',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
}
const policy = [
  "default-src 'self'",
  "base-uri 'none'",
  "object-src 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
  "img-src 'self' data: blob:",
  "connect-src 'self' blob: data:",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
].join('; ')
function reply(res, code, data = {}) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(data))
}
async function read(req, limit) {
  if (Number(req.headers['content-length']) > limit) throw new RangeError()
  let total = 0
  const chunks = []
  for await (const bytes of req) {
    total += bytes.length
    if (total > limit) throw new RangeError()
    chunks.push(bytes)
  }
  return Buffer.concat(chunks)
}
async function staticFile(req, res, path) {
  const file = path === '/' ? 'index.html' : path.slice(1)
  if (!/^(?:index\.html|mark\.svg|(?:assets|ocr)\/[a-zA-Z0-9_.-]+)$/.test(file) || !mime[extname(file)])
    return reply(res, 404)
  const target = join(root, file)
  const info = await stat(target).catch(() => null)
  if (!info?.isFile()) return reply(res, 404)
  res.writeHead(200, {
    'Content-Type': mime[extname(file)],
    'Content-Length': info.size,
    'Cache-Control': file.startsWith('assets/') ? 'public,max-age=31536000,immutable' : 'no-cache',
  })
  if (req.method === 'HEAD') return res.end()
  createReadStream(target)
    .on('error', () => res.destroy())
    .pipe(res)
}
export function makeServer(config = {}, integration = connector(config)) {
  const { mode = 'local', privateOrigin } = config
  if (config.folder && (!privateOrigin || !/^https:\/\/[a-z0-9.-]+\.sprites\.app$/.test(privateOrigin)))
    throw new Error('A private Sprite HTTPS origin is required for Box exports.')
  let uploads = 0
  return createServer({ requestTimeout: 60000, headersTimeout: 12000 }, async (req, res) => {
    res.setHeader('Content-Security-Policy', policy)
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    try {
      const path = new URL(req.url, 'http://localhost').pathname
      if (path === '/healthz' && req.method === 'GET')
        return reply(res, 200, { ok: true, app: 'bugbrief-ai' })
      if (path === '/api/status' && req.method === 'GET') {
        const { library, archive } = await integration.knowledge()
        return reply(res, 200, {
          mode,
          library,
          archive: mode === 'private' && archive && !!privateOrigin,
          planner: true,
        })
      }
      if (path === '/api/plan' && req.method === 'POST') {
        if (req.headers['content-type'] !== 'application/json') return reply(res, 415)
        const bytes = await read(req, 128)
        const next = plan(JSON.parse(bytes.toString('utf8')), await integration.knowledge())
        return next ? reply(res, 200, next) : reply(res, 400)
      }
      if (path === '/api/archive') {
        if (mode !== 'private' || !config.folder || req.method !== 'POST') return reply(res, 404)
        if (
          !privateOrigin ||
          req.headers.origin !== privateOrigin ||
          req.headers['content-type'] !== 'application/zip'
        )
          return reply(res, 403)
        const id = req.headers['x-bugbrief-request']
        if (!validID(id)) return reply(res, 400)
        if (uploads >= 2) return reply(res, 429)
        uploads++
        try {
          const zip = await read(req, 22 * 1024 * 1024)
          if (zip.length < 22 || zip.readUInt32LE(0) !== 0x04034b50) return reply(res, 400)
          const info = await integration.archive(zip, id)
          return reply(res, info.status, info.id ? { id: info.id } : {})
        } finally {
          uploads--
        }
      }
      if (!['GET', 'HEAD'].includes(req.method)) return reply(res, 405)
      return await staticFile(req, res, path)
    } catch (err) {
      if (res.headersSent) {
        res.end()
        return
      }
      reply(res, err instanceof RangeError ? 413 : err instanceof SyntaxError ? 400 : 502)
    }
  })
}
