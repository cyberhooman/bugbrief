import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises'
import { zipSync, unzipSync } from 'fflate'
const files = [
  'Start BugBrief.cmd',
  'scripts/launch.mjs',
  'scripts/publish-guide.mjs',
  'scripts/check-guide.mjs',
  'scripts/smoke.mjs',
  'shared/casebook.ts',
  'server/index.mjs',
  'server/app.mjs',
  'server/agent.mjs',
  'server/box.mjs',
  'guides/bugbrief.json',
  'dist/index.html',
  'dist/mark.svg',
  'QUICKSTART.md',
]
for (const dir of ['dist/assets', 'dist/ocr']) {
  for (const name of await readdir(dir)) {
    if (!/^[a-zA-Z0-9_.-]+\.(?:js|woff2|css|gz|txt)$/.test(name))
      throw new Error('Inspect unexpected file in ' + dir)
    files.push(dir + '/' + name)
  }
}
const contents = {}
for (const name of files) contents[name] = await readFile(name)
const archive = zipSync(contents, { level: 7 })
if (archive.length > 16 * 1024 * 1024) throw new Error('Package exceeds the 16 MiB transfer target')
const decoded = unzipSync(archive)
for (const [name, bytes] of Object.entries(contents)) {
  if (!bytes.equals(decoded[name])) throw new Error('Verification failed for ' + name)
}
await mkdir('release', { recursive: true })
await writeFile('release/BugBrief-app.zip', archive)
console.log(
  'Verified ' +
    files.length +
    ' runtime files in release/BugBrief-app.zip · ' +
    (archive.length / 1048576).toFixed(2) +
    ' MiB',
)
