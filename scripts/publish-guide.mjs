import { readFile } from 'node:fs/promises'
import { discover, postFile, readGuide } from '../server/box.mjs'
import { validateGuide } from '../server/agent.mjs'

const [folder, confirm] = process.argv.slice(2)
if (!/^[1-9]\d{0,24}$/.test(folder) || confirm !== '--upload') {
  console.error(
    'Run on your Sprite with a dedicated Box folder. This creates one JSON file. Usage: node scripts/publish-guide.mjs FOLDER_ID --upload',
  )
  process.exit(1)
}
try {
  const data = await readFile(new URL('../guides/bugbrief.json', import.meta.url))
  validateGuide(JSON.parse(data.toString('utf8')))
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
  const checked = await readGuide(base, result.id)
  console.log('Verified ' + checked.length + ' guides through the Sprites connector.')
} catch (err) {
  console.error(
    'Guide setup did not finish. Check the Box folder and connector access. No file was overwritten.',
  )
  if (err.message.startsWith('A guide')) console.error(err.message)
  process.exitCode = 1
}
