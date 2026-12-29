// One origin-local recording shared by the short film, tour and trailer.
// No HTTP, analytics, server storage or song names in share URLs.
import timing from './music-map.json'
import { say } from './i18n.js'

const KEY = 'titanic-song'
const listeners = new Set()
export let tune = document.createElement('audio')
export const recording = { file: null, name: '', duration: 0, on: false, from: 0, custom: false, revision: 0 }
let pending = 0
let objectURL
let savedFile
const notify = (message = '') => {
  for (const render of listeners) render(message)
}
export function subscribe(render) {
  listeners.add(render)
  render()
  return () => listeners.delete(render)
}
function store(mode, action) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(KEY, 1)
    open.onupgradeneeded = () => open.result.createObjectStore('files')
    let closed = false
    const timer = setTimeout(() => {
      closed = true
      reject(new Error('Storage unavailable'))
    }, 3500)
    open.onblocked = open.onerror = () => {
      closed = true
      clearTimeout(timer)
      reject(new Error('Storage unavailable'))
    }
    open.onsuccess = () => {
      clearTimeout(timer)
      const db = open.result
      if (closed) { db.close(); return }
      db.onversionchange = () => db.close()
      const tx = db.transaction('files', mode)
      let result
      try { result = action(tx.objectStore('files')) }
      catch (error) { db.close(); reject(error); return }
      tx.oncomplete = () => { db.close(); resolve(result.result) }
      tx.onabort = tx.onerror = () => { db.close(); reject(tx.error) }
    }
  })
}
function save() {
  try {
    const { name, from, on, revision, custom } = recording
    if (name && savedFile !== recording.file) return false
    if (name) localStorage.setItem(KEY, JSON.stringify({ name, from, on, revision, custom }))
    else localStorage.removeItem(KEY)
    return true
  } catch { return false }
}
export function select(on) {
  recording.on = Boolean(on && recording.file)
  if (!recording.on) tune.pause()
  save()
  notify()
}
export function setFrom(value) {
  recording.from = Math.max(0, Math.min(value, Math.max(0, recording.duration - 10)))
  recording.custom = true
  save()
  notify()
}
function clearRecording() {
  ++pending
  tune.pause()
  tune.removeAttribute('src')
  tune.load()
  if (objectURL) URL.revokeObjectURL(objectURL)
  objectURL = savedFile = null
  Object.assign(recording, { file: null, on: false, name: '', duration: 0, from: 0, revision: 0, custom: false })
}
export function erase() {
  clearRecording()
  store('readwrite', (box) => box.delete('song')).catch(() => {})
  save()
  notify()
}

export function rows(kind, duration, custom, from) {
  const length = timing[kind].reduce((max, [at, , d]) => Math.max(max, at + d), 0)
  if (Math.abs(duration - timing.sourceSeconds) < 0.05 && !(kind === 'feature' && custom))
    return timing[kind]
  // A different recording has no known cue points. Align its ending, respecting
  // a viewer's manual in-point on the 168 s cut. A short file is never stretched.
  const start = kind === 'feature' && custom ? from : Math.max(0, duration - length)
  return [[0, start, Math.min(length, duration - start)]]
}
export function edits(kind) {
  return rows(kind, recording.duration, recording.custom, recording.from)
}
function metadata(file) {
  const url = URL.createObjectURL(file)
  const audio = document.createElement('audio')
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => settle(0), 15000)
    function settle(d) {
      clearTimeout(timer)
      audio.onloadedmetadata = audio.onerror = null
      // Re-opening a probed Blob URL in a different element can fail on
      // WebKit even when it just decoded successfully. Reuse that decoder.
      if (Number.isFinite(d) && d > 0) resolve({ duration: d, url, audio })
      else {
        audio.removeAttribute('src')
        audio.load()
        URL.revokeObjectURL(url)
        reject(new Error('Unsupported audio'))
      }
    }
    audio.onloadedmetadata = () => settle(audio.duration)
    audio.onerror = () => settle(0)
    audio.preload = 'metadata'
    audio.src = url
  })
}
export async function choose(file, old = null) {
  const token = ++pending
  let data
  try { data = await metadata(file) }
  catch {
    if (token === pending)
      notify(say('無法讀取這個檔案，請選 MP3 或 M4A。', 'Try an MP3 or M4A file.'))
    return false
  }
  const { duration, url, audio } = data
  if (token !== pending) {
    audio.removeAttribute('src')
    audio.load()
    URL.revokeObjectURL(url)
    return false
  }
  tune.pause()
  if (objectURL) {
    tune.removeAttribute('src')
    tune.load()
    URL.revokeObjectURL(objectURL)
  }
  objectURL = url
  tune = audio
  tune.preload = 'auto'
  const custom = old?.custom ?? (old?.from > 0)
  const from = custom ? Math.max(0, Math.min(old.from || 0, duration - 10)) : rows('feature', duration, false, 0)[0][1]
  Object.assign(recording, {
    file, duration, custom, from, name: old?.name || file.name?.replace(/\.\w+$/, '') || say('我的配樂', 'My music'),
    revision: old?.revision || Date.now(), on: old ? old.on !== false : true,
  })
  savedFile = old ? file : null
  notify()
  if (!old) {
    try {
      try {
        await store('readwrite', (box) => box.put(file, 'song'))
      } catch (error) {
        // Some WebKit stores accept structured data but abort File/Blob
        // transactions. Keep the identical compressed bytes, not a data URI.
        if (token !== pending || error?.name === 'QuotaExceededError') throw error
        const bytes = await file.arrayBuffer()
        if (token !== pending) return true
        await store('readwrite', (box) => box.put({ bytes, type: file.type }, 'song'))
      }
      if (token !== pending) return true
      savedFile = file
      if (!save()) throw new Error('Storage denied')
    } catch {
      if (token === pending)
        notify(say('這次可以播放，但瀏覽器無法保存音檔。', 'Ready for this visit. Storage is unavailable.'))
    }
  }
  return true
}

async function restore(update = false) {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY))
    if (!saved?.name) {
      if (update) { clearRecording(); notify() }
      return
    }
    if (update && recording.file && saved.revision && recording.revision === saved.revision) {
      // A preference change in another tab should not decode a 4-minute file
      // all over again, or interrupt an unrelated film.
      recording.on = saved.on !== false
      recording.custom = !!saved.custom
      recording.from = Math.max(0, Math.min(Number(saved.from) || 0, Math.max(0, recording.duration - 10)))
      if (!recording.on) tune.pause()
      notify()
      return
    }
    const token = ++pending
    const data = await store('readonly', (box) => box.get('song'))
    if (!data || pending !== token) return
    const file = data.bytes instanceof ArrayBuffer
      ? new Blob([data.bytes], { type: data.type }) : data
    await choose(file, saved)
  } catch { /* Private mode: use the public mix unless a file is selected. */ }
}
let restoring = true
// The user might tap Play while IndexedDB is still opening. Unlock the
// audio context in the tap itself. Wait for bytes before choosing a bus.
export function usingRecording() {
  if (!restoring || recording.file) return recording.on
  try { return JSON.parse(localStorage.getItem(KEY))?.on === true } catch { return false }
}
export const restored = restore().finally(() => { restoring = false })
// Same-origin tabs receive small preference changes via the storage event.
// Only IndexedDB is used for the file. Never echo an event back to its source.
window.addEventListener('storage', (e) => {
  if (e.key === KEY || e.key === null) restore(true)
})
