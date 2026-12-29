import { say } from './i18n.js'
import { shots, sim } from './cuts.js'
import { feature, length, ocean, source, moment, toFilm } from './picture.js'
import { readSightline } from './sightline.js'
import { $, on, player, music, S } from './base.js'
import {
  canvases,
  high,
  preferred,
  prevTime,
  nextTime,
  shotAt,
  backToMovie,
  syncUI,
  stamp,
  paint,
  problem,
  open,
  stop,
  toggle,
  manual,
} from './playback.js'
import './chapters.js'
import './input.js'
import './prologue.js'
import { screen as screening, dismiss } from './theatre.js'
import { readTail } from './explore.js'
import { announce } from './share.js'
import { scorePanel, showScore, closeScore } from './score.js'

const cabinetURL = __CABINET__
document.querySelectorAll('dialog:not(#prologue)').forEach((d) => {
  d.querySelector('.exit').onclick = () => d.close()
  d.onclick = (e) => {
    if (e.target !== d) return
    const r = d.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close()
  }
})
async function openCabinet() {
  $('notes').close()
  $('cabinet').showModal()
  try {
    await (await import(cabinetURL)).show()
  } catch (e) {
    console.warn(e)
    $('readout').textContent = say('儀器模型無法載入', 'The instruments could not load')
  }
}
on('cabinetStart', openCabinet)
on('cabinetNote', openCabinet)
on('about', () => $('notes').showModal())
on('start', () => {
  S.wantHD = S.homeHD
  open(0)
})
function beginClimax() {
  S.wantHD = S.homeHD
  open(ocean, true)
}
on('climax', beginClimax)
for (const intent of ['pointerenter', 'focus', 'touchstart'])
  $('climax').addEventListener(intent, () => preferred().warm(ocean), { passive: true })
on('roam', () => open(39.5, false, true))
on('back', () => stop())
on('playBtn', toggle)
on('free', () => (S.free ? backToMovie() : manual()))
on('return', backToMovie)
on('fallback', backToMovie)
on('retry', () => (S.failed ? open(S.t, true) : toggle()))
on('prev', () => open(prevTime(), S.playing, S.free))
on('nextBtn', () => open(nextTime(), S.playing, S.free))
on('rate', () => {
  const a = [1, 1.25, 1.5, 2, 0.75]
  S.speed = a[(a.indexOf(S.speed) + 1) % a.length]
  $('rate').textContent = S.speed + '×'
  stamp()
})
on('mute', () => {
  S.muted = S.blocked ? false : !S.muted
  S.blocked = false
  stamp()
})
if (!document.fullscreenEnabled) $('fullscreen').hidden = true
on('fullscreen', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await player.requestFullscreen()
  } catch {
    announce(
      say(
        '瀏覽器未開放全螢幕。橫向觀看可放大畫面。',
        'Full screen unavailable. Try rotating your device.'
      )
    )
  }
})
document.addEventListener('fullscreenchange', () => {
  $('fullscreen').setAttribute(
    'aria-label',
    document.fullscreenElement ? say('離開全螢幕', 'Exit full screen') : say('全螢幕', 'Full screen')
  )
  paint()
})
for (const el of [$('night'), $('day')]) {
  el.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    const inUse =
      S.active && !S.movie && el === (shotAt(S.t).key === 'night' ? S.film.night : S.film.day)
    S.film.ticket = Symbol()
    if (inUse) problem('WebGL context lost')
    S.film = canvases()
  })
}
function invert(v) {
  let a = ocean,
    b = length
  for (let i = 0; i < 22; i++) {
    const m = (a + b) / 2
    if (moment(m) < v) a = m
    else b = m
  }
  return (a + b) / 2
}
function route() {
  const [path, a, b, c] = location.hash.slice(1).split('/')
  if (path === 'watch' && (a === 'tour' || a === 'promo')) {
    if (S.active) stop(true)
    const t = Number(b)
    return screening(a, false, Number.isFinite(t) && t > 0 ? Math.min(t, a === 'promo' ? 79.9 : 203.7) : 0)
  }
  dismiss()
  S.wantHD = path === 'hd' && !!high
  if (!path) {
    if (S.active) stop(true)
    else closeScore(true)
    return
  }
  if (path === 'climax') return beginClimax()
  if (path === 'smooth') {
    $('complete').checked = true
    open(+a || 0, true)
  } else if (path === 'score') {
    if (S.active) stop(true)
    showScore(+a || 0, false)
  } else if (path === 'view') {
    readTail(c)
    open(+a || 0, false, true, false, false, readSightline(b))
  } else if (path === 'hd') open(Math.max(high?.origin ? ocean : 0, +a || 0), false)
  else if (path === 'film' || path === 'cinema') open(+a || 0, false)
  else if (['night', 'sink'].includes(path))
    open(a === 'ice' ? ocean + (+b || 0) : a ? invert(+a || 0) : ocean, false)
  else if (['bell', 'explore', 'model', 'screen', 'short', 'faces', 'bow'].includes(path))
    open(shots.find((s) => s.key === (a || path))?.start ?? (path === 'model' ? 0 : 39.5), false, true)
}
syncUI()
route()
if (!S.active && scorePanel.hidden && !$('theatre').open) preferred().warm()
addEventListener('hashchange', route)
if (new URLSearchParams(location.search).has('check')) {
  window.testFilm = {
    open,
    get film() {
      return S.film
    },
    shots,
    feature,
    source,
    toFilm,
    ocean,
    sim,
    state: () => ({
      active: S.active,
      playing: S.playing,
      pending: S.pending,
      failed: S.failed,
      movie: S.movie,
      cause: S.cause,
      t: S.t,
      free: S.free,
      muted: S.muted,
      blocked: S.blocked,
      tour: !!S.tour,
      look: S.look,
      lens: S.lens,
      hd: S.movie && S.offline === high,
      audio: S.movie ? $('reel').currentTime + S.offline.origin : music.currentTime,
      paused: S.movie ? $('reel').paused : music.paused,
    }),
  }
}
