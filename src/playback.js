import { say } from './i18n.js'
import { projector } from './reel.js'
import { featureHD } from './quality.js'
import { shots, clamp } from './cuts.js'
import { feature, length, runtime, cut, source, toFilm, neighbor } from './picture.js'
import { orbitable } from './sightline.js'
import { $, on, home, player, music, line, clock, S } from './base.js'
import { announce, closeLink } from './share.js'
import { printable } from './sketch.js'
import { track, scorePanel, closeScore } from './score.js'
import { timeline } from './timeline.js'
import { touch } from './input.js'
import { fit, guide } from './explore.js'
import { accompany } from './song.js'

const cameraURL = __CAMERA__
export const canvases = () => ({ day: $('day'), night: $('night') })
S.film = canvases()
let focusBefore
let epoch = 0,
  due = 0,
  frame = 0,
  dirty = false
let continuous = false,
  stall = false,
  watchdog,
  delay,
  triedLive = false
const events = {
  progress(label, n) {
    if (!S.active || !S.movie || !S.pending || S.needsTap) return
    clearTimeout(delay)
    status(label + ' · ' + n + '%')
    $('progress').hidden = false
    $('progress').value = n
  },
  recover() {
    if (!S.active || !S.movie) return
    S.pending = true
    wake()
    status(say('切換至完整預載', 'Switching to full preload'))
  },
  ready() {
    if (!S.active || !S.movie) return
    clearTimeout(delay)
    S.pending = false
    stall = false
    if (!S.needsTap) $('waiting').hidden = true
    syncUI()
    listen()
    if (!continuous || !S.playing) wake()
    paint()
  },
  blocked() {
    clearTimeout(delay)
    S.needsTap = true
    S.playing = false
    S.pending = false
    music.pause()
    syncUI()
    wake()
    status(say('點一下繼續播放', 'Tap to continue'), false, true)
  },
  error(e) {
    if (!S.active || !S.movie) return
    failure(e)
  },
}
const standard = projector($('reel'), events)
const finale = __HD__
export const high = finale ? projector($('reel'), events, finale) : null
// Reconsider the home-page default on rotation. Never restart an
// in-progress movie just because a device switched orientation.
const network = globalThis.navigator?.connection
const preferHD = () => !!(high?.canStream && !high.origin &&
  featureHD(innerWidth, innerHeight, devicePixelRatio, network))
S.homeHD = preferHD()
let chosen = false
export function preferred() {
  return S.homeHD && high ? high : standard
}
function setupQuality() {
  const button = $('resolution')
  button.hidden = !high || high.origin > 0
  button.setAttribute('aria-pressed', String(S.homeHD))
  const mb = Math.ceil(preferred().bytes / 1e6)
  $('megs').textContent = say('約 ' + mb + ' MB', '~' + mb + ' MB')
}
setupQuality()
function reconsider() {
  if (chosen || S.homeHD === preferHD()) return
  S.homeHD = preferHD()
  setupQuality()
}
addEventListener('resize', reconsider)
network?.addEventListener?.('change', reconsider)
on('resolution', () => {
  chosen = true
  S.homeHD = !S.homeHD
  setupQuality()
  preferred().warm()
})
let slow = false,
  slowAt = 0
S.offline = standard
let anchor = 0,
  anchorT = 0,
  wakeTimer
export const prevTime = () => neighbor(S.t, S.free, -1),
  nextTime = () => neighbor(S.t, S.free, 1),
  shotAt = (time) => shots[cut(time, S.free).id],
  sceneTime = (time) => (S.free ? time : source(time)),
  resumeAt = () => (S.free ? toFilm(S.t) : S.t)
