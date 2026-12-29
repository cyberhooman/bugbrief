import { readGuide, discover } from '../server/box.mjs'
const id = process.argv[2]
if (!/^[1-9]\d{0,24}$/.test(id)) {
  console.error('Supply the Box guide file ID.')
  process.exitCode = 1
} else {
  try {
    const guides = await readGuide(await discover(), id)
    console.log(
      'Verified a published guide with ' + guides.length + ' topics through the Box connector.',
    )
  } catch {
    console.error(
      'Could not read the guide. Check the Sprites 2 Box grant, the file ID and the JSON format.',
    )
    process.exitCode = 1
  }
}
