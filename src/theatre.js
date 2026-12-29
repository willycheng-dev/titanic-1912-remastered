import { $, on, clock, shotSrc } from './base.js'
import { say } from './i18n.js'
import { shots } from './cuts.js'
import { theatre } from './cinema.js'
import { closeScore } from './score.js'
import plan from './tour.json'

const plates = __CINEMA_PLATES__
const hall = $('theatre')
const reel = $('theatreReel')
const tabs = [...$('bill').querySelectorAll('button[data-film]')]
const scenes = $('scenes')
const cinema = theatre(reel)
const marks = plan.map(([id, start, key, zh, en]) => {
  const b = document.createElement('button')
  const title = key ? say(zh, en) : shots[id].name
  b.innerHTML = '<img loading="lazy" alt=""><span></span><small></small>'
  b.firstElementChild.src = plates[key] || shotSrc(id)
  b.querySelector('span').textContent = title
  b.lastElementChild.textContent = clock(start)
  b.title = title
  b.onclick = () => cinema.seek(start + 3 / 60)
  scenes.append(b)
  return { start, b }
})
let here
function follow() {
  if (scenes.hidden || !hall.open) return
  const at = marks.findLast((m) => m.start <= reel.currentTime + 0.01)
  if (at === here || !at) return
  here?.b.removeAttribute('aria-current')
  here = at
  at.b.setAttribute('aria-current', 'true')
  scenes.scrollTo({ left: at.b.offsetLeft - (scenes.clientWidth - at.b.clientWidth) / 2,
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
}
function put(tab, play = true, at = 0) {
  if (!tab) return
  const kind = tab.dataset.film
  for (const t of tabs) t.setAttribute('aria-pressed', String(t === tab))
  scenes.hidden = kind !== 'tour'
  hall.classList.toggle('tall', scenes.hidden)
  $('master').href = tab.dataset.master
  reel.setAttribute('aria-label', tab.textContent)
  here?.b.removeAttribute('aria-current')
  here = null
  cinema.show(kind, play, at)
}
for (const t of tabs) t.onclick = () => {
  if (t.getAttribute('aria-pressed') !== 'true') put(t)
}
reel.ontimeupdate = follow
export function screen(kind, play = true, at = 0) {
  const tab = tabs.find((t) => t.dataset.film === kind) ?? tabs[0]
  if (!tab) return
  closeScore()
  if (!hall.open) hall.showModal()
  put(tab, play, at)
}
export function dismiss() {
  if (hall.open) hall.close()
}
on('theatreStart', () => screen('tour'))
on('trailerStart', () => screen('promo'))
hall.onclose = () => {
  if (hall.open) return
  cinema.close()
  if (location.hash.startsWith('#watch/')) history.replaceState({}, '', location.pathname + location.search)
}
