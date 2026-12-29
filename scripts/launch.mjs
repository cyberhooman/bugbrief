import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { makeServer } from '../server/app.mjs'

const addr = 'http://127.0.0.1:4173/'
function open() {
  console.log('BugBrief is available at ' + addr)
  if (process.env.BUGBRIEF_NO_OPEN === '1') return
  const browser =
    process.platform === 'win32'
      ? ['explorer.exe', addr]
      : process.platform === 'darwin'
        ? ['open', addr]
        : ['xdg-open', addr]
  const child = spawn(browser[0], browser.slice(1), {
    detached: true,
    windowsHide: true,
    stdio: 'ignore',
  })
  child.on('error', () => console.log('Open the address above in a browser.'))
  child.unref()
}
if (!existsSync(new URL('../dist/index.html', import.meta.url))) {
  console.error(
    'Build the source with npm ci and npm run build, or open the extracted BugBrief app ZIP.',
  )
  process.exitCode = 1
} else {
  const server = makeServer()
  server.on('error', async (err) => {
    if (err.code === 'EADDRINUSE') {
      const response = await fetch(addr + 'healthz', {
        redirect: 'error',
        signal: AbortSignal.timeout(1500),
      })
        .then((r) => r.json())
        .catch(() => null)
      if (response?.app === 'bugbrief-ai') {
        open()
        return
      }
    }
    console.error('Could not start BugBrief. Check whether port 4173 is in use.')
    process.exitCode = 1
  })
  server.listen(4173, '127.0.0.1', () => {
    open()
    console.log('Leave this window running. Press Ctrl+C to stop the local server.')
  })
}
