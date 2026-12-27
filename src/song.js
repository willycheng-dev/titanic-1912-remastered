import { say } from './i18n.js'
import { clamp } from './cuts.js'
import { length } from './picture.js'
import { $, on, S } from './base.js'
import { syncUI } from './playback.js'

// The viewer's own recording in place of the score. It is read from their disk
// and kept in this browser only, so nothing copyrighted is ever published.
const tune = document.createElement('audio')
const slot = 'titanic-song'
let from = 0,
  name = '',
  preview,
  busy = false
const mmss = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')

function shelf(mode, act) {
  return new Promise((done, fail) => {
    const ask = indexedDB.open(slot, 1)
    ask.onupgradeneeded = () => ask.result.createObjectStore('files')
    ask.onerror = () => fail(ask.error)
    ask.onsuccess = () => {
      const job = ask.result.transaction('files', mode)
      const got = act(job.objectStore('files'))
      job.oncomplete = () => done(got.result)
      job.onerror = job.onabort = () => fail(job.error)
    }
  })
}
const remember = () => {
  try {
    localStorage.setItem(slot, JSON.stringify({ on: S.song, from, name }))
  } catch {
    /* Private windows may refuse storage. The song still plays. */
  }
}

// Holds the song to the film's clock. Called whenever playback changes and on
// every frame while the film runs.
export function accompany(stall = false, unlock = false) {
  if (!S.song) return
  clearTimeout(preview)
  const at = from + S.t
  const run =
    S.active && S.movie && S.playing && !S.pending && !S.dragging && !S.muted && !S.blocked && !stall
  // Safari only lets sound start inside the tap that opened the film.
  if (unlock && tune.paused) tune.play().catch(() => {})
  if (!run || at >= tune.duration) return tune.pause()
  tune.playbackRate = S.speed
  if (!tune.seeking && Math.abs(tune.currentTime - at) > 0.3) tune.currentTime = at
  if (!tune.paused || busy) return
  busy = true
  tune
    .play()
    .catch((e) => {
      if (e.name !== 'NotAllowedError') return
      S.blocked = true
      syncUI()
    })
    .finally(() => (busy = false))
}

function draw(message) {
  $('songScore').setAttribute('aria-pressed', !S.song)
  $('songOwn').setAttribute('aria-pressed', S.song)
  $('songStart').hidden = !S.song
  if (name) $('songOwn').textContent = S.song ? say('換一個音檔…', 'Choose another…') : name
  if (message || S.song) $('songInfo').textContent = message || say('影片會播放：', 'The film will play: ') + name
  $('songAt').textContent = mmss(from)
  $('songFrom').max = Math.max(0, Math.floor((tune.duration || 0) - 10))
  $('songFrom').value = from
  $('songFrom').setAttribute('aria-valuetext', mmss(from))
}
function load(file, start) {
  return new Promise((done, fail) => {
    if (tune.src) URL.revokeObjectURL(tune.src)
    tune.onloadedmetadata = () => {
      from = clamp(start, 0, Math.max(0, tune.duration - 10))
      done()
    }
    tune.onerror = fail
    tune.src = URL.createObjectURL(file)
  })
}
function use(own) {
  S.song = own
  if (!own) tune.pause()
  remember()
  draw()
}
on('songScore', () => use(false))
on('songOwn', () => (name && !S.song ? use(true) : $('songFile').click()))
$('songFile').onchange = async () => {
  const [file] = $('songFile').files
  $('songFile').value = ''
  if (!file) return
  try {
    await load(file, 0)
  } catch {
    name = ''
    use(false)
    $('songOwn').textContent = say('選擇我的音檔…', 'Choose my own file…')
    return draw(say('瀏覽器無法播放這個檔案，請換成 MP3 或 M4A。', 'This browser cannot play that file. Try an MP3 or M4A.'))
  }
  name = file.name.replace(/\.\w+$/, '')
  use(true)
  shelf('readwrite', (box) => box.put(file, 'song')).catch((e) => {
    console.warn(e)
    draw(say('可以播放，但瀏覽器無法保存，下次請重新選擇。', 'Ready to play, but this browser cannot keep it for next time.'))
  })
}
function begin(at) {
  from = clamp(at, 0, +$('songFrom').max)
  remember()
  draw()
  tune.currentTime = from
  tune.playbackRate = 1
  tune.play().catch(() => {})
  clearTimeout(preview)
  preview = setTimeout(() => S.active || tune.pause(), 5000)
}
$('songFrom').onchange = () => begin(+$('songFrom').value)
$('songFrom').oninput = () => ($('songAt').textContent = mmss(+$('songFrom').value))
on('songEnd', () => begin(tune.duration - length))
document.addEventListener('visibilitychange', () => document.hidden && tune.pause())

let saved
try {
  saved = JSON.parse(localStorage.getItem(slot))
} catch {
  /* Nothing kept. */
}
if (saved?.name)
  shelf('readonly', (box) => box.get('song'))
    .then(async (file) => {
      if (!file) return
      await load(file, saved.from)
      name = saved.name
      use(saved.on)
    })
    .catch((e) => console.warn(e))
draw()
