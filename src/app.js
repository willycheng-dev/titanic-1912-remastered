import { say } from './i18n.js'
import { projector } from './reel.js'
const cameraURL = __CAMERA__
import { shots, sim, clamp } from './cuts.js'
import { feature, length, ocean, roll as playlist, runtime, cut, source, moment, toFilm, neighbor } from './picture.js'
import { disaster, reach, bed, fade } from '../show/descent.mjs'
import { sightline, readSightline, orbitable } from './sightline.js'
import { english } from './i18n.js'
import shotNames from './copy/shots.en.json'
if (english) for (const shot of shots) shot.name = shotNames[shot.id]
const $ = (id) => document.getElementById(id),
  on = (id, fn) => ($(id).onclick = fn)
const canvases = () => ({ day: $('day'), night: $('night') })
let film = canvases()
let noticeTimer,
  focusBefore,
  resumeMenu = false
function announce(message, timeout = 3200) {
  clearTimeout(noticeTimer)
  const banner = $('notice')
  banner.textContent = message
  banner.hidden = false
  noticeTimer = setTimeout(() => {
    banner.hidden = true
  }, timeout)
}
function closeLink() {
  $('manualLink').hidden = true
}
async function shareTime() {
  if (!active) return
  const route = free ? 'view' : offline === high ? 'hd' : 'film'
  const aim = free && !pending && !failed ? sightline(film) : ''
  const link =
    location.origin + location.pathname + '#' + route + '/' + Math.floor(t * 1000 + 1e-6) / 1000 + aim
  try {
    await navigator.clipboard.writeText(link)
    if (active)
      announce(
        say(
          `已複製 ${clock(t)} 的${aim ? '視角' : free ? '探索' : '影片'}連結`,
          `${aim ? '3D viewpoint' : free ? '3D' : 'Film'} link copied at ${clock(t)}`
        )
      )
  } catch {
    if (!active) return
    $('manualLink').hidden = false
    const input = $('linkField')
    input.value = link
    input.focus()
    input.select()
  }
}
const home = $('home'),
  player = $('player'),
  music = $('music'),
  line = $('time')
const num = (x) => String(x).padStart(2, '0'),
  clock = (t) => num(Math.floor(t / 60)) + ':' + num(Math.floor(t % 60))
const previews = __STILLS__
const shotSrc = (i) => 'stills/' + num(i) + '.jpg?v=' + previews[i]
let active = false,
  t = 0,
  playing = false,
  free = false,
  pending = false,
  speed = 1,
  muted = false,
  epoch = 0,
  due = 0,
  frame = 0,
  dirty = false,
  failed = false
let movie = true,
  continuous = false,
  needsTap = false,
  stall = false,
  watchdog,
  delay,
  cause = '',
  triedLive = false
const events = {
  progress(label, n) {
    if (!active || !movie || !pending || needsTap) return
    clearTimeout(delay)
    status(label + ' · ' + n + '%')
    $('progress').hidden = false
    $('progress').value = n
  },
  recover() {
    if (!active || !movie) return
    pending = true
    wake()
    status(say('切換至完整預載', 'Switching to full preload'))
  },
  ready() {
    if (!active || !movie) return
    clearTimeout(delay)
    pending = false
    stall = false
    if (!needsTap) $('waiting').hidden = true
    syncUI()
    listen()
    if (!continuous || !playing) wake()
    paint()
  },
  blocked() {
    clearTimeout(delay)
    needsTap = true
    playing = false
    pending = false
    music.pause()
    syncUI()
    wake()
    status(say('點一下繼續播放', 'Tap to continue'), false, true)
  },
  error(e) {
    if (!active || !movie) return
    failure(e)
  },
}
const standard = projector($('reel'), events)
const finale = __HD__
const high = finale ? projector($('reel'), events, finale) : null
// Prefer full HD on larger, connected displays, keeping metered devices
// and older players on the leaner stream. A manual choice always wins.
const network = globalThis.navigator?.connection
let homeHD = !!(
  high?.canStream && !high.origin && innerWidth >= 900 &&
  !network?.saveData && !/2g|3g/.test(network?.effectiveType || '') &&
  (!network?.downlink || network.downlink >= 5.5)
)
function preferred() {
  return homeHD && high ? high : standard
}
function setupQuality() {
  const button = $('resolution')
  button.hidden = !high || high.origin > 0
  button.setAttribute('aria-pressed', String(homeHD))
  const mb = Math.ceil(preferred().bytes / 1e6)
  $('megs').textContent = say('約 ' + mb + ' MB', '~' + mb + ' MB')
}
setupQuality()
on('resolution', () => {
  homeHD = !homeHD
  setupQuality()
  preferred().warm()
})
let offline = standard,
  wantHD = false,
  slow = false,
  slowAt = 0
