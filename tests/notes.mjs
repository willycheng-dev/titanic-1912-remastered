import assert from 'node:assert/strict'
import { notes, sources } from '../src/notes.js'

const used = new Set()
for (const [id, [source, zh, en]] of Object.entries(notes)) {
  assert(Number.isInteger(+id) && +id < 44, id)
  assert(sources[source], 'Note without a source: ' + id)
  assert(/\p{Script=Han}/u.test(zh) && !/\p{Script=Han}/u.test(en), id)
  used.add(source)
}
for (const [key, [title, url]] of Object.entries(sources)) {
  assert(used.has(key), 'Unused source: ' + key)
  assert(title && new URL(url).protocol === 'https:', key)
}
console.log('Verified', Object.keys(notes).length, 'field notes and', used.size, 'sources')
