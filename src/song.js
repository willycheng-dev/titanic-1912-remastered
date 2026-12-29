import { say } from './i18n.js'
import { length } from './picture.js'
import { $, on, S } from './base.js'
import { syncUI } from './playback.js'
import { LocalMix } from './local-mix.js'
import { tune, usingRecording, restored, recording, setFrom, choose, erase, subscribe, select } from './recording.js'

let preview, busy = false
const mmss = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
const initial = $('songInfo').textContent
const pickLabel = $('songOwn').textContent

// The feature has the score in the same file as its picture. Its native
// audio is muted while a local recording is playing. The selected recording
// uses the same clock and decode cache as the tour and vertical trailer.
let ready, fallback, audible = false
const mix = new LocalMix($('reel'), {
  enabled: () => audible,
  clock: () => S.offline.origin + $('reel').currentTime,
  level: () => S.muted ? 0 : 1,
})
function prepare() {
  const { file } = recording
  if (mix.sourceFile === file && mix.buffer) return
  if (ready?.file === file) return ready.job
  const job = mix.prepare('feature', file).catch(() => {
    if (file === recording.file) {
      fallback = file
      mix.prepare(null, null)
    }
  }).finally(() => {
    if (ready?.file === file) {
      ready = null
      if (!S.pending) accompany()
    }
  })
  ready = { file, job }
  return job
}

export function accompany(stall = false, unlock = false) {
  audible = false
  if (!S.song) {
    if (mix.kind) mix.prepare(null, null)
    if (unlock && S.movie && usingRecording()) {
      try { mix.unlock() } catch { /* native element below */ }
      return restored.then(() => S.song && accompany(stall, true))
    }
    return
  }
  clearTimeout(preview)
  const at = recording.from + S.t
  const run = S.active && S.movie && S.playing && !S.pending && !S.dragging && !S.muted && !S.blocked && !stall
  // For very long or unusually large recordings let the browser stream
  // the local file directly to avoid allocating an unbounded PCM buffer.
  if (recording.file !== fallback && recording.duration <= 420 && recording.file.size <= 32 * 1024 ** 2) {
    if (!tune.paused) tune.pause()
    if (!run && mix.playing) mix.stop()
    if (!S.active || !S.movie || (!unlock && !run)) return
    const pending = prepare()
    if (pending) return pending
    audible = run
    if (run && !mix.playing) mix.align()
    return
  }
  if (mix.kind) mix.prepare(null, null)
  // Seek while the projector buffers its first GOP. In WebKit a seek at
  // the moment of first play can leave the score behind the picture.
  if (at >= recording.duration) return tune.pause()
  if ((run || unlock) && tune.playbackRate !== S.speed) tune.playbackRate = S.speed
  if ((unlock || (run && !tune.seeking)) && Math.abs(tune.currentTime - at) > 0.15)
    tune.currentTime = at
  if (unlock && tune.paused) tune.play().catch(() => {})
  if (!run) return tune.pause()
  if (!tune.paused || busy) return
  busy = true
  tune.play().catch((e) => {
    if (e.name !== 'NotAllowedError') return
    S.blocked = true
    syncUI()
  }).finally(() => (busy = false))
}

subscribe((message) => {
  const { from, name, duration, on } = recording
  S.song = on
  if (!on || mix.sourceFile !== recording.file) {
    audible = false
    if (mix.kind) mix.prepare(null, null)
    ready = null
    fallback = null
  } else if (mix.playing) mix.stop()
  $('songScore').setAttribute('aria-pressed', !on)
  $('songOwn').setAttribute('aria-pressed', on)
  $('songStart').hidden = !on
  $('songForget').hidden = !name
  $('songOwn').textContent = name ? (on ? say('換一個音檔…', 'Choose another…') : name) : pickLabel
  $('songInfo').textContent = message || (on
    ? say('正片、完整導覽和宣傳片已套用「', 'Film, tour and trailer now use “') +
      name + say('」。音檔只留在這個瀏覽器。', '”. The audio stays in this browser.')
    : initial)
  $('songAt').textContent = mmss(from)
  $('songFrom').max = Math.max(0, Math.floor(duration - 10))
  $('songFrom').value = from
  $('songFrom').setAttribute('aria-valuetext', mmss(from))
  if (S.active && S.movie && S.offline) {
    S.offline.sync(S.playing, S.speed, S.muted || on)
    accompany()
  }
})
on('songScore', () => select(false))
on('songForget', erase)
on('songOwn', () => recording.name && !S.song ? select(true) : $('songFile').click())
$('songFile').onchange = () => {
  const [file] = $('songFile').files
  $('songFile').value = ''
  if (file) choose(file)
}
function begin(at) {
  setFrom(at)
  tune.currentTime = recording.from
  tune.playbackRate = 1
  tune.play().catch(() => {})
  clearTimeout(preview)
  preview = setTimeout(() => S.active || tune.pause(), 5000)
}
$('songFrom').onchange = () => begin(+$('songFrom').value)
$('songFrom').oninput = () => ($('songAt').textContent = mmss(+$('songFrom').value))
on('songEnd', () => begin(recording.duration - length))
document.addEventListener('visibilitychange', () => document.hidden && tune.pause())
