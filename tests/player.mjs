import { resolve } from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import vm from 'node:vm'
const base = process.argv[2] || 'dist'
const en = process.env.FILM_LANGUAGE === 'en'
const path = en ? '/en.html' : '/'
const { window: w } = new JSDOM(fs.readFileSync(base + (en ? '/en.html' : '/index.html'), 'utf8'), {
  url: 'https://example.com' + path + '?check',
})
const $ = (id) => w.document.getElementById(id)
// The optional user's recording is created off-DOM; visibilitychange pauses it.
w.HTMLAudioElement.prototype.pause = function () { this.dispatchEvent(new w.Event('pause')) }
const audio = $('music'),
  vids = [$('reel')]
let resolveTrack
const trackReady = new Promise((resolve) => {
  resolveTrack = resolve
})
let requests = [],
  nextFrame = 0,
  frames = new Map(),
  now = 1,
  webgl = 0,
  retried = false,
  blocked = false
Object.assign(global, {
  window: w,
  document: w.document,
  location: w.location,
  history: w.history,
  matchMedia: () => ({ matches: false }),
  devicePixelRatio: 2,
  innerWidth: process.argv[3] === 'large' ? 1536 : 390,
  innerHeight: 844,
  requestAnimationFrame: (f) => {
    frames.set(++nextFrame, f)
    return nextFrame
  },
  cancelAnimationFrame: (id) => frames.delete(id),
  addEventListener: w.addEventListener.bind(w),
  performance: { now: () => now },
})
const gl = new Proxy(
  {
    canvas: $('day'),
    getInternalformatParameter: () => new Int32Array([4, 2]),
    getProgramParameter: (p, k) => k === 'LINK_STATUS',
    getShaderParameter: () => true,
    getExtension: () => null,
    getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
    getParameter: (k) =>
      ({
        VERSION: 'WebGL 2.0 (OpenGL ES 3.0)',
        SHADING_LANGUAGE_VERSION: 'WebGL GLSL ES 3.00',
        MAX_COMBINED_TEXTURE_IMAGE_UNITS: 32,
        MAX_TEXTURE_IMAGE_UNITS: 16,
        MAX_VERTEX_TEXTURE_IMAGE_UNITS: 16,
        MAX_VERTEX_ATTRIBS: 16,
        MAX_SAMPLES: 4,
        VIEWPORT: [0, 0, 390, 844],
        SCISSOR_BOX: [0, 0, 390, 844],
        MAX_CUBE_MAP_TEXTURE_SIZE: 8192,
      })[k] ?? 8192,
    getContextAttributes: () => ({ alpha: false, antialias: false }),
    getShaderInfoLog: () => '',
    getProgramInfoLog: () => '',
    checkFramebufferStatus: () => gl.FRAMEBUFFER_COMPLETE,
  },
  { get: (a, k) => (k in a ? a[k] : /^[A-Z]/.test(k) ? k : (...params) => ({})) }
)
const shaderPairs = new Map()
gl.createProgram = () => ({})
gl.createShader = (type) => ({ type })
gl.shaderSource = (shader, code) => {
  shader.source = code
}
gl.attachShader = (program, shader) => {
  program[shader.type] = shader.source
}
gl.linkProgram = (program) => {
  const record = JSON.stringify(program)
  shaderPairs.set(createHash('sha256').update(record).digest('hex'), program)
}
let support = false
w.HTMLCanvasElement.prototype.getContext = () => {
  webgl++
  return support ? gl : null
}
Object.defineProperties($('day'), { clientWidth: { value: 390 }, clientHeight: { value: 844 } })
Object.defineProperties($('night'), { clientWidth: { value: 390 }, clientHeight: { value: 844 } })
const textures = JSON.parse(fs.readFileSync('tests/textures.json'))
global.Image = class {
  set src(s) {
    const name = s.split('?')[0].split('/').at(-1)
    const size = textures[name]
    assert(size, 'Unrecognised texture ' + s)
    ;[this.width, this.height] = size
    queueMicrotask(() => this.onload())
  }
}
const blobmap = new Map()
const info = JSON.parse(fs.readFileSync(base + '/film.json'))
const high = fs.existsSync(base + '/finale.json') && JSON.parse(fs.readFileSync(base + '/finale.json'))
const stream = info.parts
const mode = process.argv[3] || 'local'
const iceberg = high?.parts?.findIndex(([t]) => t >= 58.22)
const testFile = high && high.parts[iceberg + 1][1]
const managedOnly = ['managed','managed-bad','hd-managed'].includes(mode)
const served = new Set()
let mounts = 0,
  received = [],
  uid = 0,
  playCalls = 0,
  netOff = false,
  failures = 0,
  stalled = false
