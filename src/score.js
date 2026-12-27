import { say } from './i18n.js'
import { clamp } from './cuts.js'
import './song.js'
import { length } from './picture.js'
import { $, on, music, clock, S } from './base.js'
import { syncUI, listen, open } from './playback.js'

// MediaElement may expose a zero-sized seekable range on static hosts.
export const track = music.dataset.src
export const scorePanel = $('scorePlayer'),
  scoreTime = $('scoreTime'),
  defaultInfo = $('scoreInfo').textContent
let scoreTarget = null
let localTrack = ''
let fetched
function preloadScore() {
  return (fetched ??= fetch(track, { priority: 'low' })
    .then((r) => {
      if (!r.ok) throw Error(r.status)
      return r.blob()
    })
    .then((blob) => {
      localTrack = URL.createObjectURL(new Blob([blob], { type: 'audio/mp4' }))
      // The user may already be listening to a direct stream. Do not restart
      // it when the background download finishes.
      if (
        !music.src ||
        music.paused ||
        music.error ||
        scoreTarget != null ||
        (S.active && Math.abs(S.t - music.currentTime) > 0.4)
      ) {
        mountTrack()
        if (S.heroListen || (S.active && S.playing && !S.pending)) listen()
      }
    })
    .catch((e) => {
      console.warn(e)
      fetched = null
      if (!music.src) music.src = track
    }))
}
function mountTrack() {
  if (localTrack && music.src !== localTrack) {
    music.pause()
    music.src = localTrack
    if (!S.active && !scorePanel.hidden) seekScore(S.scoreAt)
  }
}
function drawScore() {
  scoreTime.value = S.scoreAt
  $('scoreAt').textContent = clock(S.scoreAt)
  const cues = [...scorePanel.querySelectorAll('[data-cue]')]
  const cue = cues.reduce((active, b) => (+b.dataset.cue <= S.scoreAt ? b : active), cues[0])
  for (const b of cues) b.setAttribute('aria-current', b === cue ? 'true' : 'false')
  $('scoreFilm').setAttribute(
    'aria-label',
    say(
      `從 ${clock(S.scoreAt >= length - 0.02 ? 0 : S.scoreAt)} 看影片`,
      `Watch from ${clock(S.scoreAt >= length - 0.02 ? 0 : S.scoreAt)}`
    )
  )
  scoreTime.setAttribute('aria-valuetext', clock(S.scoreAt) + ' / 02:48')
}
function seekScore(at) {
  S.scoreAt = clamp(at, 0, length)
  scoreTarget = S.scoreAt
  if (music.src) {
    try {
      music.currentTime = S.scoreAt
      if (music.readyState && Math.abs(music.currentTime - S.scoreAt) < 0.2 && !music.seeking)
        scoreTarget = null
    } catch {
      /* Apply the requested position when metadata arrives. */
    }
  }
  drawScore()
}
export function showScore(at, play) {
  if (S.active) return
  preloadScore()
  scorePanel.hidden = false
  $('scoreInfo').textContent = defaultInfo
  if (!music.src) music.src = localTrack || track
  mountTrack()
  music.muted = false
  if (play && at >= length - 0.01) at = 0
  seekScore(at)
  S.heroListen = play
  listen()
  syncUI()
}
export function closeScore(keepHash = false) {
  if (scorePanel.hidden) return
  ++S.sourceAttempt
  S.heroListen = false
  scorePanel.hidden = true
  music.pause()
  S.scoreAt = 0
  scoreTarget = null
  if (!keepHash && location.hash.startsWith('#score'))
    history.replaceState({}, '', location.pathname + location.search)
  syncUI()
}
export function toggleScore() {
  if (S.heroListen) {
    S.heroListen = false
    music.pause()
    if (scoreTarget == null) S.scoreAt = music.currentTime
    drawScore()
    syncUI()
  } else showScore(S.scoreAt, true)
}
on('scoreFilm', () => {
  if (!S.active) S.wantHD = S.homeHD
  const position = S.heroListen && scoreTarget === null ? music.currentTime : S.scoreAt
  open(position >= length - 0.02 ? 0 : position, true)
})
on('listen', toggleScore)
on('scorePlay', toggleScore)
on('scoreClose', () => {
  closeScore()
  $('listen').focus()
})
for (const cue of scorePanel.querySelectorAll('[data-cue]'))
  cue.onclick = () => showScore(+cue.dataset.cue, true)
scoreTime.oninput = () => {
  const at = +scoreTime.value
  mountTrack()
  seekScore(at)
  if (S.heroListen && music.paused) listen()
}
music.onloadedmetadata = () => {
  if (!S.active && scoreTarget != null) seekScore(scoreTarget)
}
music.onseeked = () => {
  if (S.active || scorePanel.hidden) return
  if (scoreTarget != null && Math.abs(music.currentTime - scoreTarget) < 0.5) scoreTarget = null
}
music.ontimeupdate = () => {
  if (S.active || scorePanel.hidden || music.seeking || !S.heroListen) return
  if (scoreTarget != null && Math.abs(music.currentTime - scoreTarget) > 0.7) return
  scoreTarget = null
  S.scoreAt = music.currentTime
  drawScore()
}
music.onended = () => {
  if (S.heroListen) {
    S.heroListen = false
    S.scoreAt = length
    scoreTarget = null
    drawScore()
    syncUI()
  }
}
addEventListener('keydown', (e) => {
  if (!scorePanel.hidden && e.key === 'Escape' && !document.querySelector('dialog[open]')) {
    closeScore()
    $('listen').focus()
  }
})
