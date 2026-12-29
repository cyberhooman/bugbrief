import { copyFile, mkdir, readFile, writeFile, readdir } from 'node:fs/promises'

await mkdir('public/ocr', { recursive: true })
const js = 'node_modules/tesseract.js'
const list = [
  [js + '/dist/worker.min.js', 'worker.min.js'],
  [js + '/dist/worker.min.js.LICENSE.txt', 'worker.min.js.LICENSE.txt'],
  [js + '-core/tesseract-core-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'],
  [js + '-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
  [js + '-core/tesseract-core-relaxedsimd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'],
  ['node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'eng.traineddata.gz'],
  [js + '/LICENSE.md', 'tesseract-license.txt'],
  [js + '-core/LICENSE', 'tesseract-core-license.txt'],
  ['node_modules/@fontsource-variable/newsreader/LICENSE', 'newsreader-license.txt'],
  ['node_modules/@fontsource-variable/dm-sans/LICENSE', 'dm-sans-license.txt'],
  ['node_modules/@fontsource/ibm-plex-mono/LICENSE', 'ibm-plex-mono-license.txt'],
]
await Promise.all(list.map(([from, to]) => copyFile(from, 'public/ocr/' + to)))
const copyright = []
for (const name of [
  'react',
  'react-dom',
  'scheduler',
  'lucide-react',
  'fflate',
  'tesseract.js',
  'tesseract.js-core',
  'bmp-js',
  'regenerator-runtime',
  'is-url',
  'idb-keyval',
  'wasm-feature-detect',
  'zlibjs',
  '@fontsource-variable/dm-sans',
  '@fontsource-variable/newsreader',
  '@fontsource/ibm-plex-mono',
]) {
  const dir = 'node_modules/' + name + '/'
  const file = (await readdir(dir)).find((f) => /^licen[cs]e(?:[-.]mit|\.md|\.txt)?$/i.test(f))
  if (!file) throw new Error('Missing notice for ' + name)
  const pkg = JSON.parse(await readFile(dir + 'package.json', 'utf8'))
  copyright.push(name + ' ' + pkg.version + '\n' + (await readFile(dir + file, 'utf8')))
}
copyright.push(
  '@tesseract.js-data/eng 1.0.0 · MIT · Balearica and E. Jerome Wu. English data from https://github.com/naptha/tessdata.\n' +
    (await readFile(js + '/dist/worker.min.js.LICENSE.txt', 'utf8')),
)
await writeFile('public/ocr/attributions.txt', copyright.join('\n\n----------------------\n\n'))
