import { say } from './i18n.js'
import { shots, shotPose } from './cuts.js'
import { looks } from '../show/looks.js'
import { notes, sources } from './notes.js'
import { $, on, S } from './base.js'
import { announce } from './share.js'
import { open, paint, sceneTime, shotAt } from './playback.js'

const still = matchMedia('(prefers-reduced-motion: reduce)')
const dwell = 15000
const stops = Object.keys(notes).map(Number)
const places = [
  [1, say('船首', 'Bow')],
  [2, say('駕駛台', 'Bridge')],
  [4, say('艇甲板', 'Boat deck')],
  [5, say('散步甲板', 'Promenade')],
  [7, say('大樓梯', 'Staircase')],
  [16, say('套房', 'Suite')],
  [20, say('接待廳', 'Reception')],
  [11, say('交誼廳', 'Lounge')],
  [21, say('餐廳', 'Dining')],
  [24, say('咖啡廳', 'Café')],
  [27, say('船尾', 'Stern')],
  [29, say('冰山', 'Iceberg')],
  [34, say('斷裂', 'Break-up')],
  [43, say('海床', 'Seabed')],
]
const styles = [
  say('電影', 'Film'),
  say('藍圖', 'Blueprint'),
  say('銅版畫', 'Engraving'),
  say('默片', 'Silent'),
  say('彩色玻片', 'Autochrome'),
]
const glass = [0, 18, 28, 50, 85]

// A 36 × 20.25 mm gate gives each focal length its vertical field of view.
const field = (mm) => (mm ? (360 / Math.PI) * Math.atan(20.25 / (2 * mm)) : 0)
export function fit() {
  S.film.look = S.look
  S.film.field = field(S.lens)
}
export const tail = () => (S.look || S.lens ? '/' + looks[S.look] + (S.lens ? '-' + S.lens : '') : '')
export function readTail(value = '') {
  const [look, mm] = value.split('-')
  S.look = Math.max(0, looks.indexOf(look))
  S.lens = glass.includes(+mm) ? +mm : 0
}

const button = (label, act) => {
  const b = document.createElement('button')
  b.textContent = label
  b.onclick = act
  return b
}
const choose = (key, value) => () => {
  S[key] = value
  fit()
  paint()
  guide()
}
$('looks').append(...styles.map((name, i) => button(name, choose('look', i))))
$('lenses').append(...glass.map((mm) => button(mm ? String(mm) : say('自動', 'Auto'), choose('lens', mm))))
for (const [id, name] of places) {
  const b = button(name, () => open(shots[id].start, false, true))
  if (shots[id].key !== 'night') {
    const { at } = shotPose(shots[id], shots[id].start, 16 / 9)
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
    dot.setAttribute('cx', at[0])
    dot.setAttribute('cy', -at[2])
    dot.setAttribute('r', 2.6)
    $('marks').append(dot)
    b.onmouseenter = b.onfocus = () => dot.classList.add('lit')
    b.onmouseleave = b.onblur = () => dot.classList.remove('lit')
  }
  $('places').append(b)
}

let opened = matchMedia('(min-width: 900px) and (min-height: 600px)').matches
let shown
export function guide() {
  const free = S.active && S.free
  $('guide').hidden = !free || !opened
  $('guideBtn').setAttribute('aria-expanded', opened)
  if (!free) return
  const { id, key } = shotAt(S.t)
  const eye = key !== 'night' && !S.pending && S.film.pose?.pos
  $('eye').style.display = eye ? '' : 'none'
  if (eye) {
    $('eye').setAttribute('cx', Math.max(-4, Math.min(273, eye[0])))
    $('eye').setAttribute('cy', Math.max(-58, -eye[2]))
  }
  const state = [id, S.look, S.lens, !!S.tour].join()
  if (state === shown) return
  shown = state
  $('profile').style.display = key === 'night' ? 'none' : ''
  const press = (box, now) =>
    [...$(box).children].forEach((b, i) => b.setAttribute('aria-pressed', i === now))
  press('looks', S.look)
  press('lenses', glass.indexOf(S.lens))
  press('places', places.findIndex(([place]) => place === id))
  $('tour').textContent = S.tour ? say('停止導覽', 'Stop tour') : say('自動導覽', 'Guided tour')
  $('tour').setAttribute('aria-pressed', !!S.tour)
  const note = notes[id]
  $('fact').hidden = !note
  if (!note) return
  const [source, zh, en] = note
  $('fact').querySelector('h3').textContent = shots[id].name
  $('fact').querySelector('p').textContent = say(zh, en)
  const [title, url] = sources[source]
  Object.assign($('fact').querySelector('a'), { textContent: title, href: url })
}
on('guideBtn', () => {
  opened = !opened
  guide()
})

// The tour borrows each shot's own camera move and stretches it to reading
// speed. With reduced motion the camera holds still and only the stop changes.
function visit(i) {
  const shot = shots[stops[i]]
  let began
  S.hop = (now) => {
    began ??= now
    const u = Math.min(1, (now - began) / dwell)
    if (u === 1) {
      S.tour = null
      if (i + 1 < stops.length) setTimeout(() => S.active && S.free && visit(i + 1))
      else announce(say('導覽結束', 'End of the tour'))
      guide()
    }
    return shot.start + (still.matches ? 0 : u * (shot.end - shot.start - 0.05))
  }
  open(shot.start, false, true)
}
on('tour', () => {
  if (!S.tour) return visit(Math.max(0, stops.findIndex((id) => id >= shotAt(S.t).id)))
  S.tour = null
  guide()
})

// A postcard from the live scene, rendered again at print size.
async function photograph() {
  if (S.pending || S.failed) return
  const picture = S.film.still(sceneTime(S.t), S.film.software ? 1600 : S.film.hi ? 3840 : 2560)
  const { width, height } = picture
  const edge = Math.round(Math.min(width, height) * 0.045)
  const card = document.createElement('canvas')
  card.width = width + edge * 2
  card.height = height + edge * 3.4
  const c = card.getContext('2d')
  c.fillStyle = '#f3ead8'
  c.fillRect(0, 0, card.width, card.height)
  c.drawImage(picture, edge, edge)
  c.fillStyle = '#26313a'
  c.textBaseline = 'middle'
  const base = height + edge * 2.2
  c.font = `${edge * 0.82}px Georgia, 'Noto Serif TC', 'Songti TC', serif`
  c.fillText(shotAt(S.t).name, edge, base)
  c.textAlign = 'right'
  c.font = `${edge * 0.55}px Georgia, serif`
  c.fillText('R.M.S. TITANIC   1912', width + edge, base)
  const blob = await new Promise((done) => card.toBlob(done, 'image/jpeg', 0.94))
  if (!blob) return announce(say('這台裝置無法儲存照片', 'This device could not save the picture'))
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `titanic-1912-${String(shotAt(S.t).id).padStart(2, '0')}-${looks[S.look]}.jpg`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  announce(say(`已儲存 ${width} × ${height} 明信片`, `Postcard saved at ${width} × ${height}`))
}
on('photo', photograph)
