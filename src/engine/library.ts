import type { Report } from './agent.ts'
import type { Marker } from '../../shared/casebook.ts'
export interface Saved {
  id: string
  savedAt: number
  profile?: { topic: string; signs: Marker[] }
  report: Report
  png?: string
  counts: { text: number; image: number }
}
const database = 'bugbrief-v1'
async function run<T>(mode: IDBTransactionMode, op: (table: IDBObjectStore) => IDBRequest<T>) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(database, 1)
    request.onupgradeneeded = () => request.result.createObjectStore('briefs', { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('briefs', mode)
      const req = op(tx.objectStore('briefs'))
      tx.oncomplete = () => resolve(req.result)
      tx.onerror = tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}
export const save = (info: Saved) => run('readwrite', (table) => table.put(info))
export const remove = (id: string) => run('readwrite', (table) => table.delete(id))
export const list = async (): Promise<Saved[]> =>
  (await run<Saved[]>('readonly', (table) => table.getAll())).sort((a, b) => b.savedAt - a.savedAt)
function tokens(report: Report) {
  const words =
    (report.title + ' ' + report.observed + ' ' + report.steps).toLowerCase().match(/[a-z]{3,}/g) ?? []
  const common = new Set(
    'the this that with when then only after for one other and opened open tap click save from page app site once first hidden email private'.split(
      ' ',
    ),
  )
  return new Set(words.filter((x) => !common.has(x)).map((w) => w.replace(/s$/, '')))
}
export function similar(report: Report, saved: Saved[]) {
  const here = tokens(report)
  if (here.size < 3) return
  return saved
    .map((item) => {
      const there = tokens(item.report)
      const shared = [...here].filter((word) => there.has(word)).length
      return { item, score: shared < 3 ? 0 : shared / Math.sqrt(here.size * there.size) }
    })
    .filter((hit) => hit.score >= 0.62)
    .sort((a, b) => b.score - a.score)[0]?.item
}
