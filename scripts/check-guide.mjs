import { readPublication, discover } from '../server/box.mjs'
const id = process.argv[2]
if (!/^[1-9]\d{0,24}$/.test(id)) {
  console.error('Supply the Box guide file ID.')
  process.exitCode = 1
} else {
  try {
    const { guides, book } = await readPublication(await discover(), id)
    if (
      !book?.records.length ||
      !guides.some(
        (g) => g.topic === 'checkout' && g.choices.join('|') === 'One order|Two orders|Not checked',
      )
    )
      throw new Error('Checkout setup incomplete')
    console.log(
      'Casebook v' + book.revision + ' · ' + book.kind + ' · ' + book.records.length + ' approved cases',
    )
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