let heroListen = false,
  anchor = 0,
  anchorT = 0,
  wakeTimer,
  seekPlay = false,
  dragging = false,
  moved = false,
  blocked = false
// MediaElement may expose a zero-sized seekable range on static hosts.
const track = music.dataset.src
const scorePanel = $('scorePlayer'),
  scoreTime = $('scoreTime'),
  defaultInfo = $('scoreInfo').textContent
let scoreAt = 0,
  scoreTarget = null,
  sourceAttempt = 0
let localTrack = ''
let fetched
function preloadScore() {
  return (fetched ??= fetch(track, { priority: 'low' })
    .then((r) => {
      if (!r.ok) throw Error(r.status)
      return r.blob()
    })
    .then((blob) => {
      localTrack = URL.createObjectURL(new Blob([blob], { type: 'audio/mp4' }))
      // The user may already be listening to a direct stream. Do not restart
      // it when the background download finishes.
      if (
        !music.src ||
        music.paused ||
        music.error ||
        scoreTarget != null ||
        (active && Math.abs(t - music.currentTime) > 0.4)
      ) {
        mountTrack()
        if (heroListen || (active && playing && !pending)) listen()
      }
    })
    .catch((e) => {
      console.warn(e)
      fetched = null
      if (!music.src) music.src = track
    }))
}
function mountTrack() {
  if (localTrack && music.src !== localTrack) {
    music.pause()
    music.src = localTrack
    if (!active && !scorePanel.hidden) seekScore(scoreAt)
  }
}
function drawScore() {
  scoreTime.value = scoreAt
  $('scoreAt').textContent = clock(scoreAt)
  const cues = [...scorePanel.querySelectorAll('[data-cue]')]
  const cue = cues.reduce((active, b) => (+b.dataset.cue <= scoreAt ? b : active), cues[0])
  for (const b of cues) b.setAttribute('aria-current', b === cue ? 'true' : 'false')
  $('scoreFilm').setAttribute(
    'aria-label',
    say(
      `從 ${clock(scoreAt >= length - 0.02 ? 0 : scoreAt)} 看影片`,
      `Watch from ${clock(scoreAt >= length - 0.02 ? 0 : scoreAt)}`
    )
  )
  scoreTime.setAttribute('aria-valuetext', clock(scoreAt) + ' / 02:48')
}
function seekScore(at) {
  scoreAt = clamp(at, 0, length)
  scoreTarget = scoreAt
  if (music.src) {
    try {
      music.currentTime = scoreAt
      if (music.readyState && Math.abs(music.currentTime - scoreAt) < 0.2 && !music.seeking)
        scoreTarget = null
    } catch {
      /* Apply the requested position when metadata arrives. */
    }
  }
  drawScore()
}
function showScore(at, play) {
  if (active) return
  preloadScore()
  scorePanel.hidden = false
  $('scoreInfo').textContent = defaultInfo
  if (!music.src) music.src = localTrack || track
  mountTrack()
  music.muted = false
  if (play && at >= length - 0.01) at = 0
  seekScore(at)
  heroListen = play
  listen()
  syncUI()
}
function closeScore(keepHash = false) {
  if (scorePanel.hidden) return
  ++sourceAttempt
  heroListen = false
  scorePanel.hidden = true
  music.pause()
  scoreAt = 0
  scoreTarget = null
  if (!keepHash && location.hash.startsWith('#score'))
    history.replaceState({}, '', location.pathname + location.search)
  syncUI()
}
function toggleScore() {
  if (heroListen) {
    heroListen = false
    music.pause()
    if (scoreTarget == null) scoreAt = music.currentTime
    drawScore()
    syncUI()
  } else showScore(scoreAt, true)
}
const prevTime = () => neighbor(t, free, -1),
  nextTime = () => neighbor(t, free, 1),
  shotAt = (time) => shots[cut(time, free).id],
  sceneTime = (time) => free ? time : source(time),
  resumeAt = () => free ? toFilm(t) : t