class FakeSource extends w.EventTarget {
  static isTypeSupported() {
    return true
  }
  constructor() {
    super()
    this.readyState = 'open'
    this.until = 0
    this.from = 0
  }
  addSourceBuffer(type) {
    const tape = high && type.includes(high.codec) ? high : info
    const stream = tape.parts
    if (mode === 'bad' || mode === 'managed-bad') throw Error('not supported')
    const buf = new w.EventTarget()
    buf.remove = (a, b) => {
      this.from = b
      queueMicrotask(() => buf.dispatchEvent(new w.Event('updateend')))
    }
    buf.appendBuffer = (b) => {
      const sha = createHash('sha256').update(Buffer.from(b)).digest('hex').slice(0, 24)
      const index = stream.findIndex(([, file]) => file.includes(sha))
      assert(index >= 0)
      if (index > 0) {
        this.until = stream[index + 1]?.[0] || tape.duration || 168
        if (!this.count) this.from = stream[index][0]
        this.count = (this.count || 0) + 1
      }
      received.push(index)
      queueMicrotask(() => buf.dispatchEvent(new w.Event('updateend')))
    }
    return buf
  }
  endOfStream() {
    this.readyState = 'ended'
  }
}
import { createHash } from 'node:crypto'
class Managed extends FakeSource {
  streaming = false
  demand(wantsMedia) {
    this.streaming = wantsMedia
    this.dispatchEvent(new w.Event(wantsMedia ? 'startstreaming' : 'endstreaming'))
  }
}
if (managedOnly) w.ManagedMediaSource = Managed
else if (!['local', 'hd-local'].includes(mode)) w.MediaSource = FakeSource
URL.createObjectURL = (b) => {
  const url = 'blob:test-' + uid++
  blobmap.set(url, b)
  return url
}
URL.revokeObjectURL = (url) => blobmap.delete(url)
for (const el of [...vids, audio]) {
  for (const [k, v] of Object.entries({
    paused: true,
    currentTime: 0,
    duration: 168,
    readyState: 4,
    ended: false,
  }))
    Object.defineProperty(el, k, { value: v, writable: true })
  el.play = async () => {
    if (el !== audio) playCalls++
    if (el !== audio && blocked) {
      blocked = false
      throw new w.DOMException('blocked', 'NotAllowedError')
    }
    el.paused = false
  }
  el.pause = () => {
    el.paused = true
  }
  let src
  Object.defineProperty(el, 'buffered', {
    get: () => ({ length: 1, end: () => src?.until || 168, start: () => src?.from || 0 }),
  })
  el.load = () => {
    if (!el.src) return
    src = blobmap.get(el.src)
    assert(src)
    if (managedOnly) assert.equal(el.hasAttribute('disableremoteplayback'), src instanceof Managed)
    mounts++
    if (src instanceof Blob) assert.equal(src.size, state().hd ? high.size : info.size)
    el.duration = state().hd ? high.duration : 168
    el.currentTime = 0
    el.ended = false
    el.paused = true
    if (src instanceof FakeSource) queueMicrotask(() => src.dispatchEvent(new w.Event('sourceopen')))
    else queueMicrotask(() => el.dispatchEvent(new w.Event('loadedmetadata')))
  }
}
const corrupt = new Map()
if (mode === 'managed' || mode === 'hd-managed') {
  const tape = mode === 'hd-managed' ? high.parts : stream
  const first = mode === 'hd-managed' ? iceberg : 1
  for (const [k, kind] of [[19,'oversized'], [30,'altered'], [47,'truncated']]) {
    corrupt.set(tape[first+k][1], {kind, seen: 0})
  }
}
global.fetch = async (url, opt = {}) => {
  requests.push(url)
  if (url === audio.dataset.src) await trackReady
  const part = url.split('?')[0]
  const badChunk = corrupt.get(part)
  if (badChunk) {
    const attempt = badChunk.seen++
    if (!attempt) {
      const data = fs.readFileSync(base + '/' + part)
      if (badChunk.kind === 'oversized') return new Response(Buffer.concat([data, Buffer.alloc(5)]))
      if (badChunk.kind === 'truncated') return new Response(data.subarray(0, 20))
      data[data.length - 1] ^= 1
      return new Response(data)
    }
    if (attempt === 1) {
      assert.equal(opt.cache, 'reload')
      assert.equal(url, part + '?retry=1')
    }
  }
  if (mode === 'hd-error' && part === testFile && failures++ < 3)
    return new Response('HD not served', { status: 503 })
  if (mode === 'hd-slow' && part === testFile) now += 9400
  if (part === stream[8][1] && !retried) {
    retried = true
    return new Response('truncated')
  }
  if (mode === 'slow' && part === stream[4][1]) now += 11000
  if (mode === 'retry' && part === stream[3][1] && failures++ < 3)
    return new Response('503', { status: 503 })
  if (netOff && part.startsWith('stream/')) throw Error('offline')
  if (part.startsWith('stream/')) {
    if (mode === 'paced') {
      // Concurrent packets under transfer load, with an extra delay at a cut.
      await new Promise((r) => setTimeout(r, part === stream[27][1] ? 210 : 65))
    }
    served.add(part)
  }
  return new Response(fs.readFileSync(base + '/' + part))
}
new Response('1')
// Node's own fetch compiles its HTTP parser on first use. Let that finish
// before hiding WebAssembly from the player.
await new Promise((done) => setTimeout(done, 60))
global.WebAssembly = undefined
vm.runInThisContext(fs.readFileSync(base + '/app.js', 'utf8'), {
  filename: resolve(base, 'app.js'),
  importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER,
})
const { open, shots, state } = w.testFilm
const flush = () => new Promise((ok) => setImmediate(ok))
async function step(ms, freeze = false) {
  now += ms
  for (const el of [audio, ...vids])
    if (!el.paused && !(freeze && el !== audio)) {
      el.currentTime = Math.min(el.duration, el.currentTime + (ms / 1000) * el.playbackRate)
      if (el !== audio && !state().pending && front() && el.buffered.end(0) < el.currentTime - 0.001)
        throw Error('ran out of buffered media at ' + el.currentTime + ' end ' + el.buffered.end(0))
      if (el.currentTime > el.duration - 0.00001) {
        el.currentTime = el.duration
        el.ended = el.paused = true
      }
    }
  const a = frames
  frames = new Map()
  for (const f of a.values()) f(now)
  await flush()
}
async function settle() {
  for (let i = 0; i < 600; i++) {
    await step(0)
    if (!state().pending && (!state().movie || state().failed || front())) return
    await new Promise((ok) => setTimeout(ok, 6))
  }
  throw Error('pending ' + JSON.stringify(state()))
}
for (const el of w.document.querySelectorAll('dialog')) {
  el.showModal = () => el.setAttribute('open', '')
  el.close = () => {
    el.removeAttribute('open')
    el.dispatchEvent(new w.Event('close'))
  }
}
const front = () => vids.find((el) => el.style.opacity === '1')
async function mobileDemand() {
  const ms = blobmap.get(front().src)
  assert(ms instanceof Managed)
  assert(front().hasAttribute('disableremoteplayback'))
  assert(served.size < 16, 'do not prefetch the entire reel before the first gesture')
  const before = ms.count
  ms.demand(true)
  for (let i = 0; i < 80 && ms.count <= before; i++) await new Promise((r) => setTimeout(r, 8))
  assert(ms.count > before, 'managed source did not resume on demand')
  ms.demand(false)
  assert(served.size < 42, 'stop requesting segments when the device has enough media')
}
if (mode === 'climax' || mode === 'climax-hd') {
  support = true
  const hot = mode === 'climax-hd'
  if (hot) $('resolution').click()
  const button = $('climax')
  assert(button && !button.hidden && button.getAttribute('aria-label'))
  assert.equal($('time').max,'168')
  assert.equal(w.testFilm.feature.length,30)
  assert.equal(w.testFilm.shots.length,44)
  const used = requests.length
  button.dispatchEvent(new w.Event('pointerenter'))
  button.click()
  await settle()
  assert.equal(state().t,58.22)
  assert(state().playing && state().movie && !state().pending && !state().failed)
  assert.equal(state().hd,hot)
  assert.equal(front().playbackRate,1)
  assert.equal(front().currentTime,58.22)
  assert.equal($('title').querySelector('b').textContent, shots[29].name)
  assert.equal(webgl,0)
  assert.equal(audio.paused,true)
  assert(!requests.some(x=>x.includes('score.')||x.includes('mesh/')))
  const start = hot ? high : JSON.parse(fs.readFileSync(base+'/film.json'))
  const ice = start.parts.findIndex(([t])=>Math.abs(t-58.22)<1/24)
  assert(ice>0)
  assert(requests.some(x=>x.includes(start.parts[ice][1])))
  for(let i=6;i<ice-1;i++)assert(!requests.some(x=>x.includes(start.parts[i][1])))
  // Exercise every buffered interval. Advancing eight seconds in one tick
  // prevented the simulated MSE source from appending its next fragment.
  for (let i = 0; i < 80; i++) await step(100)
  await step(21.66666)
  assert(Math.abs(state().audio-66.24166666)<.001)
  assert.equal($('title').querySelector('b').textContent, shots[30].name)
  $('openList').click()
  assert.equal($('chapters').children.length,30)
  assert.equal($('chapters').querySelector('[aria-current=true]').querySelector('span').textContent,shots[30].name)
  $('list').querySelector('.exit').click()
  await settle()
  $('free').click()
  await settle()
  assert(state().free && !state().movie)
  assert(Math.abs(state().t-151.42)<.001)
  assert.equal($('time').max,'256')
  $('openList').click()
  assert.equal($('chapters').children.length,44)
  $('list').querySelector('.exit').click()
  $('return').click()
  await settle()
  assert.equal($('time').max,'168')
  assert(Math.abs(state().audio-66.24166666)<.001)
  w.location.hash = '#climax'
  await new Promise(r=>setTimeout(r,25))
  await settle()
  assert.equal(state().t,58.22)
  assert(state().playing && !state().failed)
  console.log('PASS',mode, 'home, ice jump, new collision timing, 3D transfer and #climax')
  process.exit(0)
}
// Exercise user interaction before the background fetch is complete.
assert(!requests.some((x) => x.includes('score.') || x.includes('mesh/')))
if (['large', 'day-hd', 'pre-hd'].includes(mode)) {
  assert(!$('resolution').hidden)
  const desktop = mode === 'large'
  assert.equal($('resolution').getAttribute('aria-pressed'), String(desktop))
  if (!desktop) $('resolution').click()
  assert($('megs').textContent.includes(String(Math.ceil(high.size / 1e6))))
  if (mode === 'pre-hd') $('complete').checked = true
  $('start').click()
  await settle()
  assert(state().hd && state().playing && !state().failed && !$('quality').hidden)
  assert.equal(state().t, 0)
  if (mode === 'pre-hd') {
    assert.equal(blobmap.get(front().src).size, high.size)
    netOff = true
  }
  for (const second of [4.3, 7, 133, 140.99, 113.5, 164.26, 39.5, 0]) {
    open(second, true); await settle()
    assert(state().hd && state().playing && !state().failed)
    assert(Math.abs(state().audio - second) < .001, 'absolute HD timestamp')
  }
  if (mode === 'pre-hd') {
    for(let sec = 0;sec < 168;sec++)await step(1000)
    assert.equal(state().t,168)
    assert.equal(mounts,1)
  } else {
    $('quality').click();await settle()
    assert(!state().hd && state().playing && !state().failed)
    assert(Math.abs(state().audio) < .001)
    w.location.hash='#hd/0'
    await new Promise(r => setTimeout(r, 15))
    await settle()
    assert(state().hd && !state().playing)
    assert.equal(state().t,0)
  }
  console.log('PASS',mode,'full resolution from first frame through final descent and back')
  process.exit(0)
}
if (mode.startsWith('hd')) {
  assert(high && !$('complete').checked)
  const files = new Set(high.parts.map(p => p[1]))
  assert(!requests.some(x => files.has(x)), 'HD must be opt-in')
  const cards = $('highlights').querySelectorAll('.card')
  assert.equal($('highlights').querySelectorAll('.definition').length, 3)
  cards[4].click()
  await settle()
  assert(!state().failed && state().playing, JSON.stringify(state()))
  assert.equal(state().t, 58.22)
  assert(Math.abs(state().audio - state().t) < .001)
  if (mode === 'hd-error' || mode === 'hd-slow') {
    assert(!state().hd && failures === (mode === 'hd-error' ? 3 : 0))
    assert(!$('notice').hidden)
    await step(5500)
    assert(Math.abs(state().t - 63.72) < .001)
    console.log('PASS', mode, 'switch to normal edition at same time')
    process.exit(0)
  }
  assert(state().hd)
  assert(!$('quality').hidden && $('quality').getAttribute('aria-pressed') === 'true')
  assert(requests.some(x => files.has(x)))
  assert.equal(mounts, 1)
  if (managedOnly) await mobileDemand()
  for (let i = 0; i < 110; i++) {
    if (managedOnly) await new Promise((r) => setTimeout(r, 16))
    await step(1000)
  }
  assert.equal(state().t, 168)
  if (mode === 'hd-managed') for (const sample of corrupt.values()) assert.equal(sample.seen, 2, sample.kind)
  assert(!state().failed && !state().playing && !webgl && mounts === 1)
  assert.equal($('depth').textContent, '3,800')
  assert.equal($('gauge').style.opacity, '0')
  for (const [at, alpha] of [[167.63657407, .5], [145.5, 1], [95.04942708, .5], [93.45833333, 0]]) {
    open(at, false)
    await settle()
    assert(Math.abs(Number($('gauge').style.opacity) - alpha) < .001)
    assert.equal($('boost').style.visibility, 'hidden')
    assert.equal($('needle').style.top, $('bar').style.height)
  }
  open(152.06134259, false)
  await settle()
  assert.equal($('boost').style.visibility, 'visible')
  assert.equal($('gauge').style.opacity, '1')
  $('back').click()
  cards[5].click()
  await settle()
  assert.equal(state().t, 146.20833333)
  assert(state().hd)
  $('back').click()
  w.location.hash = '#hd/58.22'
  await new Promise((r) => setTimeout(r, 15))
  await settle()
  assert.equal(state().t, 58.22)
  assert(state().hd && !state().playing && front().paused)
  Object.defineProperty(w.document, 'hidden', { value: false, configurable: true })
  await step(12000, true)
  $('playBtn').click()
  await step(16, true)
  assert(state().hd && !state().pending && state().playing)
  open(109.1, true)
  await settle()
  assert(state().hd && !state().failed)
  assert(Math.abs(state().audio - 109.1) < .001)
  let clipboard
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async text => { clipboard = text } }, configurable: true,
  })
  $('copyTime').click()
  await flush()
  assert.equal(clipboard, 'https://example.com' + path + '#hd/109.1')
  await step(1500)
  assert(Math.abs(state().t - 110.6) < .001 && !$('gauge').hidden)
  if (mode === 'hd-stall') {
    Object.defineProperty(w.document, 'hidden', { value: false, configurable: true })
    await step(800, true)
    assert(state().hd)
    await step(1940, true)
    await settle()
    assert(!state().hd && !state().failed && state().playing)
    assert(Math.abs(state().audio - 110.6) < .001)
    assert.equal(blobmap.size, 1)
    await step(900)
    assert(Math.abs(state().t - 111.5) < .001)
    console.log('PASS stalled HD resumed at same sample in original timeline')
    process.exit(0)
  }
  for (const hd of [false, true]) {
    $('quality').click()
    await settle()
    assert.equal(state().hd, hd)
    assert.equal($('quality').getAttribute('aria-pressed'), String(hd))
    assert(Math.abs(state().audio - 110.6) < .001 && state().playing)
    assert.equal(blobmap.size, 1)
  }
  open(40, false)
  await settle()
  assert(state().hd && !state().failed && $('gauge').hidden)
  assert(Math.abs(state().audio - 40) < .001)
  assert(!$('quality').hidden)
  assert.equal(blobmap.size, 1)
  assert(!requests.some((x) => x.includes('score.') || x.includes('mesh/')))
  console.log('PASS', mode, 'on demand, full descent, seek, key change, time link, rewind into daylight in HD')
  process.exit(0)
}
if (mode === 'direct') {
  blocked = true
  w.location.hash = '#smooth'
  await new Promise((r) => setTimeout(r, 10))
  await settle()
  assert(state().active && !state().playing && front() && !$('retry').hidden)
  assert.equal(blobmap.get(front().src).size, info.size)
  assert(!requests.find((x) => x.includes('score.') || x.includes('mesh/')))
  netOff = true
  $('retry').click()
  for (let sec = 0; sec < 168; sec++) await step(1000)
  assert.equal(state().t, 168)
  assert(!state().failed && !state().playing && !webgl)
  assert.equal(mounts, 1)
  console.log(
    'PASS #smooth direct, user gesture required, then 168s with network cut, single source, no WebGL or sidecar soundtrack'
  )
  process.exit(0)
}
const panel = $('scorePlayer'),
  seek = $('scoreTime')
