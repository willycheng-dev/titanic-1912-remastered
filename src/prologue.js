import { $, on, S } from './base.js'
import { open, preferred } from './playback.js'

// Twelve drawn seconds that end on the film's own first frame.
const sheet = $('prologue'),
  reel = $('prologueReel')
function begin() {
  $('notes').close()
  sheet.showModal()
  reel.currentTime = 0
  reel.muted = S.muted
  preferred().warm(0)
  reel.play().catch(() => leave(true))
}
function leave(film) {
  reel.pause()
  if (film) {
    S.wantHD = S.homeHD
    open(0)
  }
  sheet.close()
}
on('prologueStart', begin)
on('prologueNote', begin)
on('prologueSkip', () => leave(true))
reel.onended = () => leave(true)
reel.onerror = () => sheet.open && leave(true)
sheet.oncancel = () => leave(false)
