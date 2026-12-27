import { clamp } from './cuts.js'
import { runtime } from './picture.js'
import { $, player, music, line, clock, S } from './base.js'
import { closeLink } from './share.js'
import { toggleScore } from './score.js'
import { shotAt, wake, stamp, paint, keys, open, stop, toggle, manual } from './playback.js'
import { timeline } from './timeline.js'
import { accompany } from './song.js'
import { restyle } from './sketch.js'

function hint(value) {
  const h = $('hint')
  h.textContent = clock(value) + ' · ' + shotAt(value).name
  h.hidden = false
  h.style.left = 'clamp(84px,' + (100 * value) / runtime(S.free) + '%,calc(100% - 84px))'
}
let scrubId, walkId, walkOrigin
line.addEventListener('pointerdown', (e) => {
  if (S.dragging) return
  scrubId = e.pointerId
  if (S.movie) S.offline.sync(false, S.speed)
  S.dragging = true
  S.seekPlay = S.playing
  music.pause()
  accompany()
  wake()
})
line.oninput = () => {
  S.t = Number(line.value)
  timeline()
  hint(S.t)
  if (!S.dragging) open(S.t, S.playing, S.free)
}
line.addEventListener('pointermove', (e) => {
  if (S.dragging) return
  const r = line.getBoundingClientRect()
  if (r.width > 0) hint(runtime(S.free) * clamp((e.clientX - r.left) / r.width))
})
line.addEventListener('pointerleave', () => {
  if (!S.dragging) $('hint').hidden = true
})
const release = (e) => {
  if (S.dragging && (!e || e.pointerId === scrubId)) {
    S.dragging = false
    $('hint').hidden = true
    open(Number(line.value), S.seekPlay, S.free)
  }
  if (!e || e.pointerId === walkId) {
    S.walking = 0
    walkId = null
  }
}
addEventListener('pointerup', release)
addEventListener('pointercancel', release)
export const stage = $('stage'),
  touch = new Map()
stage.addEventListener('pointerdown', (e) => {
  wake()
  if (S.movie || S.pending || touch.size >= 2) return
  stage.setPointerCapture(e.pointerId)
  touch.set(e.pointerId, [e.clientX, e.clientY])
  S.moved = false
})
stage.addEventListener('pointermove', (e) => {
  const a = touch.get(e.pointerId)
  if (!a || S.movie || S.pending) return
  const b = [e.clientX, e.clientY],
    dx = b[0] - a[0],
    dy = b[1] - a[1]
  if (!S.moved && Math.hypot(dx, dy) < 3) return
  S.moved = true
  touch.set(e.pointerId, b)
  if (touch.size === 2) {
    const q = [...touch.values()].find((x) => x !== b),
      gap = (p) => Math.hypot(p[0] - q[0], p[1] - q[1])
    S.film.z = clamp((S.film.z * gap(a)) / Math.max(1, gap(b)), 0.36, 2)
  } else {
    const orbit = S.film.s.key === 'ship'
    const factor = 1.52 / Math.min(innerWidth, innerHeight)
    S.film.x -= dx * factor
    S.film.y = clamp(S.film.y + (orbit ? 1 : -1) * dy * factor, -1.37, 1.37)
  }
  paint()
})
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
  stage.addEventListener(name, (e) => {
    touch.delete(e.pointerId)
    wake()
  })
stage.onwheel = (e) => {
  if (S.movie || S.pending) return
  e.preventDefault()
  manual()
  S.film.z = clamp(S.film.z * Math.exp(0.001 * e.deltaY), 0.36, 2)
  paint()
}
$('walk').addEventListener('pointerdown', (e) => {
  if (S.pending || !S.free || S.walking) return
  $('walk').setPointerCapture(e.pointerId)
  walkId = e.pointerId
  walkOrigin = e.clientY
  S.walking = 1
  paint()
})
$('walk').addEventListener('pointermove', (e) => {
  if (S.walking && walkId === e.pointerId) S.walking = e.clientY > walkOrigin + 18 ? -1 : 1
})
player.addEventListener('pointermove', wake)
player.addEventListener('pointerdown', wake)
player.addEventListener('focusin', wake)
$('walk').addEventListener('lostpointercapture', () => {
  S.walking = 0
})
addEventListener('keydown', (e) => {
  if (!S.active || document.querySelector('dialog[open]')) return
  const k = e.key.toLowerCase()
  if (k === 'escape') {
    if (!$('manualLink').hidden) {
      closeLink()
      $('copyTime').focus()
      return
    }
    stop()
    return
  }
  if (e.target === $('linkField') || e.metaKey || e.altKey || e.ctrlKey) return
  if (k === ' ' && !e.target.closest('button')) {
    e.preventDefault()
    toggle()
  }
  if (e.target === line) return
  if (k === 'l' && !S.free) restyle()
  if (S.free && k.startsWith('arrow')) {
    e.preventDefault()
    keys.add({ arrowup: 'w', arrowleft: 'a', arrowright: 'd', arrowdown: 's' }[k])
    paint()
  } else if (k === 'arrowright' || k === 'arrowleft') {
    e.preventDefault()
    open(S.t + (k === 'arrowright' ? 5 : -5), S.playing)
  }
  if (k.length === 1 && 'wasdeq'.includes(k) && !S.pending) {
    manual()
    keys.add(k)
    paint()
  }
})
addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase()
  keys.delete({ arrowup: 'w', arrowleft: 'a', arrowright: 'd', arrowdown: 's' }[k] || k)
})
addEventListener('blur', () => {
  keys.clear()
  touch.clear()
  S.walking = 0
  if (S.dragging) release()
})
addEventListener('resize', paint)
line.addEventListener('change', () => {
  $('hint').hidden = true
})
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return
  S.resumeMenu = false
  if (S.active) {
    S.playing = S.seekPlay = false
    keys.clear()
    touch.clear()
    S.walking = 0
    stamp()
  }
  if (S.heroListen) toggleScore()
})
