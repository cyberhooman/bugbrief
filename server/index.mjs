import { makeServer } from './app.mjs'
const mode = process.env.BUGBRIEF_MODE || 'local'
const port = Number(process.env.PORT || (mode === 'local' ? 4173 : 8080))
const host = mode === 'local' ? '127.0.0.1' : '0.0.0.0'
const app = makeServer({
  mode,
  file: process.env.BOX_GUIDE_FILE_ID,
  folder: process.env.BOX_ARCHIVE_FOLDER_ID,
  privateOrigin: process.env.BUGBRIEF_PRIVATE_ORIGIN,
})
app.listen(port, host, () => console.log('BugBrief · ' + mode + ' · http://' + host + ':' + port))
