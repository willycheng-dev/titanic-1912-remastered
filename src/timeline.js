import { say } from './i18n.js'
import { sim } from './cuts.js'
import { roll as playlist, runtime, cut } from './picture.js'
import { disaster, reach, bed, fade } from '../show/descent.mjs'
import { $, line, num, clock, S } from './base.js'
import { high, shotAt, sceneTime } from './playback.js'
import { guide } from './explore.js'

const markers = [0, 500, 1000, 1500, 2000, 2500, 3000, 3500, 3800]
for (const m of markers) {
  const span = document.createElement('span')
  span.style.top = m / 38 + '%'
  span.textContent = m.toLocaleString('en-US')
  $('ticks').append(span)
}
let lastScene = '',
  lastClock = '',
  lastDepth = -1,
  lastZone = '',
  lastRatio = '',
  lastBoost = '',
  lastOpacity = -1
export function timeline() {
  guide()
  const s = shotAt(S.t)
  if (!S.dragging) line.value = S.t
  line.style.setProperty('--pct', (100 * S.t) / runtime(S.free) + '%')
  const text = clock(S.t),
    id =
      (S.free ? '3D · ' : '') +
      num(playlist(S.free).indexOf(cut(S.t, S.free)) + 1) +
      ' / ' +
      playlist(S.free).length
  const quality = $('quality')
  const hideQuality = !high || !S.movie || S.t < high.origin
  const selected = String(S.movie && S.offline === high)
  if (quality.hidden !== hideQuality) quality.hidden = hideQuality
  if (quality.getAttribute('aria-pressed') !== selected) quality.setAttribute('aria-pressed', selected)
  if (id !== lastScene) {
    $('title').querySelector('small').textContent = id
    $('title').querySelector('b').textContent = s.name
    lastScene = id
    lastClock = ''
  }
  if (lastClock !== text) {
    document.querySelector('time').textContent = text
    line.setAttribute('aria-valuetext', text + ' ' + s.name)
    lastClock = text
  }
  const gauge = $('gauge'),
    seaTime = sceneTime(S.t)
  if (gauge.hidden !== seaTime < 163.22) gauge.hidden = seaTime < 163.22
  if (!gauge.hidden) {
    const v = sim(seaTime),
      h = disaster(v)
    const depth = Math.min(bed, h.depth + reach(h.bow[2]))
    // Follow the projector clock in both directions, including a paused
    // seek. Finish on the same black frame as the photographic fade.
    const opacity = S.movie ? fade(seaTime, 163.22, 164.24) * (1 - fade(seaTime, 254.46, 255.97)) : 1
    if (opacity !== lastOpacity) {
      gauge.style.opacity = String(opacity)
      lastOpacity = opacity
    }
    const metres = Math.round(depth)
    if (lastDepth !== metres) {
      $('depth').textContent = metres.toLocaleString('en-US')
      lastDepth = metres
    }
    const ratio = ((100 * depth) / bed).toFixed(3) + '%'
    if (lastRatio !== ratio) {
      $('needle').style.top = $('bar').style.height = ratio
      lastRatio = ratio
    }
    const zone =
      depth >= 3799.99
        ? say('北大西洋海床', 'Atlantic seabed')
        : depth > 3690
          ? say('海床上方', 'Near the seabed')
          : depth > 1000
            ? say('午夜帶', 'Midnight zone')
            : depth > 200
              ? say('微光帶', 'Twilight zone')
              : say('透光帶', 'Sunlight zone')
    if (lastZone !== zone) {
      $('zone').textContent = zone
      lastZone = zone
    }
    const boost = seaTime >= 207 && seaTime < 231 ? 'visible' : 'hidden'
    if (boost !== lastBoost) {
      $('boost').style.visibility = boost
      lastBoost = boost
    }
  }
}