const cue = (at) => panel.querySelector('[data-cue="' + at + '"]').click()
assert(panel.hidden)
$('listen').click()
assert(!panel.hidden && !audio.paused)
assert.equal(audio.currentTime, 0)
cue('109.1')
assert.equal(audio.currentTime, 109.1)
await step(1000)
audio.dispatchEvent(new w.Event('timeupdate'))
assert.equal($('scoreAt').textContent, '01:50')
resolveTrack()
for (let i = 0; i < 10; i++) await flush()
assert.equal(audio.currentTime, 110.1, 'late background download must not restart preview')
$('scorePlay').click()
assert(audio.paused)
$('listen').click()
assert(!audio.paused && audio.currentTime === 110.1, 'resume preserves audition position')
assert(audio.src.startsWith('blob:'), 'use the fully downloaded soundtrack')
cue('56')
assert.equal(audio.currentTime, 56)
assert(!audio.paused)
cue('19.4')
assert.equal(audio.currentTime, 19.4)
seek.value = '156.5'
seek.dispatchEvent(new w.Event('input'))
assert.equal(audio.currentTime, 156.5)
$('listen').click()
seek.value = '30.4'
seek.dispatchEvent(new w.Event('input'))
assert.equal(audio.currentTime, 30.4)
assert(audio.paused)
$('scorePlay').click()
assert(!audio.paused)
audio.currentTime = 168
audio.paused = true
audio.dispatchEvent(new w.Event('ended'))
assert.equal(seek.value, '168')
$('scorePlay').click()
assert(!audio.paused && audio.currentTime === 0)
$('scoreClose').click()
assert(audio.paused && panel.hidden)
w.location.hash = '#score/109.1'
await new Promise((resolve) => setTimeout(resolve, 12))
assert(
  audio.paused && !panel.hidden && audio.currentTime === 109.1,
  'deep link is cued but never autoplays'
)
const normalPlay = audio.play
audio.play = async () => {
  throw new w.DOMException('autoplay', 'NotAllowedError')
}
$('scorePlay').click()
await flush()
assert.equal($('listen').getAttribute('aria-pressed'), 'false')
audio.play = normalPlay
$('scorePlay').click()
await flush()
assert(!audio.paused && audio.currentTime === 109.1)
console.log(
  'PASS score preview, late preload, seek, pause/resume, ended/restart, route and blocked playback'
)
if (mode === 'tour') {
  support = true
  for (const s of shots) {
    $('openList').click()
    $('chapters').children[s.id].click()
    await settle()
    if (s.id === 0) {
      $('free').click()
      await settle()
      // The film starts 16 frames into the aerial camera. Confirm the
      // film handoff before roaming to frame zero of the intact 3D shot.
      assert(Math.abs(state().t - 16 / 24) < .001)
      $('openList').click()
      assert.equal($('chapters').children.length, 44)
      $('chapters').children[0].click()
      await settle()
    }
    const view = state()
    assert(view.free && !view.movie && !view.failed, JSON.stringify({ s: s.name, view }))
    assert(Math.abs(view.t - s.start) < 0.001)
    assert.equal($('day').hidden, s.key === 'night')
    assert.equal($('night').hidden, s.key !== 'night')
    assert.equal($('title').querySelector('b').textContent, s.name)
    await step(22)
    const times = {
      30: [152.97, 154.49, 154.5, 154.93, 156.44, 154.93],
      32: [167.70, 168.51, 170.90, 165.82],
      34: [182.01, 182.05, 183.32, 184.59, 186.67, 183.32, 181.91],
      37: [201.46, 202.5, 203.608, 203.61, 206, 201.03]
    }[s.id]
    if (times) {
      for (const t of times) {
        await open(t, false, true)
        await settle()
        assert(state().free && !state().failed && state().t === t)
        await step(22)
      }
    }
  }
  console.log('Shader program count', shaderPairs.size)
  assert(shaderPairs.size >= 10)
  assert([...shaderPairs.values()].some(program => JSON.stringify(program).includes('surfaceZ')),
    'The steam ray marcher must compile when seeking to the fracture')
  if (process.env.TITANIC_SHADER_LOG)
    fs.writeFileSync(process.env.TITANIC_SHADER_LOG, JSON.stringify([...shaderPairs.values()]))
  console.log(
    'PASS all 44 3D entries and',
    shaderPairs.size,
    'program pairs · simulated graphics context'
  )
  process.exit(0)
}
if (mode === 'review') {
  assert.equal(shots[7].name, en ? 'Grand Staircase' : '頭等大樓梯')
  assert.equal($('language').textContent.trim(), en ? '繁中' : 'EN')
  assert.equal($('scorePlay').getAttribute('aria-label'), en ? 'Pause score' : '暫停配樂')
  const hashNavigation = async (hash) => {
    w.location.hash = hash
    await new Promise((r) => setTimeout(r, 20))
    await settle()
  }
  const key = (code, type = 'keydown') =>
    w.document.body.dispatchEvent(
      new w.KeyboardEvent(type, { key: code, bubbles: true, cancelable: true })
    )
  $('scoreFilm').click()
  await settle()
  assert.equal(state().t, 109.1)
  assert(!front().paused && audio.paused && panel.hidden)
  await step(530)
  $('openList').click()
  assert(!state().playing && $('list').open)
  $('list').querySelector('.exit').click()
  assert(state().playing && !$('list').open)
  $('openList').click()
  $('chapters').children[11].click()
  await settle()
  assert.equal(state().t, 40)
  assert(state().playing)
  $('copyTime').click()
  await flush()
  assert.equal($('linkField').value, 'https://example.com' + path + '#film/40')
  key('Escape')
  assert($('manualLink').hidden && state().active)
  let clipboard = ''
  Object.defineProperty(navigator, 'clipboard', {
    value: {
      writeText: async (text) => {
        clipboard = text
      },
    },
    configurable: true,
  })
  $('copyTime').click()
  await flush()
  assert.equal(clipboard, 'https://example.com' + path + '#film/40')
  $('playBtn').click()
  key('ArrowLeft')
  await settle()
  assert(Math.abs(state().t - 35) < 0.01 && !state().playing)
  key(' ')
  await step(100)
  assert(state().playing)
  $('back').click()
  assert(!state().active)
  await hashNavigation('#film/144')
  assert(state().active && !state().playing && state().t === 144)
  key(' ')
  await step(400)
  assert(state().playing && front().currentTime > 144)
  $('back').click()
  assert(!state().active)
  await hashNavigation('#film/105.22')
  assert(!state().playing && state().t === 105.22)
  support = true
  $('free').click()
  await settle()
  assert(state().free && !state().movie, JSON.stringify(state()))
  $('openList').click()
  $('chapters').children[7].click()
  await settle()
  assert(state().free && state().t === 39.5 && !state().movie, 'stay in exploration')
  assert(!$('day').hidden && $('night').hidden)
  const stage = $('stage')
  stage.setPointerCapture = () => {}
  function pointer(type, id, x, y) {
    const e = new w.MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true })
    Object.defineProperty(e, 'pointerId', { value: id })
    stage.dispatchEvent(e)
  }
  const cam = w.testFilm.film
  pointer('pointerdown', 1, 40, 200)
  pointer('pointermove', 1, 100, 150)
  await step(20)
  assert(cam.x < 0 && cam.y > 0, 'screen right and up in cabin')
  pointer('pointerdown', 2, 170, 150)
  pointer('pointermove', 2, 240, 150)
  await step(20)
  assert(cam.z < 1, 'spread fingers to zoom in')
  pointer('pointerup', 2, 240, 150)
  pointer('pointerup', 1, 100, 150)
  key('w')
  await step(52)
  await step(50)
  key('w', 'keyup')
  assert(
    cam.move.every(Number.isFinite) && cam.move.some((n) => Math.abs(n) > 0.001),
    'walk through room'
  )
  const move = cam.move.slice()
  $('walk').setPointerCapture = () => {}
  const down = new w.MouseEvent('pointerdown', { clientY: 500, bubbles: true })
  Object.defineProperty(down, 'pointerId', { value: 3 })
  $('walk').dispatchEvent(down)
  await step(50)
  pointer('pointerdown', 4, 10, 30)
  pointer('pointermove', 4, 40, 24)
  pointer('pointerup', 4, 40, 24)
  const before = cam.move.slice()
  await step(50)
  assert.notDeepEqual(before, move)
  assert.notDeepEqual(cam.move, before, 'released look finger must not stop walking')
  pointer('pointerup', 3, 11, 32)
  $('copyTime').click()
  await flush()
  assert.equal(clipboard, 'https://example.com' + path + '#view/39.5')
  $('nextBtn').click()
  await settle()
  assert(state().free && state().t === 45)
  $('time').value = 84
  $('time').dispatchEvent(new w.Event('input'))
  await settle()
  assert(state().free && state().t === 84)
  $('return').click()
  await settle()
  assert(state().movie && state().playing && Math.abs(state().t - w.testFilm.toFilm(84)) < .001)
  for (const link of ['#view/8.4/-0.42,-0.093,0.74', '#view/167.7/0.785,0.094,1.226']) {
    await hashNavigation(link)
    assert(state().free && !state().movie)
    const f = w.testFilm.film
    assert.deepEqual([f.x, f.y, f.z], link.split('/')[2].split(',').map(Number))
    $('copyTime').click()
    await settle()
    assert.equal(clipboard, 'https://example.com' + path + link)
  }
  for (const link of ['#view/8.4/1,2,0', '#view/8.4/0,NaN,1', '#view/39.5/1,1,1']) {
    await hashNavigation(link)
    const f = w.testFilm.film
    assert.deepEqual([f.x, f.y, f.z], [0, 0, 1])
  }
  await hashNavigation('#view/39.5')
  assert(state().free && !state().movie, JSON.stringify(state()))
  const lost = new w.Event('webglcontextlost', { cancelable: true })
  $('day').dispatchEvent(lost)
  await settle()
  assert(lost.defaultPrevented && state().movie && !$('notice').hidden)
  assert.equal(state().t, w.testFilm.toFilm(39.5))
  $('free').click()
  await settle()
  assert(state().free && !state().movie, JSON.stringify(state()))
  key('Escape')
  assert(!state().active)
  $('about').click()
  assert($('notes').open)
  $('notes').querySelector('.exit').click()
  $('all').click()
  assert.equal($('chapters').children.length, 30)
  $('chapters').children[29].click()
  await settle()
  assert(state().playing && state().t === 163.83333333)
  Object.defineProperty(w.document, 'hidden', { value: true, configurable: true })
  w.document.dispatchEvent(new w.Event('visibilitychange'))
  assert(!state().playing && front().paused)
  console.log(
    'PASS same-time cut, menu, 3D chapter continuity, touch, pinch, walking, deep links, clipboard fallback, context recovery, background pause'
  )
  process.exit(0)
}
// Distinguish the deliberately induced failures from unexpected diagnostics.
const originalWarn = console.warn
let networkNotice = false
if (mode === 'retry') {
  console.warn = (...args) => {
    if (args[0]?.network === true && failures === 3) networkNotice = true
    else originalWarn(...args)
  }
}
if (mode === 'forced') $('complete').checked = true
$('start').click()
await settle()
if (mode === 'retry') {
  console.warn = originalWarn
  assert(networkNotice, 'Missing failure notice after the third forced HTTP 503')
  assert(state().failed && !$('retry').hidden && !webgl)
  console.log('PASS forced 503s surface a retry action after three attempts')
  $('retry').click()
  await settle()
}
assert(panel.hidden && audio.paused && front() && !front().paused, 'film owns the soundtrack')
if (mode === 'managed') {
  await mobileDemand()
} else if (mode === 'local' || mode === 'bad' || mode === 'managed-bad' || mode === 'slow' || mode === 'forced') {
  const blob = blobmap.get(front().src)
  assert.equal(
    createHash('sha256')
      .update(Buffer.from(await blob.arrayBuffer()))
      .digest('hex'),
    info.flat
  )
  netOff = true
} else if (mode !== 'paced') {
  for (let j = 0; j < 300 && served.size < stream.length; j++) await new Promise((r) => setTimeout(r, 8))
  assert.equal(served.size, stream.length, 'disconnect only after all distinct packets arrived')
  assert(received.length <= stream.filter(([start]) => start <= 27).length && received.length >= 2)
  netOff = true
}
const initRequests = requests.length
const sourceCount = mounts
const initPlays = playCalls
$('mute').click()
assert(front().muted)
$('mute').click()
assert(!front().muted)
assert.equal(webgl, 0)
let seen = new Set(),
  previous = 0,
  ticks = 0
