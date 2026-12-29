import { theatre } from './cinema.js'

const reel = document.getElementById('theatreReel')
const player = theatre(reel)
player.show('promo', false)
const b = document.getElementById('share')
const url = location.href.split(/[?#]/)[0]
b.onclick = async () => {
  try {
    if (navigator.share) await navigator.share({ title: document.title, url })
    else {
      await navigator.clipboard.writeText(url)
      b.textContent = '已複製連結'
      setTimeout(() => (b.textContent = '分享'), 2000)
    }
  } catch (e) {
    if (e.name !== 'AbortError') prompt('複製這個連結', url)
  }
}
