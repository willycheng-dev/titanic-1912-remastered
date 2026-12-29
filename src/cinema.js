import { pictureCap } from './quality.js'
import { say } from './i18n.js'
import { LocalMix } from './local-mix.js'
import { choose, usingRecording, recording, restored, select, subscribe, tune } from './recording.js'

// Stereo foley stays on the video clock. When a recording is selected only the
// effects playlist is fetched, and Web Audio schedules the local recording(s)
// against actual media time. No second public score can bleed through.
const hlsBundle = __HLS_BUNDLE__
const publicMusic = say('原創配樂', 'Original score')
const myMusic = say('我的配樂', 'My score')
const tap = say('點播放鍵繼續', 'Tap play to continue')
const lost = say('串流中斷，請重試或下載影片。', 'Stream interrupted. Retry or download the film.')
const unavailable = say('這個瀏覽器無法播串流，請下載影片。', 'Streaming is unavailable. Please download the film.')
const cannotDecode = say('無法解碼自選音檔，已切回原創配樂。', 'Could not decode your file. Playing the original score.')

// One controller per document. The trailer is a standalone entrance into the
// same player and IndexedDB library as the main site.
export function theatre(video) {
  const el = (id) => document.getElementById(id)
  const file = el('cinemaFile')
  const tracks = el('cinemaTrack')
  const quality = el('cinemaQuality')
  const status = el('cinemaStatus')
  const again = el('cinemaRetry')
  const start = el('cinemaStart') || el('playTrailer')
  const mix = new LocalMix(video)
  let serial = 0, active, own, hls, pending, wantsPlay, loading = false, actual = 0
  const label = (msg = '', retry = false) => {
    status.textContent = msg
    status.parentElement.hidden = !msg
    again.hidden = !retry
  }
  const mobile = () => navigator.connection?.saveData || (window.innerWidth < 900 && devicePixelRatio < 2)
  function clear() {
    serial++
    loading = false
    start.hidden = true
    mix.kind = null
    mix.stop()
    video.pause()
    hls?.destroy()
    hls = null
    video.removeAttribute('src')
    video.load()
    actual = 0
    label()
  }
  function close() {
    active = null
    clear()
    mix.prepare(null, null)
  }
  function trouble(id, message = lost) {
    if (id !== serial) return
    loading = false
    mix.stop()
    start.hidden = true
    label(message, true)
  }
  function play() {
    mix.wake()
    const id = serial
    video.play().catch((error) => {
      if (id !== serial || error.name === 'AbortError') return
      if (error.name === 'NotAllowedError') {
        start.hidden = false
        label(tap)
      } else trouble(id)
    })
  }
  function seek(at, run = true) {
    pending = at
    wantsPlay = run
    if (loading || !video.readyState || !Number.isFinite(video.duration)) {
      if (hls && at > 0) hls.startLoad(at)
      return
    }
    video.currentTime = Math.min(at, video.duration - 0.01)
    pending = null
    if (run) play()
  }
  function fitPicture() {
    if (!hls?.levels.length) return
    hls.autoLevelCapping = +quality.value ? -1 : pictureCap(hls.levels,
      video.clientWidth, video.clientHeight, devicePixelRatio, navigator.connection?.saveData)
  }
  if (window.ResizeObserver) new ResizeObserver(fitPicture).observe(video)
  window.addEventListener('resize', fitPicture)
  document.addEventListener('fullscreenchange', fitPicture)
  function setQuality() {
    if (!hls?.levels.length) return
    const level = hls.levels.findIndex((item) => Math.min(item.width, item.height) === +quality.value)
    fitPicture()
    hls.nextLevel = level
    if (level === -1) hls.loadLevel = -1
  }
  async function show(kind, run = true, at = 0) {
    clear()
    const id = serial
    active = kind
    loading = true
    pending = at
    wantsPlay = run
    start.hidden = run
    tune.pause()
    video.poster = __CINEMA_POSTERS__[kind]
    label(say('準備放映…', 'Preparing film…'))
    const native = video.canPlayType('application/vnd.apple.mpegurl') &&
      (!window.MediaSource || /Apple/.test(navigator.vendor))
    const HLS = native ? null : import(hlsBundle).catch(() => null)
    // iOS grants activation during the original tap, before any await.
    if (run && usingRecording()) {
      try { mix.unlock() } catch { /* prepare handles unsupported devices */ }
    }
    await restored
    if (id !== serial) return
    own = recording.on && recording.file
    try { await mix.prepare(kind, own) }
    catch {
      if (id !== serial) return
      select(false)
      label(cannotDecode)
      return
    }
    const url = __CINEMA_URLS__[kind][own ? 'fx' : 'score']
    const Engine = (await HLS)?.default
    if (id !== serial) return
    if (Engine?.isSupported()) {
      quality.hidden = false
      quality.options[0].textContent = say('自動', 'Auto')
      hls = new Engine({
        enableWorker: true, startPosition: pending || 0, startLevel: -1,
        maxBufferLength: 18, backBufferLength: 12, maxMaxBufferLength: 40,
        maxBufferSize: 44 * 1024 * 1024, abrEwmaDefaultEstimate: mobile() ? 3400000 : 9200000,
        capLevelToPlayerSize: false, testBandwidth: false, capLevelOnFPSDrop: true,
        fpsDroppedMonitoringPeriod: 6000, fpsDroppedMonitoringThreshold: 0.08,
      })
      let retried = false
      hls.on(Engine.Events.ERROR, (_, error) => {
        if (!error.fatal || serial !== id) return
        if (error.type === Engine.ErrorTypes.MEDIA_ERROR && !retried) {
          retried = true
          hls.recoverMediaError()
          return
        }
        trouble(id)
      })
      hls.on(Engine.Events.MANIFEST_PARSED, () => {
        if (id !== serial) return
        setQuality()
        if (wantsPlay) play()
      })
      hls.on(Engine.Events.LEVEL_SWITCHED, (_, { level }) => {
        if (id !== serial) return
        const q = hls.levels[level]
        actual = Math.min(q.width, q.height)
        quality.options[0].textContent = say('自動', 'Auto') + ' · ' + actual + 'p'
      })
      hls.loadSource(url)
      hls.attachMedia(video)
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      quality.hidden = true
      video.src = url
      video.load()
      if (wantsPlay) play()
    } else trouble(id, unavailable)
  }
  again.onclick = () => active && show(active, true, pending ?? video.currentTime)
  video.addEventListener('loadedmetadata', () => {
    if (!active || !video.readyState) return
    loading = false
    label()
    if (pending > 0) seek(pending, wantsPlay)
    else pending = null
  })
  start.onclick = () => {
    mix.wake()
    if (loading) {
      wantsPlay = true
      if (video.currentSrc || video.src) play()
    } else seek(video.ended ? 0 : video.currentTime)
  }
  video.addEventListener('playing', () => { start.hidden = true; label() })
  video.addEventListener('ended', () => { if (active) start.hidden = false })
  video.addEventListener('error', () => { if (active && !hls && video.error) trouble(serial) })
  for (const ev of ['pointerdown', 'keydown']) {
    video.addEventListener(ev, () => mix.wake())
    document.addEventListener(ev, () => { if (active || recording.on) mix.wake() }, { passive: true })
  }
  quality.onchange = setQuality
  tracks.onchange = () => {
    const v = tracks.value
    if (v === 'browse') {
      tracks.value = recording.on ? 'own' : 'score'
      file.click()
    } else select(v === 'own')
  }
  file.onchange = async () => {
    const clip = file.files[0]
    file.value = ''
    if (clip) await choose(clip)
  }
  subscribe((error) => {
    tracks.querySelector('[value="score"]').textContent = publicMusic
    const me = tracks.querySelector('[value="own"]')
    me.hidden = !recording.name
    me.disabled = !recording.name
    me.textContent = myMusic
    tracks.value = recording.on ? 'own' : 'score'
    tracks.title = recording.on ? recording.name : publicMusic
    if (active && own !== undefined && own !== (recording.on && recording.file))
      show(active, loading ? wantsPlay : !video.paused, pending ?? video.currentTime)
    if (error) label(error)
  })
  addEventListener('pagehide', () => { video.pause(); mix.stop() })
  return { show, close, seek, get resolution() { return actual } }
}