while (state().playing && ticks++ < 1600) {
  await step(200)
  if (ticks % 5 === 0) await new Promise((r) => setTimeout(r, mode === 'paced' ? 45 : mode === 'managed' ? 15 : 3))
  const cur = state()
  assert(!cur.failed)
  if (cur.pending) await settle()
  if (!cur.playing) break
  assert(cur.t >= previous && cur.t - previous <= 0.21, 'clock ' + cur.t + '/' + previous)
  previous = cur.t
  const v = front()
  assert(v && !v.paused, 'visible and moving ' + cur.t)
  seen.add(w.testFilm.feature.findLast((s) => s.start <= cur.t).id)
  assert(!cur.pending && !cur.free)
  assert.equal($('veil').style.backgroundImage, '')
}
if (mode !== 'paced' && mode !== 'managed') assert.equal(requests.length, initRequests)
assert.equal(mounts, sourceCount)
assert.equal(playCalls, initPlays)
assert.equal(seen.size, 30)
if (received.length)
  assert.deepEqual(
    received,
    stream.map((_, i) => i)
  )
assert.equal(state().t, 168)
assert.equal($('depth').textContent, '3,800')
assert(retried && webgl === 0)
if (mode === 'managed') for (const sample of corrupt.values()) assert.equal(sample.seen, 2, sample.kind)
console.log(
  'continuous',
  seen.size,
  'shots',
  ticks,
  'ticks',
  requests.length,
  'requests',
  blobmap.size,
  'blobs'
)
front().ended = false
open(65, true)
await settle()
await step(800, true)
assert(!$('waiting').hidden && audio.paused)
await step(140)
assert($('waiting').hidden && audio.paused && !front().paused)
$('playBtn').click()
const at = state().t
await step(12000)
assert.equal(state().t, at)
$('playBtn').click()
await step(16,true)
assert(state().playing && !state().pending && !state().failed)
await step(410)
assert(state().t > at)
for (const t of [10, 77, 107, 4, 132, 46, 154]) {
  $('time').value = t
  $('time').dispatchEvent(new w.Event('input'))
}
await settle()
assert.equal(state().t, 154)
await step(200)
assert.equal(state().t, 154.2)
$('rate').click()
await step(200)
assert(Math.abs(state().t - 154.45) < 0.001)
const originalError = console.error
let graphicsUnavailable = false
console.error = (...args) => {
  if (args.join(' ').includes('Error creating WebGL context.')) graphicsUnavailable = true
  else originalError(...args)
}
$('free').click()
await settle()
console.error = originalError
assert(
  graphicsUnavailable && webgl > 0 && state().movie,
  'Simulated WebGL failure should return to the film'
)
support = true
open(39.5, true)
await settle()
$('free').click()
await settle()
assert(state().free && !state().movie && !state().playing)
$('return').click()
await settle()
assert(!state().free && state().movie && state().playing)
blocked = true
open(78, true)
await settle()
assert(!state().playing && !$('retry').hidden, 'blocked video')
$('retry').click()
await step(80)
assert(state().playing && !front().paused)
$('back').click()
assert(!state().active && $('player').hidden && audio.paused)
assert(vids.every((v) => v.paused))
if (managedOnly) assert(vids.every((v) => !v.hasAttribute('disableremoteplayback')))
assert(blobmap.size <= 1)
assert(!requests.find((x) => x.endsWith('.mp4')))
console.log(
  'PASS buffering / pause / rapid seek / speed / no GPU / exploration / autoplay retry / clean exit'
)
process.exit(0)
