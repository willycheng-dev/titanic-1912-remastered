import { say } from './i18n.js'
import { sightline } from './sightline.js'
import { $, on, clock, S } from './base.js'
import { high } from './playback.js'
import { tail } from './explore.js'

export function announce(message, timeout = 3200) {
  clearTimeout(S.noticeTimer)
  const banner = $('notice')
  banner.textContent = message
  banner.hidden = false
  S.noticeTimer = setTimeout(() => {
    banner.hidden = true
  }, timeout)
}
export function closeLink() {
  $('manualLink').hidden = true
}
async function shareTime() {
  if (!S.active) return
  const route = S.free ? 'view' : S.offline === high ? 'hd' : 'film'
  const aim = S.free && !S.pending && !S.failed ? sightline(S.film) : ''
  const link =
    location.origin + location.pathname + '#' + route + '/' + Math.floor(S.t * 1000 + 1e-6) / 1000 +
    (S.free && tail() ? (aim || '/') + tail() : aim)
  try {
    await navigator.clipboard.writeText(link)
    if (S.active)
      announce(
        say(
          `已複製 ${clock(S.t)} 的${aim ? '視角' : S.free ? '探索' : '影片'}連結`,
          `${aim ? '3D viewpoint' : S.free ? '3D' : 'Film'} link copied at ${clock(S.t)}`
        )
      )
  } catch {
    if (!S.active) return
    $('manualLink').hidden = false
    const input = $('linkField')
    input.value = link
    input.focus()
    input.select()
  }
}
on('copyTime', shareTime)
on('closeLink', () => {
  closeLink()
  $('copyTime').focus()
})