function backToMovie() {
  const start = resumeAt()
  open(start >= length - .02 ? 0 : start, true)
}
const wake = () => {
  player.classList.remove('sleeping')
  clearTimeout(wakeTimer)
  if (playing && !free && !pending && !dragging && !stall && !slow)
    wakeTimer = setTimeout(() => {
      const focused = document.activeElement
      if (
        !active ||
        !playing ||
        free ||
        pending ||
        stall ||
        dragging ||
        !$('manualLink').hidden ||
        document.querySelector('dialog[open]')
      )
        return
      if (focused?.matches('button:focus-visible,input:focus-visible') && player.contains(focused))
        return
      player.classList.add('sleeping')
    }, 3100)
}
const syncUI = () => {
  player.classList.toggle('cinema', movie)
  $('free').setAttribute('aria-pressed', free)
  $('manual').hidden = !free
  $('walk').hidden = !free || ['ship', 'night'].includes(shotAt(t).key)
  $('playBtn').setAttribute('aria-label', playing ? say('暫停', 'Pause') : say('播放', 'Play'))
  $('playBtn')
    .querySelector('use')
    .setAttribute('href', playing ? '#pause' : '#play')
  $('mute').setAttribute('aria-pressed', !muted && !blocked)
  $('mute').title = muted || blocked ? say('開啟配樂', 'Unmute') : say('靜音', 'Mute')
  $('free').setAttribute(
    'aria-label',
    free ? say('回到影片', 'Return to film') : say('自由探索', 'Explore in 3D')
  )
  $('free').title = free ? say('回到影片', 'Return to film') : say('自由探索', 'Explore in 3D')
  $('free').querySelector('span').textContent = free ? say('放映', 'Film') : say('探索', 'Explore')
  $('mute').setAttribute('aria-label', $('mute').title)
  $('rate').setAttribute('aria-label', say(`播放速度 ${speed} 倍`, `Playback speed ${speed}×`))
  $('controlsHelp').textContent = matchMedia('(pointer: coarse)').matches
    ? say('拖曳轉向 · 雙指縮放', 'Drag to look · Pinch to zoom')
    : say('拖曳轉向 · 滾輪縮放', 'Drag to look · Scroll to zoom') +
      ($('walk').hidden ? '' : say(' · WASD 移動', ' · WASD to move'))
  const label = heroListen
    ? say('暫停配樂', 'Pause score')
    : scoreAt > 0 && scoreAt < length
      ? say('繼續試聽', 'Resume')
      : say('試聽配樂', 'Score')
  $('listen').querySelector('span').textContent = label
  $('listen').title = label
  $('listen').setAttribute('aria-label', label)
  $('listen').setAttribute('aria-expanded', !scorePanel.hidden)
  $('listen').setAttribute('aria-pressed', heroListen)
  $('listen')
    .querySelector('use')
    .setAttribute('href', heroListen ? '#pause' : '#sound')
  $('scorePlay').setAttribute(
    'aria-label',
    heroListen ? say('暫停配樂', 'Pause score') : say('播放配樂', 'Play score')
  )
  $('scorePlay')
    .querySelector('use')
    .setAttribute('href', heroListen ? '#pause' : '#play')
}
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
function timeline() {
  const s = shotAt(t)
  if (!dragging) line.value = t
  line.style.setProperty('--pct', (100 * t) / runtime(free) + '%')
  const text = clock(t),
    id = (free ? '3D · ' : '') + num(playlist(free).indexOf(cut(t, free)) + 1) + ' / ' + playlist(free).length
  const quality = $('quality')
  const hideQuality = !high || !movie || t < high.origin
  const selected = String(movie && offline === high)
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
  const gauge = $('gauge'), seaTime = sceneTime(t)
  if (gauge.hidden !== (seaTime < 163.22)) gauge.hidden = seaTime < 163.22
  if (!gauge.hidden) {
    const v = sim(seaTime),
      h = disaster(v)
    const depth = Math.min(bed, h.depth + reach(h.bow[2]))
    // Follow the projector clock in both directions, including a paused
    // seek. Finish on the same black frame as the photographic fade.
    const opacity = movie ? fade(seaTime, 163.22, 164.24) * (1 - fade(seaTime, 254.46, 255.97)) : 1
    if (opacity !== lastOpacity) {
      gauge.style.opacity = String(opacity)
      lastOpacity = opacity
    }
    const metres = Math.round(depth)
    if (lastDepth !== metres) {
      $('depth').textContent = metres.toLocaleString('en-US')
      lastDepth = metres
    }
    const ratio = (100 * depth / bed).toFixed(3) + '%'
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
function listen() {
  try {
    syncAudio()
  } catch (e) {
    console.warn(e)
    blocked = true
    syncUI()
  }
}
function syncAudio() {
  if (movie && active) {
    music.pause()
    return
  }
  if (!heroListen && (!active || !playing || muted || pending || dragging || stall)) {
    music.pause()
    return
  }
  if (!music.src) music.src = track
  music.playbackRate = heroListen ? 1 : speed
  if (!heroListen && (music.paused || Math.abs(t - music.currentTime) > 0.38)) music.currentTime = t
  if (music.paused) {
    const id = ++sourceAttempt
    music
      .play()
      .then(() => {
        if (id === sourceAttempt) {
          blocked = false
          syncUI()
        }
      })
      .catch((e) => {
        if (e.name === 'AbortError' || id !== sourceAttempt) return
        if (heroListen) {
          heroListen = false
          $('scoreInfo').textContent = say('請按播放鍵繼續試聽', 'Press play to listen')
        } else blocked = true
        syncUI()
      })
  }
}
function stamp() {
  if (movie && active) offline.sync(playing, speed, muted)
  anchorT = t
  anchor = performance.now()
  syncUI()
  listen()
  wake()
  paint()
}
function paint() {
  dirty = true
  if (!frame && active) frame = requestAnimationFrame(tick)
}
const keys = new Set()
let walking = 0,
  prev = 0
function tick(now) {
  frame = 0
  if (!active || pending || dragging || failed) return
  if (movie) {
    if (playing) {
      let update
      try {
        update = offline.read(now)
      } catch (e) {
        failure(e)
        return
      }
      if (!active || pending || failed) return
      if (update) {
        t = update.time
        if (update.end) {
          playing = false
          stall = false
          $('waiting').hidden = true
          music.pause()
          syncUI()
          wake()
          timeline()
          return
        }
        if (!!update.stall !== stall) {
          stall = !!update.stall
          if (stall)
            status(say('正在緩衝 · 已下載 ', 'Buffering · ') + Math.floor(offline.progress * 100) + '%')
          else $('waiting').hidden = true
          listen()
          wake()
        }
      }
      frame = requestAnimationFrame(tick)
    }
    if (!playing || now - prev > 65) {
      timeline()
      prev = now
    }
    return
  }
  const delta = clamp((now - prev) / 1000, 0, 0.08)
  prev = now
  if (playing) {
    if (delta > 0.055 && now - slowAt > 700) {
      slowAt = now
      film.detail = Math.max(0.57, film.detail * 0.86)
    }
    const elapsed = anchorT + (speed * Math.max(0, now - anchor)) / 1000
    t = clamp(
      !music.paused &&
        !music.seeking &&
        !blocked &&
        !muted &&
        music.readyState >= 2 &&
        Math.abs(music.currentTime - elapsed) < 0.55 &&
        music.currentTime >= anchorT - 0.1
        ? music.currentTime
        : elapsed,
      0,
      length
    )
    if (shotAt(t) !== film.s) {
      triedLive = false
      open(t, true, false, true)
      return
    }
    if (t >= length - 0.015) {
      t = length
      playing = false
      listen()
      syncUI()
      wake()
    }
    const here = cut(t), next = feature[here.index + 1]
    if (here.end - t < 3 && next && due !== next.id) {
      due = next.id
      film.ready(shots[due]).catch(() => {})
    }
    dirty = true
  }
  if (free && (keys.size || walking)) {
    const ahead = walking + keys.has('w') - keys.has('s'),
      side = keys.has('d') - keys.has('a')
    if (film.s.key === 'ship' || film.s.key === 'night') {
      film.x += side * delta
      film.z = clamp(film.z - ahead * delta, 0.42, 2)
    } else {
      const co = Math.cos(film.yaw),
        si = Math.sin(film.yaw)
      film.travel(
        (ahead * co + side * si) * 1.32 * delta,
        (ahead * si - side * co) * 1.32 * delta,
        delta * (keys.has('e') - keys.has('q'))
      )
    }
    dirty = true
  }
  if (dirty) {
    try {
      film.draw(sceneTime(t))
    } catch (e) {
      problem(e)
      return
    }
    timeline()
    dirty = false
  }
  if (playing || (free && (keys.size || walking))) frame = requestAnimationFrame(tick)
}
function status(text, busy = true, retry = false) {
  const box = $('waiting')
  $('progress').hidden = true
  box.hidden = false
  box.querySelector('span').textContent = text
  box.querySelector('.spin').hidden = !busy
  $('fallback').hidden = movie || retry
  $('retry').hidden = !retry
  $('retry').textContent = failed ? say('重新連線', 'Retry') : say('繼續播放', 'Continue')
}
function failure(e) {
  if (movie && offline === high) {
    // Either transport may fail on a browser without Level 4.1 support.
    // Resume at the same absolute frame on the ordinary reel, once.
    wantHD = false
    open(t, playing)
    announce(e?.bandwidth
      ? say('為了讓影片順暢播放，已切回一般畫質。', 'Continuing in standard quality for smoother playback.')
      : say('高畫質播放中斷，已從原處切回一般畫質。', 'HD was interrupted. Continuing here in standard quality.'))
    return
  }
  console.warn(e)
  cause = String(e?.message || e)
  ++epoch
  clearTimeout(delay)
  clearTimeout(watchdog)
  offline.stop()
  music.pause()
  failed = true
  playing = free = pending = false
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
function problem(e) {
  if (!active || movie) return
  cause = String(e?.message || e)
  film.ticket = Symbol()
  if (triedLive) return failure(e)
  const wasFree = free
  open(resumeAt(), playing || wasFree, false, false)
  if (wasFree)
    announce(
      /WebGL|context|圖形/i.test(cause)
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
  if (muted || !music.paused) return
  if (!music.src) music.src = track
  const task = music.play()
  music.pause()
  task?.catch(() => {})
}
async function open(at, run = true, explore = false, roll = false, live = false, lens = null) {
  closeScore(true)
  const entering = !active
  if (entering) focusBefore = document.activeElement
  clearTimeout(watchdog)
  clearTimeout(delay)
  closeLink()
  touch.clear()
  const id = ++epoch
  continuous = !!(roll && run && movie && !live)
  needsTap = false
  if (!roll) {
    triedLive = false
    blocked = false
  }
  active = true
  home.hidden = true
  player.hidden = false
  if (entering) player.focus({ preventScroll: true })
  if (!entering && free && $('manual').contains(document.activeElement) && !explore)
    $('playBtn').focus({ preventScroll: true })
  if (location.hash.startsWith('#score'))
    history.replaceState({}, '', location.pathname + location.search)
  heroListen = false
  failed = stall = slow = false
  pending = true
  playing = run
  free = explore
  movie = !explore && !live
  const limit = runtime(free)
  t = clamp(at, 0, limit)
  line.max = limit
  document.querySelector('.duration').textContent = ' / ' + clock(limit)
  if (!high || t < high.origin) wantHD = false
  const nextReel = wantHD && high ? high : standard
  if (offline !== nextReel) {
    offline.stop()
    offline = nextReel
  }
  const s = shotAt(t)
  keys.clear()
  walking = 0
  film.ticket = Symbol()
  $('hint').hidden = true
  $('waiting').hidden = true
  music.pause()
  if (!continuous) wake()
  timeline()
  syncUI()
  delay = setTimeout(() => {
    if (id !== epoch || !pending) return
    music.pause()
    wake()
    continuous = false
    status((movie ? say('緩衝影片 · ', 'Buffering · ') : say('載入 3D · ', 'Loading 3D · ')) + s.name)
  }, 340)
  if (movie) {
    if (!roll) {
      prev = 0
      clearTimeout(wakeTimer)
    }
    film.day.hidden = film.night.hidden = true
    $('veil').hidden = false
    return offline.open(t, playing, speed, muted, $('complete').checked)
  }
  offline.stop()
  $('veil').hidden = true
  watchdog = setTimeout(() => {
    if (epoch === id && pending) problem(say('模型載入逾時', '3D loading timed out'))
  }, 32000)
  try {
    if (!film.enter) {
      const { Cinema } = await import(cameraURL)
      if (id !== epoch) return
      film = new Cinema($('day'), $('night'), () => {
        if (active && !movie && !pending) paint()
      })
    }
    if (!(await film.enter(s)) || id !== epoch) return
    if (explore && lens && orbitable(s)) Object.assign(film, lens)
    film.draw(sceneTime(t))
    if (id !== epoch) return
    slow = film.software
    $('waiting').hidden = true
    pending = false
    anchor = performance.now()
    anchorT = t
    prev = anchor
    wake()
    syncUI()
    listen()
    timeline()
    if ((playing || keys.size || walking) && !frame) frame = requestAnimationFrame(tick)
  } catch (e) {
    if (id === epoch) problem(e)
  } finally {
    if (id === epoch) {
      clearTimeout(delay)
      clearTimeout(watchdog)
    }
  }
}
function stop(keepHash = false) {
  clearTimeout(delay)
  clearTimeout(watchdog)
  offline.stop()
  offline = standard
  wantHD = false
  ++epoch
  active = playing = pending = dragging = free = failed = false
  keys.clear()
  music.pause()
  film.ticket = Symbol()
  player.hidden = true
  home.hidden = false
  clearTimeout(wakeTimer)
  clearTimeout(noticeTimer)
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
function toggle() {
  if (failed) return open(t)
  if (!movie && !playing)
    try {
      unlock()
    } catch {
      blocked = true
    }
  if (free) return backToMovie()
  if (t >= length - 0.02) return open(0)
  needsTap = false
  if (!pending) {
    $('waiting').hidden = true
    stall = false
  }
  playing = !playing
  stamp()
}
function manual() {
  if (pending || failed || free) return
  open(source(t), false, true)
}
function pick(i) {
  const exploring = active && free
  resumeMenu = false
  if ($('list').open) $('list').close()
  const selected = playlist(exploring).find(s => s.id === i)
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
      if (!active) wantHD = homeHD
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
    wantHD = playHD || homeHD
    pick(id === 1 ? 0 : id)
  }
  $('highlights').appendChild(b)
}
function menu() {
  resumeMenu = active && playing && !failed
  if (active) {
    playing = false
    stamp()
  }
  $('chapterLabel').textContent =
    active && free ? say('選擇探索地點', 'Explore a location') : say('航程章節', 'Chapters')
  const l = $('list')
  populate(active && free)
  l.showModal()
  for (const [i, b] of Array.from($('chapters').children).entries()) {
    const here = i === (active ? playlist(free).indexOf(cut(t, free)) : 0)
    b.classList.toggle('here', here)
    b.setAttribute('aria-current', here ? 'true' : 'false')
  }
  l.querySelector('.here').scrollIntoView?.({ block: 'center' })
}
$('list').addEventListener('close', () => {
  if (resumeMenu && active && movie && !failed && !needsTap) {
    playing = true
    stamp()
  }
  resumeMenu = false
})
on('all', menu)
on('openList', menu)
on('copyTime', shareTime)
on('quality', () => {
  if (!high || !movie || t < high.origin || dragging) return
  wantHD = offline !== high
  open(t, playing)
})
on('closeLink', () => {
  closeLink()
  $('copyTime').focus()
})
on('scoreFilm', () => {
  if (!active) wantHD = homeHD
  const position = heroListen && scoreTarget === null ? music.currentTime : scoreAt
  open(position >= length - 0.02 ? 0 : position, true)
})
document.querySelectorAll('dialog').forEach((d) => {
  d.querySelector('.exit').onclick = () => d.close()
  d.onclick = (e) => {
    if (e.target !== d) return
    const r = d.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close()
  }
})
on('about', () => $('notes').showModal())
on('listen', toggleScore)
on('scorePlay', toggleScore)
on('scoreClose', () => {
  closeScore()
  $('listen').focus()
})
for (const cue of scorePanel.querySelectorAll('[data-cue]'))
  cue.onclick = () => showScore(+cue.dataset.cue, true)
scoreTime.oninput = () => {
  const at = +scoreTime.value
  mountTrack()
  seekScore(at)
  if (heroListen && music.paused) listen()
}
music.onloadedmetadata = () => {
  if (!active && scoreTarget != null) seekScore(scoreTarget)
}
music.onseeked = () => {
  if (active || scorePanel.hidden) return
  if (scoreTarget != null && Math.abs(music.currentTime - scoreTarget) < 0.5) scoreTarget = null
}
music.ontimeupdate = () => {
  if (active || scorePanel.hidden || music.seeking || !heroListen) return
  if (scoreTarget != null && Math.abs(music.currentTime - scoreTarget) > 0.7) return
  scoreTarget = null
  scoreAt = music.currentTime
  drawScore()
}
music.onended = () => {
  if (heroListen) {
    heroListen = false
    scoreAt = length
    scoreTarget = null
    drawScore()
    syncUI()
  }
}
addEventListener('keydown', (e) => {
  if (!scorePanel.hidden && e.key === 'Escape' && !document.querySelector('dialog[open]')) {
    closeScore()
    $('listen').focus()
  }
})
on('start', () => {
  wantHD = homeHD
  open(0)
})
function beginClimax() {
  wantHD = homeHD
  open(ocean, true)
}
on('climax', beginClimax)
for (const intent of ['pointerenter', 'focus', 'touchstart'])
  $('climax').addEventListener(intent, () => preferred().warm(ocean), { passive: true })
on('roam', () => open(39.5, false, true))
on('back', () => stop())
on('playBtn', toggle)
on('free', () => (free ? backToMovie() : manual()))
on('return', backToMovie)
on('fallback', backToMovie)
on('retry', () => (failed ? open(t, true) : toggle()))
on('prev', () => open(prevTime(), playing, free))
on('nextBtn', () => open(nextTime(), playing, free))
on('rate', () => {
  const a = [1, 1.25, 1.5, 2, 0.75]
  speed = a[(a.indexOf(speed) + 1) % a.length]
  $('rate').textContent = speed + '×'
  stamp()
})
on('mute', () => {
  muted = blocked ? false : !muted
  blocked = false
  stamp()
})
if (!document.fullscreenEnabled) $('fullscreen').hidden = true
on('fullscreen', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await player.requestFullscreen()
  } catch {
    announce(
      say(
        '瀏覽器未開放全螢幕。橫向觀看可放大畫面。',
        'Full screen unavailable. Try rotating your device.'
      )
    )
  }
})
document.addEventListener('fullscreenchange', () => {
  $('fullscreen').setAttribute(
    'aria-label',
    document.fullscreenElement ? say('離開全螢幕', 'Exit full screen') : say('全螢幕', 'Full screen')
  )
  paint()
})
function hint(value) {
  const h = $('hint')
  h.textContent = clock(value) + ' · ' + shotAt(value).name
  h.hidden = false
  h.style.left = 'clamp(84px,' + (100 * value) / runtime(free) + '%,calc(100% - 84px))'
}
let scrubId, walkId, walkOrigin
line.addEventListener('pointerdown', (e) => {
  if (dragging) return
  scrubId = e.pointerId
  if (movie) offline.sync(false, speed)
  dragging = true
  seekPlay = playing
  music.pause()
  wake()
})
line.oninput = () => {
  t = Number(line.value)
  timeline()
  hint(t)
  if (!dragging) open(t, playing, free)
}
line.addEventListener('pointermove', (e) => {
  if (dragging) return
  const r = line.getBoundingClientRect()
  if (r.width > 0) hint(runtime(free) * clamp((e.clientX - r.left) / r.width))
})
line.addEventListener('pointerleave', () => {
  if (!dragging) $('hint').hidden = true
})
const release = (e) => {
  if (dragging && (!e || e.pointerId === scrubId)) {
    dragging = false
    $('hint').hidden = true
    open(Number(line.value), seekPlay, free)
  }
  if (!e || e.pointerId === walkId) {
    walking = 0
    walkId = null
  }
}
addEventListener('pointerup', release)
addEventListener('pointercancel', release)
const stage = $('stage'),
  touch = new Map()
stage.addEventListener('pointerdown', (e) => {
  wake()
  if (movie || pending || touch.size >= 2) return
  stage.setPointerCapture(e.pointerId)
  touch.set(e.pointerId, [e.clientX, e.clientY])
  moved = false
})
stage.addEventListener('pointermove', (e) => {
  const a = touch.get(e.pointerId)
  if (!a || movie || pending) return
  const b = [e.clientX, e.clientY],
    dx = b[0] - a[0],
    dy = b[1] - a[1]
  if (!moved && Math.hypot(dx, dy) < 3) return
  moved = true
  touch.set(e.pointerId, b)
  if (touch.size === 2) {
    const q = [...touch.values()].find((x) => x !== b),
      gap = (p) => Math.hypot(p[0] - q[0], p[1] - q[1])
    film.z = clamp((film.z * gap(a)) / Math.max(1, gap(b)), 0.36, 2)
  } else {
    const orbit = film.s.key === 'ship'
    const factor = 1.52 / Math.min(innerWidth, innerHeight)
    film.x -= dx * factor
    film.y = clamp(film.y + (orbit ? 1 : -1) * dy * factor, -1.37, 1.37)
  }
  paint()
})
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
  stage.addEventListener(name, (e) => {
    touch.delete(e.pointerId)
    wake()
  })
stage.onwheel = (e) => {
  if (movie || pending) return
  e.preventDefault()
  manual()
  film.z = clamp(film.z * Math.exp(0.001 * e.deltaY), 0.36, 2)
  paint()
}
$('walk').addEventListener('pointerdown', (e) => {
  if (pending || !free || walking) return
  $('walk').setPointerCapture(e.pointerId)
  walkId = e.pointerId
  walkOrigin = e.clientY
  walking = 1
  paint()
})
$('walk').addEventListener('pointermove', (e) => {
  if (walking && walkId === e.pointerId) walking = e.clientY > walkOrigin + 18 ? -1 : 1
})
player.addEventListener('pointermove', wake)
player.addEventListener('pointerdown', wake)
player.addEventListener('focusin', wake)
$('walk').addEventListener('lostpointercapture', () => {
  walking = 0
})
addEventListener('keydown', (e) => {
  if (!active || document.querySelector('dialog[open]')) return
  const k = e.key.toLowerCase()
  if (k === 'escape') {
    if (!$('manualLink').hidden) {
      closeLink()
      $('copyTime').focus()
      return
    }
    stop()
    return
  }
  if (e.target === $('linkField') || e.metaKey || e.altKey || e.ctrlKey) return
  if (k === ' ' && !e.target.closest('button')) {
    e.preventDefault()
    toggle()
  }
  if (e.target === line) return
  if (free && k.startsWith('arrow')) {
    e.preventDefault()
    keys.add({ arrowup: 'w', arrowleft: 'a', arrowright: 'd', arrowdown: 's' }[k])
    paint()
  } else if (k === 'arrowright' || k === 'arrowleft') {
    e.preventDefault()
    open(t + (k === 'arrowright' ? 5 : -5), playing)
  }
  if (k.length === 1 && 'wasdeq'.includes(k) && !pending) {
    manual()
    keys.add(k)
    paint()
  }
})
addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase()
  keys.delete({ arrowup: 'w', arrowleft: 'a', arrowright: 'd', arrowdown: 's' }[k] || k)
})
addEventListener('blur', () => {
  keys.clear()
  touch.clear()
  walking = 0
  if (dragging) release()
})
addEventListener('resize', paint)
line.addEventListener('change', () => {
  $('hint').hidden = true
})
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return
  resumeMenu = false
  if (active) {
    playing = seekPlay = false
    keys.clear()
    touch.clear()
    walking = 0
    stamp()
  }
  if (heroListen) toggleScore()
})
for (const el of [$('night'), $('day')]) {
  el.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    const inUse = active && !movie && el === (shotAt(t).key === 'night' ? film.night : film.day)
    film.ticket = Symbol()
    if (inUse) problem('WebGL context lost')
    film = canvases()
  })
}
function invert(v) {
  let a = ocean,
    b = length
  for (let i = 0; i < 22; i++) {
    const m = (a + b) / 2
    if (moment(m) < v) a = m
    else b = m
  }
  return (a + b) / 2
}
function route() {
  const [path, a, b] = location.hash.slice(1).split('/')
  wantHD = path === 'hd' && !!high
  if (!path) {
    if (active) stop(true)
    else closeScore(true)
    return
  }
  if (path === 'climax') return beginClimax()
  if (path === 'smooth') {
    $('complete').checked = true
    open(+a || 0, true)
  } else if (path === 'score') {
    if (active) stop(true)
    showScore(+a || 0, false)
  } else if (path === 'view') open(+a || 0, false, true, false, false, readSightline(b))
  else if (path === 'hd') open(Math.max(high?.origin ? ocean : 0, +a || 0), false)
  else if (path === 'film' || path === 'cinema') open(+a || 0, false)
  else if (['night', 'sink'].includes(path))
    open(a === 'ice' ? ocean + (+b || 0) : a ? invert(+a || 0) : ocean, false)
  else if (['bell', 'explore', 'model', 'screen', 'short', 'faces', 'bow'].includes(path))
    open(shots.find((s) => s.key === (a || path))?.start ?? (path === 'model' ? 0 : 39.5), false, true)
}
syncUI()
route()
if (!active && scorePanel.hidden) preferred().warm()
addEventListener('hashchange', route)
if (new URLSearchParams(location.search).has('check')) {
  window.testFilm = {
    open,
    get film() {
      return film
    },
    shots,
    feature,
    source,
    toFilm,
    ocean,
    sim,
    state: () => ({
      active,
      playing,
      pending,
      failed,
      movie,
      cause,
      t,
      free,
      muted,
      blocked,
      hd: movie && offline === high,
      audio: movie ? $('reel').currentTime + offline.origin : music.currentTime,
      paused: movie ? $('reel').paused : music.paused,
    }),
  }
}
