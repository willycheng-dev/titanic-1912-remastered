import { say } from './i18n.js'
import { roll as playlist, cut } from './picture.js'
import { $, on, num, clock, shotSrc, S } from './base.js'
import { high, stamp, open } from './playback.js'

function pick(i) {
  const exploring = S.active && S.free
  S.resumeMenu = false
  if ($('list').open) $('list').close()
  const selected = playlist(exploring).find((s) => s.id === i)
  if (selected) open(selected.start, !exploring, exploring)
}
let listed
function populate(exploring) {
  if (listed === exploring) return
  listed = exploring
  $('chapters').replaceChildren()
  for (const s of playlist(exploring)) {
    const b = document.createElement('button')
    b.innerHTML =
      '<img loading="lazy" alt="" src="' +
      shotSrc(s.id) +
      '"><span>' +
      s.name +
      '</span><small>' +
      clock(s.start) +
      '</small>'
    b.onclick = () => {
      if (!S.active) S.wantHD = S.homeHD
      pick(s.id)
    }
    $('chapters').appendChild(b)
  }
}
populate(false)
for (const [id, title] of [
  [1, say('船首與甲板', 'Bow & decks')],
  [7, say('頭等大樓梯', 'Staircase')],
  [16, say('頭等套房', 'First class')],
  [21, say('頭等餐廳', 'Dining')],
  [29, say('冰海之夜', 'Iceberg')],
  [37, say('深海沉降', 'Descent')],
]) {
  const b = document.createElement('button')
  b.className = 'card'
  b.innerHTML =
    '<img alt="" src="' +
    shotSrc(id) +
    '"><strong><em>' +
    num($('highlights').childElementCount + 1) +
    '</em>' +
    title +
    '</strong>'
  const playHD = !!high && (id === 29 || id === 37 || (id === 1 && !high.origin))
  if (playHD) {
    b.insertAdjacentHTML('beforeend', '<span class="definition" aria-hidden="true">HD</span>')
    b.setAttribute('aria-label', title + say('，以高畫質播放', ', play in HD'))
  }
  b.onclick = () => {
    S.wantHD = playHD || S.homeHD
    pick(id === 1 ? 0 : id)
  }
  $('highlights').appendChild(b)
}
function menu() {
  S.resumeMenu = S.active && S.playing && !S.failed
  if (S.active) {
    S.playing = false
    stamp()
  }
  $('chapterLabel').textContent =
    S.active && S.free ? say('選擇探索地點', 'Explore a location') : say('航程章節', 'Chapters')
  const l = $('list')
  populate(S.active && S.free)
  l.showModal()
  for (const [i, b] of Array.from($('chapters').children).entries()) {
    const here = i === (S.active ? playlist(S.free).indexOf(cut(S.t, S.free)) : 0)
    b.classList.toggle('here', here)
    b.setAttribute('aria-current', here ? 'true' : 'false')
  }
  l.querySelector('.here').scrollIntoView?.({ block: 'center' })
}
$('list').addEventListener('close', () => {
  if (S.resumeMenu && S.active && S.movie && !S.failed && !S.needsTap) {
    S.playing = true
    stamp()
  }
  S.resumeMenu = false
})
on('all', menu)
on('openList', menu)
