import { say } from './i18n.js'
import { clamp } from './cuts.js'
import { ocean } from './picture.js'
import { $, on, home, S } from './base.js'
import { printer } from './print.js'

// Looks for the film and the home page. S.reel is -1 for the mix, otherwise an
// index into show/looks.js.
const reel = $('reel')
export const printable = !!reel.requestVideoFrameCallback
const names = [
  [-1, say('混合', 'Mix')],
  [0, say('原片', 'Film')],
  [1, say('藍圖', 'Blueprint')],
  [2, say('銅版畫', 'Engraving')],
  [3, say('默片', 'Silent')],
  [4, say('彩色玻片', 'Autochrome')],
]
// Film time, look, and how long the seam takes to cross the picture.
const mix = [
  [0, 1, 0],
  [2.6, 0, 2],
  [19.42, 2, 1.1],
  [26.42, 0, 1.1],
  [32.25, 3, 1.1],
  [40, 0, 1.1],
  [48, 4, 1.1],
  [58.22, 3, 1.1],
  [65.95833333, 0, 1.1],
  [97.95833333, 1, 1.1],
  [105.95833333, 0, 1.1],
]
export function lookAt(t, choice = S.reel, drawn = S.drawn) {
  if (choice >= 0) return { style: choice }
  let i = mix.length - 1
  while (i && mix[i][0] > t) i--
  if (drawn && i < 2) return { style: 0 }
  const [from, next, span] = mix[i]
  const u = span ? clamp((t - from) / span) : 1
  if (u === 1) return { style: next }
  return { style: mix[i - 1][1], next, seam: u * u * (3 - 2 * u) }
}

let print
function develop() {
  reel.requestVideoFrameCallback(develop)
  plate()
}
function plate() {
  if (!S.active || !S.movie || !reel.videoWidth) return
  const t = reel.currentTime
  const look = lookAt(t)
  const canvas = $('print')
  if (!look.style && !look.next) return (canvas.hidden = true)
  try {
    print ??= printer(canvas)
    const longest = Math.max(innerWidth, innerHeight) * devicePixelRatio
    canvas.hidden = !print?.(reel, { ...look, time: t, dark: t >= ocean ? 1 : 0, longest })
  } catch (e) {
    console.warn(e)
    canvas.hidden = true
    print = () => false
  }
}
$('print').addEventListener('webglcontextlost', () => {
  $('print').hidden = true
  print = () => false
})

const cover = $('cover'),
  sketch = $('sketch'),
  divide = $('divide')
let etch, sweep
function cut(value) {
  divide.value = value
  // The thumb is 44 px wide and stops at the edges of its track.
  sketch.style.setProperty('--cut', `calc(22px + (100% - 44px) * ${value / 100})`)
  sketch.style.visibility = value < 0.5 ? 'hidden' : ''
}
function slide(to) {
  cancelAnimationFrame(sweep)
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return cut(to)
  const from = +divide.value
  let began
  const step = (now) => {
    began ??= now
    const u = Math.min(1, (now - began) / 1500)
    cut(from + (to - from) * u * u * (3 - 2 * u))
    if (u < 1) sweep = requestAnimationFrame(step)
  }
  sweep = requestAnimationFrame(step)
}
const rest = () => (S.reel > 0 ? 100 : S.reel < 0 ? (innerWidth < innerHeight ? 50 : innerHeight < 500 ? 74 : 63) : 0)
// The home picture shows the chosen look, or a half-drawn ship for the mix.
function pose() {
  // A cached responsive image can be both complete on boot and emit load.
  // Until a look is actually chosen, do not allocate WebGL or reveal a
  // half-empty comparison canvas on reload or device rotation.
  if (!S.reel) {
    if (sweep !== undefined) cancelAnimationFrame(sweep)
    sketch.hidden = divide.hidden = true
    return
  }
  if (!cover.naturalWidth) return
  const style = S.reel > 0 ? S.reel : 1
  try {
    etch ??= printer(sketch)
    if (!etch?.(cover, { style, still: 1 })) return
  } catch (e) {
    console.warn(e)
    etch = () => false
    return
  }
  sketch.style.objectPosition = getComputedStyle(cover).objectPosition
  sketch.hidden = divide.hidden = false
  slide(rest())
}
divide.oninput = () => {
  cancelAnimationFrame(sweep)
  cut(+divide.value)
}

const rows = [$('styles').lastElementChild, $('styleList')]
function choose(value) {
  S.reel = value
  S.look = Math.max(0, value)
  $('styleList').hidden = true
  mark()
  plate()
  if (!S.active) pose()
}
export function restyle() {
  if (!printable) return
  const i = names.findIndex(([value]) => value === S.reel)
  choose(names[(i + 1) % names.length][0])
}
function mark() {
  for (const row of rows)
    names.forEach(([value], i) => row.children[i].setAttribute('aria-pressed', value === S.reel))
  const name = names.find(([value]) => value === S.reel)[1]
  $('styleBtn').querySelector('span').textContent = name
  $('styleBtn').setAttribute('aria-label', say('畫風：', 'Look: ') + name)
  $('styleBtn').setAttribute('aria-expanded', !$('styleList').hidden)
}
if (printable) {
  S.reel = 0
  for (const row of rows)
    for (const [value, name] of names) {
      const b = document.createElement('button')
      b.textContent = name
      b.onclick = () => choose(value)
      row.append(b)
    }
  $('styles').hidden = false
  mark()
  develop()
  if (cover.complete) pose()
  cover.addEventListener('load', pose)
}
on('styleBtn', () => {
  $('styleList').hidden = !$('styleList').hidden
  mark()
})
