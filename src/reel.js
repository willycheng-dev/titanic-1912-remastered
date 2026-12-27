import { say } from './i18n.js'
// Independent quality levels share the feature's exact presentation clock.
// Opening a rendition only pulls data from that rendition.
export function projector(video, events, tape = __FILM__) {
  const { parts: segments, local, origin = 0, start: cue = 0, duration = 168, codec = 'avc1.64001f' } = tape

  // One media clock, one decoder. A seek can prioritise any independently
  // decodable fragment. The same bytes also form a conventional MP4 for
  // complete preloading, even on browsers without Media Source support.
  const specs = [...segments, local.header],
    last = segments.length - 1
  const isHD = tape.quality === 'hd' || origin > 0
  const type = 'video/mp4; codecs="' + codec + ', mp4a.40.2"'
  const total = segments.slice(1).reduce((n, p) => n + p[2], 0)
  const delay = (ms) => new Promise((done) => setTimeout(done, ms))
  const cache = new Map(),
    inflight = new Map()
  const digest = async (bytes) =>
    Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)).slice(0, 12), (b) =>
      b.toString(16).padStart(2, '0')
    ).join('')
  let stored = 0,
    localMovie
  // A truncated or corrupt 200 response can be a stale cached object.
  // Retry it immediately once with a cache-busting URL. Network errors,
  // server failures and repeated damage keep their bounded backoff.
  const invalid = (message) => Object.assign(Error(message), { packet: true })
  async function download(i, notify) {
    const [, file, size] = specs[i]
    for (let attempt = 0; attempt < 3; attempt++) {
      const ctrl = new AbortController()
      let timer
      const reset = () => {
        clearTimeout(timer)
        timer = setTimeout(() => ctrl.abort(), attempt ? 14000 : 8500)
      }
      try {
        reset()
        const res = await fetch(file + (attempt ? '?retry=' + attempt : ''), {
          cache: attempt ? 'reload' : 'default',
          signal: ctrl.signal,
        })
        if (!res.ok) throw Error('HTTP ' + res.status)
        let data
        if (res.body?.getReader) {
          const reader = res.body.getReader()
          data = new Uint8Array(size + 4)
          let n = 0
          for (;;) {
            const { value, done } = await reader.read()
            if (done) break
            if (value.length) {
              reset()
              if (n + value.length > data.length) throw invalid('Oversized packet')
              data.set(value, n)
              n += value.length
            }
          }
          if (n !== size + 4) throw invalid('Incomplete packet')
        } else data = new Uint8Array(await res.arrayBuffer())
        if (data.length !== size + 4 || new DataView(data.buffer).getUint32(0) !== 0x524d5338)
          throw invalid('Bad packet')
        const bytes = data.subarray(4)
        if (globalThis.crypto?.subtle && !file.includes(await digest(bytes)))
          throw invalid('Transfer mismatch')
        const blob = new Blob([bytes])
        cache.set(i, blob)
        if (i > 0 && i <= last) stored += size
        return blob
      } catch (e) {
        clearTimeout(timer)
        ctrl.abort()
        if (attempt === 2)
          throw Object.assign(
            Error(say('影片下載中斷，已保留進度', 'Download interrupted. Progress saved.')),
            { network: true }
          )
        notify?.()
        if (attempt || !e?.packet) await delay(250 * (attempt + 1))
      } finally {
        clearTimeout(timer)
      }
    }
  }
  function get(i, retry) {
    if (cache.has(i)) return Promise.resolve(cache.get(i))
    if (!inflight.has(i))
      inflight.set(
        i,
        download(i, retry).finally(() => inflight.delete(i))
      )
    return inflight.get(i)
  }
  function once(node, name, ms, signal, action) {
    return new Promise((resolve, reject) => {
      const finish = (err) => {
        clearTimeout(timer)
        node.removeEventListener(name, ok)
        node.removeEventListener('error', bad)
        signal.removeEventListener('abort', bad)
        if (err) reject(err)
        else resolve()
      }
      const ok = () => finish(),
        bad = () => finish(Error('Media ' + name))
      const timer = setTimeout(bad, ms)
      node.addEventListener(name, ok)
      node.addEventListener('error', bad)
      signal.addEventListener('abort', bad, { once: true })
      try {
        if (signal.aborted) bad()
        else action?.()
      } catch (e) {
        finish(e)
      }
    })
  }
  let session,
    sourceURL = '',
    running = false,
    rate = 1,
    armed = false,
    silent = false,
    mark = 0
  let baseline = 0,
    position = 0,
    forceLocal = false,
    preferLocal = false,
    attempting = false
  // Safari on the iPhone exposes ManagedMediaSource instead of MediaSource.
  // Keep the ordinary path on browsers already using multiplexed MSE.
  const supports = (source) => {
    try {
      return !!source?.isTypeSupported?.(type)
    } catch {
      return false
    }
  }
  const M = supports(window.MediaSource)
    ? window.MediaSource
    : supports(window.ManagedMediaSource)
      ? window.ManagedMediaSource
      : null
  const managed = !!M && M === window.ManagedMediaSource && M !== window.MediaSource
  let remoteDisabledHere = false
  video.playsInline = true
  video.preload = 'auto'
  const progress = (s, text, n) => {
    if (s === session && !s.signal.aborted) events.progress(text, Math.min(100, Math.round(100 * n)))
  }
  function firstPart(at) {
    // Include the preceding fragment for B-frame and audio preroll.
    let i = last
    while (i > 1 && segments[i][0] > at) --i
    return Math.max(1, i - 1)
  }
  function warm(at = 0) {
    if (globalThis.navigator?.connection?.saveData) return
    if (M) get(0).catch(() => {})
    const head = firstPart(at - origin)
    for (let i = head; i <= Math.min(last, head + 2); i++) get(i).catch(() => {})
  }
  function pause() {
    ++mark
    attempting = false
    video.pause()
  }
  function play() {
    video.muted = silent
    video.playbackRate = rate
    if (!running || attempting || !video.paused || video.ended) return
    const id = ++mark
    attempting = true
    Promise.resolve(video.play())
      .then(
        () => {},
        (e) => {
          if (id !== mark || !running) return
          if (e.name === 'NotAllowedError') {
            running = false
            events.blocked()
          } else if (e.name !== 'AbortError') recover(e)
        }
      )
      .finally(() => {
        if (id === mark) attempting = false
      })
  }
  function sync(run, speed, mute = silent) {
    // A paused or cued picture may have been on screen for minutes.
    // Only count the time actually spent waiting for a playing frame.
    if (run && !running) {
      baseline = performance.now()
      position = video.currentTime
    }
    running = run
    rate = speed
    silent = mute
    video.muted = mute
    video.playbackRate = rate
    if (!run) pause()
    else if (armed || sourceURL) play()
  }
  function stop() {
    session?.abort()
    session?.resume?.()
    session = null
    running = armed = false
    pause()
    video.onerror = null
    video.style.opacity = '0'
    if (sourceURL) {
      video.removeAttribute('src')
      video.load()
      URL.revokeObjectURL(sourceURL)
      sourceURL = ''
    }
    if (remoteDisabledHere) {
      video.removeAttribute('disableremoteplayback')
      remoteDisabledHere = false
    }
  }
  function attach(source, s) {
    // WebKit requires either an AirPlay URL or remote playback disabled.
    // A segmented blob URL is only available on this device.
    if (managed && !s.local && !video.hasAttribute('disableremoteplayback')) {
      video.setAttribute('disableremoteplayback', '')
      remoteDisabledHere = true
    }
    video.muted = silent
    video.playbackRate = rate
    sourceURL = URL.createObjectURL(source)
    video.src = sourceURL
    video.onerror = () => {
      if (session === s && video.error) recover(Error(say('影片解碼失敗', 'Unable to decode the film')))
    }
    video.load()
    video.playbackRate = rate
  }
  function recover(e) {
    if (!session) return
    if (!session.local && !e.network) {
      const at = armed ? video.currentTime : session.at,
        run = running
      forceLocal = true
      events.recover()
      open(at, run, rate, silent, true)
    } else events.error(e)
  }
  function visible(s) {
    if (s !== session) return
    armed = true
    position = video.currentTime
    baseline = performance.now()
    video.style.opacity = '1'
    events.ready()
    if (running) play()
  }
  async function prefetch(s, first, count, tick) {
    let next = first
    async function worker() {
      while (s === session && next < first + count) {
        const i = next++
        await get(i, () => progress(s, say('重新連線中', 'Reconnecting'), stored / total))
        if (s === session) tick()
      }
    }
    await Promise.all(Array.from({ length: Math.min(4, count) }, worker))
  }
  async function full(s) {
    if (!localMovie) {
      const report = () => progress(s, say('完整預載', 'Preloading film'), stored / total)
      report()
      await Promise.all([get(last + 1), prefetch(s, 1, last, report)])
      if (s !== session) return
      localMovie = new Blob(
        [cache.get(last + 1), ...local.skips.map((skip, i) => cache.get(i + 1).slice(skip))],
        { type: 'video/mp4' }
      )
    }
    if (session !== s) return
    progress(s, say('影片已備妥', 'Ready'), 1)
    const loaded = once(video, 'loadedmetadata', 9500, s.signal, () => attach(localMovie, s))
    if (running) play()
    await loaded
    if (session !== s) return
    video.currentTime = s.at
    visible(s)
  }
  async function stream(s) {
    const ms = new M()
    if (managed) {
      const refill = () => {
        if (session === s) s.resume?.()
      }
      ms.addEventListener('startstreaming', refill)
      s.signal.addEventListener('abort', () => ms.removeEventListener('startstreaming', refill),
        { once: true })
    }
    const first = firstPart(s.at)
    const ahead = isHD ? 7 : 5
    const n = Math.min(ahead, last - first + 1)
    let done = 0
    // Start transfer and acquire playback permission within the same gesture.
    const cold = segments.slice(first, first + n).filter((_, j) => !cache.has(first + j)).length
    const start = performance.now()
    const connected = once(ms, 'sourceopen', 4000, s.signal, () => attach(ms, s))
    if (running) play()
    await Promise.all([
      connected,
      get(0),
      prefetch(s, first, n, () => progress(s, say('準備播放', 'Preparing film'), ++done / n)),
    ])
    if (session !== s) return
    const elapsed = (performance.now() - start) / 1000
    // A slow HD connection still has a lighter rendition at the same
    // absolute timestamp. Avoid making somebody sit through a second,
    // full-size download. Explicit preloading goes through full() only.
    // Use the measured duration of this group, including short fragments
    // on either side of a cut. A fixed fragment length is unreliable here.
    const span = (segments[first + n]?.[0] ?? duration) - segments[first][0]
    const budget = span / n * cold / rate
    if (isHD && n === ahead && cold >= 4 && running && elapsed > Math.max(2.1, budget * .88)) {
      return events.error({ bandwidth: true })
    }
    if (!isHD && n === ahead && cold && elapsed > Math.max(2.7, budget * .96) && first === 1) {
      preferLocal = true
      return open(s.at, running, rate, silent, true)
    }
    const sb = ms.addSourceBuffer(type)
    // Keep decoded media within a small sliding window. Compressed Blobs
    // remain available for local seeks even when a browser evicts its buffers.
    const append = async (i) => {
      const b = await cache.get(i).arrayBuffer()
      if (session !== s) return
      await once(sb, 'updateend', 5000, s.signal, () => sb.appendBuffer(b))
    }
    await append(0)
    if (session !== s) return
    ms.duration = duration
    if (s.at > 0) video.currentTime = s.at
    // Continue prefetching independently of the decoder. Errors beyond
    // the playback window get another try when they are actually needed.
    if (!managed) prefetch(s, first + n, last + 1 - first - n, () => {}).catch(() => {})
    let removed = 0
    const windowSize = () =>
      managed && ms.streaming === false ? Math.min(24, Math.max(8, 8 * rate)) : 27
    for (let i = first; i <= last && session === s; i++) {
      const start = segments[i][0]
      // Honour WebKit's endstreaming signal without starving the decoder.
      // Start at once on a new demand, or if playback nears the window's end.
      while (s === session && i >= first + n &&
          start > Math.max(video.currentTime, s.at) + windowSize()) {
        s.wakeAt = start - windowSize()
        await new Promise((resolve) => {
          s.resume = resolve
        })
        s.resume = null
        s.wakeAt = Infinity
      }
      if (session !== s) return
      if (managed && i >= first + n && ms.streaming !== false) {
        for (let j = i; j <= Math.min(last, i + 3); j++) get(j).catch(() => {})
      }
      await get(i)
      if (session !== s) return
      if (video.currentTime - removed > 33 && sb.remove) {
        removed = video.currentTime - 16
        await once(sb, 'updateend', 4500, s.signal, () => sb.remove(0, removed))
      }
      await append(i)
      if (session !== s) return
      // The preceding keyframe can be earlier than the requested shot.
      // Keep the veil up until that shot and its prebuffer are actually appended.
      if (i === first + n - 1) {
        if (s.at > 0 && Math.abs(video.currentTime - s.at) > 0.1) video.currentTime = s.at
        visible(s)
      }
    }
    if (session === s && ms.readyState === 'open' && !sb.updating) ms.endOfStream()
  }
  function open(at, run, speed, mute = silent, all = false) {
    at = Math.min(duration - 0.03, Math.max(0, at))
    if (session && armed && !video.error && (!all || session.local)) {
      const r = video.buffered
      if (
        session.local ||
        Array.from(
          { length: r.length },
          (_, i) => r.start(i) <= at && r.end(i) >= Math.min(at + 3, duration - 0.04)
        ).some(Boolean)
      ) {
        pause()
        session.at = at
        video.currentTime = at
        session.resume?.()
        running = run
        silent = mute
        rate = speed
        video.muted = silent
        video.playbackRate = rate
        visible(session)
        return
      }
    }
    stop()
    const s = (session = new AbortController())
    running = run
    rate = speed
    silent = mute
    s.at = at
    s.local =
      all ||
      forceLocal ||
      preferLocal ||
      !!localMovie ||
      !M
    return (s.local ? full(s) : stream(s)).catch((e) => {
      if (session === s) recover(e)
    })
  }
  function read(now) {
    if (!armed || !session) return null
    if (video.currentTime >= session.wakeAt) session.resume?.()
    if (video.ended) return { time: origin + duration, end: true }
    const time = video.currentTime
    if (time !== position || !running) {
      position = time
      baseline = now
    }
    const stale = now - baseline
    if (running && video.paused && stale > 450) play()
    if (isHD && !session.local && running && stale > 2600 && !document.hidden) {
      events.error({ bandwidth: true })
      return null
    }
    if (stale > 7500) {
      recover(Error(say('影片解碼逾時，請重試', 'Video decoding timed out. Please retry.')))
      return null
    }
    return { time: Math.min(origin + duration, Math.max(cue, origin + time)), stall: stale > 500 }
  }
  return {
    origin,
    bytes: local.header[2] + total - local.skips.reduce((a, b) => a + b, 0),
    canStream: !!M,
    open(time, ...args) {
      return open(time - origin, ...args)
    },
    sync,
    read,
    warm,
    stop,
    get progress() {
      return stored / total
    },
  }
}
