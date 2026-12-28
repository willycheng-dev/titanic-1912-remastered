import { $, on, clock, shotSrc, music } from './base.js'
import { shots } from './cuts.js'
import plan from './tour.json'

// The complete tour and the short film, both rendered in advance. One screen shows either.
const hall = $('theatre'),
  reel = $('theatreReel'),
  tabs = [...$('bill').children],
  scenes = $('scenes')
const marks = plan.map(([id, start]) => {
  const b = document.createElement('button')
  b.innerHTML = `<img loading="lazy" alt="" src="${shotSrc(id)}"><span>${shots[id].name}</span><small>${clock(start)}</small>`
  b.onclick = () => {
    reel.currentTime = start + 0.02
    reel.play().catch(() => {})
  }
  scenes.append(b)
  return { start, b }
})
let here
function follow() {
  if (scenes.hidden) return
  const at = marks.findLast((m) => m.start <= reel.currentTime + 0.05)
  if (at === here) return
  here?.b.removeAttribute('aria-current')
  here = at
  at.b.setAttribute('aria-current', 'true')
  // Only the strip moves, never the page behind it.
  scenes.scrollTo({ left: at.b.offsetLeft - (scenes.clientWidth - at.b.clientWidth) / 2, behavior: 'smooth' })
}
function put(tab) {
  for (const t of tabs) t.setAttribute('aria-pressed', String(t === tab))
  scenes.hidden = !tab.dataset.src.includes('tour')
  hall.classList.toggle('tall', scenes.hidden)
  reel.poster = tab.dataset.poster
  reel.src = tab.dataset.src
  if ($('master')) $('master').href = tab.dataset.master
  reel.play().catch(() => {})
}
for (const t of tabs) t.onclick = () => put(t)
reel.ontimeupdate = follow
on('theatreStart', () => {
  music.pause()
  hall.showModal()
  put(tabs[0])
})
hall.onclose = () => {
  reel.pause()
  reel.removeAttribute('src')
  reel.load()
}