export function backToMovie() {
  const start = resumeAt()
  open(start >= length - 0.02 ? 0 : start, true)
}
export const wake = () => {
  player.classList.remove('sleeping')
  clearTimeout(wakeTimer)
  if (S.playing && !S.free && !S.pending && !S.dragging && !stall && !slow)
    wakeTimer = setTimeout(() => {
      const focused = document.activeElement
      if (
        !S.active ||
        !S.playing ||
        S.free ||
        S.pending ||
        stall ||
        S.dragging ||
        !$('manualLink').hidden ||
        document.querySelector('dialog[open]')
      )
        return
      if (focused?.matches('button:focus-visible,input:focus-visible') && player.contains(focused))
        return
      player.classList.add('sleeping')
    }, 3100)
}
export const syncUI = () => {
  player.classList.toggle('cinema', S.movie)
  guide()
  $('free').setAttribute('aria-pressed', S.free)
  $('stylebox').hidden = S.free || !printable
  $('manual').hidden = !S.free
  $('walk').hidden = !S.free || ['ship', 'night'].includes(shotAt(S.t).key)
  $('playBtn').setAttribute('aria-label', S.playing ? say('暫停', 'Pause') : say('播放', 'Play'))
  $('playBtn')
    .querySelector('use')
    .setAttribute('href', S.playing ? '#pause' : '#play')
  $('mute').setAttribute('aria-pressed', !S.muted && !S.blocked)
  $('mute').title = S.muted || S.blocked ? say('開啟配樂', 'Unmute') : say('靜音', 'Mute')
  $('free').setAttribute(
    'aria-label',
    S.free ? say('回到影片', 'Return to film') : say('自由探索', 'Explore in 3D')
  )
  $('free').title = S.free ? say('回到影片', 'Return to film') : say('自由探索', 'Explore in 3D')
  $('free').querySelector('span').textContent = S.free ? say('放映', 'Film') : say('探索', 'Explore')
  $('mute').setAttribute('aria-label', $('mute').title)
  $('rate').setAttribute('aria-label', say(`播放速度 ${S.speed} 倍`, `Playback speed ${S.speed}×`))
  $('controlsHelp').textContent = matchMedia('(pointer: coarse)').matches
    ? say('拖曳轉向 · 雙指縮放', 'Drag to look · Pinch to zoom')
    : say('拖曳轉向 · 滾輪縮放', 'Drag to look · Scroll to zoom') +
      ($('walk').hidden ? '' : say(' · WASD 移動', ' · WASD to move'))
  const label = S.heroListen
    ? say('暫停配樂', 'Pause score')
    : S.scoreAt > 0 && S.scoreAt < length
      ? say('繼續試聽', 'Resume')
      : say('配樂', 'Music')
  $('listen').querySelector('span').textContent = label
  $('listen').title = label
  $('listen').setAttribute('aria-label', label)
  $('listen').setAttribute('aria-expanded', !scorePanel.hidden)
  $('listen').setAttribute('aria-pressed', S.heroListen)
  $('listen')
    .querySelector('use')
    .setAttribute('href', S.heroListen ? '#pause' : '#sound')
  $('scorePlay').setAttribute(
    'aria-label',
    S.heroListen ? say('暫停配樂', 'Pause score') : say('播放配樂', 'Play score')
  )
  $('scorePlay')
    .querySelector('use')
    .setAttribute('href', S.heroListen ? '#pause' : '#play')
}
export function listen() {
  try {
    syncAudio()
  } catch (e) {
    console.warn(e)
    S.blocked = true
    syncUI()
  }
}
function syncAudio() {
  accompany(stall)
  if (S.movie && S.active) {
    music.pause()
    return
  }
  if (!S.heroListen && (!S.active || !S.playing || S.muted || S.pending || S.dragging || stall)) {
    music.pause()
    return
  }
  if (!music.src) music.src = track
  music.playbackRate = S.heroListen ? 1 : S.speed
  if (!S.heroListen && (music.paused || Math.abs(S.t - music.currentTime) > 0.38))
    music.currentTime = S.t
  if (music.paused) {
    const id = ++S.sourceAttempt
    music
      .play()
      .then(() => {
        if (id === S.sourceAttempt) {
          S.blocked = false
          syncUI()
        }
      })
      .catch((e) => {
        if (e.name === 'AbortError' || id !== S.sourceAttempt) return
        if (S.heroListen) {
          S.heroListen = false
          $('scoreInfo').textContent = say('請按播放鍵繼續試聽', 'Press play to listen')
        } else S.blocked = true
        syncUI()
      })
  }
}
export function stamp() {
  if (S.movie && S.active) S.offline.sync(S.playing, S.speed, S.muted || S.song)
  anchorT = S.t
  anchor = performance.now()
  syncUI()
  listen()
  wake()
  paint()
}
export function paint() {
  dirty = true
  if (!frame && S.active) frame = requestAnimationFrame(tick)
}
export const keys = new Set()
let prev = 0
function tick(now) {
  frame = 0
  if (!S.active || S.pending || S.dragging || S.failed) return
  if (S.movie) {
    if (S.playing) {
      let update
      try {
        update = S.offline.read(now)
      } catch (e) {
        failure(e)
        return
      }
      if (!S.active || S.pending || S.failed) return
      if (update) {
        S.t = update.time
        accompany(stall)
        if (update.end) {
          S.playing = false
          stall = false
          $('waiting').hidden = true
          music.pause()
          accompany()
          syncUI()
          wake()
          timeline()
          return
        }
        if (!!update.stall !== stall) {
          stall = !!update.stall
          if (stall)
            status(
              say('正在緩衝 · 已下載 ', 'Buffering · ') + Math.floor(S.offline.progress * 100) + '%'
            )
          else $('waiting').hidden = true
          listen()
          wake()
        }
      }
      frame = requestAnimationFrame(tick)
    }
    if (!S.playing || now - prev > 65) {
      timeline()
      prev = now
    }
    return
  }
  const delta = clamp((now - prev) / 1000, 0, 0.08)
  prev = now
  if (S.playing) {
    if (delta > 0.055 && now - slowAt > 700) {
      slowAt = now
      S.film.detail = Math.max(0.57, S.film.detail * 0.86)
    }
    const elapsed = anchorT + (S.speed * Math.max(0, now - anchor)) / 1000
    S.t = clamp(
      !music.paused &&
        !music.seeking &&
        !S.blocked &&
        !S.muted &&
        music.readyState >= 2 &&
        Math.abs(music.currentTime - elapsed) < 0.55 &&
        music.currentTime >= anchorT - 0.1
        ? music.currentTime
        : elapsed,
      0,
      length
    )
    if (shotAt(S.t) !== S.film.s) {
      triedLive = false
      open(S.t, true, false, true)
      return
    }
    if (S.t >= length - 0.015) {
      S.t = length
      S.playing = false
      listen()
      syncUI()
      wake()
    }
    const here = cut(S.t),
      next = feature[here.index + 1]
    if (here.end - S.t < 3 && next && due !== next.id) {
      due = next.id
      S.film.ready(shots[due]).catch(() => {})
    }
    dirty = true
  }
  if (S.free && (keys.size || S.walking)) {
    const ahead = S.walking + keys.has('w') - keys.has('s'),
      side = keys.has('d') - keys.has('a')
    if (S.film.s.key === 'ship' || S.film.s.key === 'night') {
      S.film.x += side * delta
      S.film.z = clamp(S.film.z - ahead * delta, 0.42, 2)
    } else {
      const co = Math.cos(S.film.yaw),
        si = Math.sin(S.film.yaw)
      S.film.travel(
        (ahead * co + side * si) * 1.32 * delta,
        (ahead * si - side * co) * 1.32 * delta,
        delta * (keys.has('e') - keys.has('q'))
      )
    }
    dirty = true
  }
  if (S.free && S.tour) {
    S.t = S.tour(now)
    dirty = true
  }
  if (dirty) {
    try {
      S.film.draw(sceneTime(S.t))
    } catch (e) {
      problem(e)
      return
    }
    timeline()
    dirty = false
  }
  if (S.playing || (S.free && (keys.size || S.walking || S.tour))) frame = requestAnimationFrame(tick)
}
function status(text, busy = true, retry = false) {
  const box = $('waiting')
  $('progress').hidden = true
  box.hidden = false
  box.querySelector('span').textContent = text
  box.querySelector('.spin').hidden = !busy
  $('fallback').hidden = S.movie || retry
  $('retry').hidden = !retry
  $('retry').textContent = S.failed ? say('重新連線', 'Retry') : say('繼續播放', 'Continue')
}
function failure(e) {
  if (S.movie && S.offline === high) {
    // Either transport may fail on a browser without Level 4.1 support.
    // Resume at the same absolute frame on the ordinary reel, once.
    S.wantHD = false
    open(S.t, S.playing)
    announce(
      e?.bandwidth
        ? say(
            '為了讓影片順暢播放，已切回一般畫質。',
            'Continuing in standard quality for smoother playback.'
          )
        : say(
            '高畫質播放中斷，已從原處切回一般畫質。',
            'HD was interrupted. Continuing here in standard quality.'
          )
    )
    return
  }
  console.warn(e)
  S.cause = String(e?.message || e)
  ++epoch
  clearTimeout(delay)
  clearTimeout(watchdog)
  S.offline.stop()
  music.pause()
  S.failed = true
  S.playing = S.free = S.pending = false
  accompany()
  status(
    e?.network
      ? say('影片下載中斷，已保留進度', 'Download interrupted. Progress saved.')
      : say('播放未能開始，請重試', 'Could not start playback. Please retry.'),
    false,
    true
  )
  syncUI()
  wake()
}
export function problem(e) {
  if (!S.active || S.movie) return
  S.cause = String(e?.message || e)
  S.film.ticket = Symbol()
  if (triedLive) return failure(e)
  const wasFree = S.free
  open(resumeAt(), S.playing || wasFree, false, false)
  if (wasFree)
    announce(
      /WebGL|context|圖形/i.test(S.cause)
        ? say(
            '裝置暫時無法顯示 3D，已切回電影播放。',
            '3D is unavailable on this device. Resuming the film.'
          )
        : say(
            '3D 場景尚未載入，已切回電影播放。',
            'The 3D scene could not load. Continuing in the film.'
          ),
      5500
    )
}
function unlock() {
  if (S.muted || !music.paused) return
  if (!music.src) music.src = track
  const task = music.play()
  music.pause()
  task?.catch(() => {})
}
export async function open(at, run = true, explore = false, roll = false, live = false, lens = null) {
  closeScore(true)
  const entering = !S.active
  if (entering) focusBefore = document.activeElement
  clearTimeout(watchdog)
  clearTimeout(delay)
  closeLink()
  touch.clear()
  const id = ++epoch
  continuous = !!(roll && run && S.movie && !live)
  S.needsTap = false
  if (!roll) {
    triedLive = false
    S.blocked = false
  }
  S.active = true
  home.hidden = true
  player.hidden = false
  if (entering) player.focus({ preventScroll: true })
  if (!entering && S.free && $('manual').contains(document.activeElement) && !explore)
    $('playBtn').focus({ preventScroll: true })
  if (location.hash.startsWith('#score'))
    history.replaceState({}, '', location.pathname + location.search)
  S.heroListen = false
  S.failed = stall = slow = false
  S.pending = true
  S.playing = run
  S.free = explore
  S.tour = explore ? S.hop : null
  S.hop = null
  S.movie = !explore && !live
  const limit = runtime(S.free)
  S.t = clamp(at, 0, limit)
  line.max = limit
  const scale = S.free ? say('3D 探索時間軸', '3D exploration time') : say('播放時間', 'Film time')
  line.setAttribute('aria-label', scale)
  const endLabel = document.querySelector('.duration')
  endLabel.textContent = ' / ' + clock(limit) + (S.free ? ' · 3D' : '')
  endLabel.title = scale
  if (!high || S.t < high.origin) S.wantHD = false
  const nextReel = S.wantHD && high ? high : standard
  if (S.offline !== nextReel) {
    S.offline.stop()
    S.offline = nextReel
  }
  const s = shotAt(S.t)
  keys.clear()
  S.walking = 0
  S.film.ticket = Symbol()
  $('hint').hidden = true
  $('waiting').hidden = true
  music.pause()
  const audioReady = accompany(false, run)
  if (!continuous) wake()
  timeline()
  syncUI()
  delay = setTimeout(() => {
    if (id !== epoch || !S.pending) return
    music.pause()
    wake()
    continuous = false
    status((S.movie ? say('緩衝影片 · ', 'Buffering · ') : say('載入 3D · ', 'Loading 3D · ')) + s.name)
  }, 340)
  if (S.movie) {
    if (!roll) {
      prev = 0
      clearTimeout(wakeTimer)
    }
    S.film.day.hidden = S.film.night.hidden = true
    $('veil').hidden = false
    if (audioReady) {
      S.offline.warm(S.t)
      await audioReady
      if (id !== epoch) return
    }
    return S.offline.open(S.t, S.playing, S.speed, S.muted || S.song, $('complete').checked)
  }
  S.offline.stop()
  $('veil').hidden = true
  watchdog = setTimeout(() => {
    if (epoch === id && S.pending) problem(say('模型載入逾時', '3D loading timed out'))
  }, 32000)
  try {
    if (!S.film.enter) {
      const { Cinema } = await import(cameraURL)
      if (id !== epoch) return
      S.film = new Cinema($('day'), $('night'), () => {
        if (S.active && !S.movie && !S.pending) paint()
      })
    }
    if (!(await S.film.enter(s)) || id !== epoch) return
    if (explore && lens && orbitable(s)) Object.assign(S.film, lens)
    fit()
    S.film.draw(sceneTime(S.t))
    if (id !== epoch) return
    slow = S.film.software
    $('waiting').hidden = true
    S.pending = false
    anchor = performance.now()
    anchorT = S.t
    prev = anchor
    wake()
    syncUI()
    listen()
    timeline()
    if ((S.playing || keys.size || S.walking || S.tour) && !frame) frame = requestAnimationFrame(tick)
  } catch (e) {
    if (id === epoch) problem(e)
  } finally {
    if (id === epoch) {
      clearTimeout(delay)
      clearTimeout(watchdog)
    }
  }
}
export function stop(keepHash = false) {
  clearTimeout(delay)
  clearTimeout(watchdog)
  S.offline.stop()
  S.offline = standard
  S.wantHD = false
  ++epoch
  S.active = S.playing = S.pending = S.dragging = S.free = S.failed = false
  S.drawn = false
  keys.clear()
  music.pause()
  accompany()
  S.film.ticket = Symbol()
  player.hidden = true
  home.hidden = false
  clearTimeout(wakeTimer)
  clearTimeout(S.noticeTimer)
  $('notice').hidden = true
  closeLink()
  touch.clear()
  if (!keepHash && location.hash) history.replaceState({}, '', location.pathname + location.search)
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
  const fallback = focusBefore?.closest('button,a,input')
  if (fallback && home.contains(fallback) && !fallback.closest('[hidden]'))
    fallback.focus({ preventScroll: true })
  else $('start').focus({ preventScroll: true })
  syncUI()
}
export function toggle() {
  if (S.failed) return open(S.t)
  if (!S.movie && !S.playing)
    try {
      unlock()
    } catch {
      S.blocked = true
    }
  if (S.free) return backToMovie()
  if (S.t >= length - 0.02) return open(0)
  S.needsTap = false
  if (!S.pending) {
    $('waiting').hidden = true
    stall = false
  }
  S.playing = !S.playing
  stamp()
}
export function manual() {
  if (S.pending || S.failed || S.free) return
  open(source(S.t), false, true)
}
on('quality', () => {
  if (!high || !S.movie || S.t < high.origin || S.dragging) return
  S.wantHD = S.offline !== high
  open(S.t, S.playing)
})
