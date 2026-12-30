import { readFile } from 'node:fs/promises'
import { discover, postFile, readPublication } from '../server/box.mjs'
import { parsePublication } from '../server/agent.mjs'

const [folder, confirm] = process.argv.slice(2)
if (!/^[1-9]\d{0,24}$/.test(folder) || confirm !== '--upload') {
  console.error(
    'Run on your Sprite with a dedicated Box folder. This creates one JSON file. Usage: node scripts/publish-guide.mjs FOLDER_ID --upload',
  )
  process.exit(1)
}
try {
  const data = await readFile(new URL('../guides/bugbrief.json', import.meta.url))
  const expected = parsePublication(JSON.parse(data.toString('utf8')))
  if (!expected.book?.records.length || data.length > 65536) throw new Error('Invalid casebook')
  const base = await discover()
  const result = await postFile(
    base,
    folder,
    'bugbrief-guides.json',
    new Blob([data], { type: 'application/json' }),
  )
  if (result.status === 409)
    throw new Error('A guide with this name exists. Use its Box file ID or choose a new folder.')
  console.log('BOX_GUIDE_FILE_ID=' + result.id)
  const checked = await readPublication(base, result.id)
  if (JSON.stringify(checked) !== JSON.stringify(expected)) throw new Error('Readback mismatch')
  console.log(
    'Verified ' +
      checked.guides.length +
      ' guides and ' +
      checked.book.records.length +
      ' cases in edition ' +
      checked.book.revision +
      '.',
  )
} catch (err) {
  console.error(
    'Guide setup did not finish. Check the Box folder and connector access. No file was overwritten.',
  )
  if (err.message.startsWith('A guide')) console.error(err.message)
  process.exitCode = 1
}
