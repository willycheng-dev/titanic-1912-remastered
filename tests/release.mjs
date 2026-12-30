import assert from 'node:assert/strict'
import { readFileSync, readdirSync, lstatSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { createHash } from 'node:crypto'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import { disaster, joint, reach, touchdown, bed, midship } from '../show/descent.mjs'

import { pictureCap, featureHD } from '../src/quality.js'

const panels = [720, 1080, 1440].map(height => ({ width: height * 16 / 9, height }))
const upright = panels.map(({width,height}) => ({width:height, height:width}))
assert.equal(pictureCap(panels, 360, 725, 3, false), 0)
assert.equal(pictureCap(panels, 412, 812, 3.5, false), 1)
assert.equal(pictureCap(upright, 412, 812, 3.5, false), 2)
assert.equal(pictureCap(upright, 412, 630, 3, false), 1)
assert.equal(pictureCap(panels, 880, 412, 3.5, false), 2)
assert.equal(pictureCap(panels, 1920, 1080, 1, false), 1)
assert.equal(pictureCap(panels, 3840, 2160, 2, true), 0)
assert.equal(pictureCap([], 400, 700, 3, false), -1)

assert.equal(featureHD(412, 892, 3.5, { effectiveType: '4g', downlink: 10 }), true)
assert.equal(featureHD(412, 892, 3.5, { saveData: true }), false)
assert.equal(featureHD(412, 892, 3.5, { downlink: 4.2 }), false)
assert.equal(featureHD(412, 892, 3.5, { effectiveType: '3g' }), false)
assert.equal(featureHD(960, 320, 1), false)
assert.equal(featureHD(360, 760, 2), false)
assert.equal(featureHD(360, 760, 3), true)

const dir = resolve(process.argv[2] || 'dist')
const file = (name) => readFileSync(join(dir, name))
const hash = (b) => createHash('sha256').update(b).digest('hex')
const seen = new Set()
function checked(name) {
  const data = file(name)
  seen.add(name)
  return data
}
const info = JSON.parse(checked('film.json'))
const models = JSON.parse(readFileSync('src/models.json'))
const code = checked('app.js').toString()
const cam = checked('camera.js')
assert(code.includes('camera.js?v=' + hash(cam).slice(0, 12)))
const cabinet = checked('cabinet.js')
assert(code.includes('cabinet.js?v=' + hash(cabinet).slice(0, 12)))
for (const name of ['telegraph', 'bell', 'key']) {
  const glb = checked(`instruments/${name}.glb`)
  assert.equal(glb.toString('latin1', 0, 4), 'glTF')
  assert.equal(glb.readUInt32LE(8), glb.length)
  assert(cabinet.includes(`instruments/${name}.glb?v=` + hash(glb).slice(0, 12)))
}
const englishNames = JSON.parse(readFileSync('src/copy/shots.en.json'))
assert.equal(englishNames.length, 44)
for (const entry of ['index.html', 'en.html']) {
  const html = checked(entry).toString()
  const en = entry === 'en.html'
  assert(!html.includes('{{') && !html.includes('MB_SIZE'))
  const { document: d } = new JSDOM(html).window
  assert.equal(d.querySelector('[name="twitter:card"]').content, 'summary_large_image')
  assert.equal(d.querySelector('[property="og:url"]').content,
    'https://willycheng-dev.github.io/titanic-1912-remastered/' + (en ? 'en.html' : ''))
  const social = d.querySelector('[property="og:image"]').content
  assert.equal(d.querySelector('[name="twitter:image"]').content, social)
  const share = new URL(social)
  const imageName = share.pathname.split('titanic-1912-remastered/')[1]
  assert(['films/share.jpg', 'cover.jpg'].includes(imageName))
  assert.equal(share.searchParams.get('v'), hash(checked(imageName)).slice(0, 12))
  const ids = [...d.querySelectorAll('[id]')].map((el) => el.id)
  assert.equal(new Set(ids).size, ids.length)
  assert.equal(d.documentElement.lang, en ? 'en' : 'zh-Hant')
  assert.equal(d.querySelector('#language').getAttribute('href'), en ? 'index.html' : 'en.html')
  for (const el of d.querySelectorAll('[aria-controls],[aria-labelledby]')) {
    assert(d.getElementById(el.getAttribute('aria-controls') || el.getAttribute('aria-labelledby')))
  }
  for (const btn of d.querySelectorAll('button')) {
    assert(
      btn.textContent.trim() || btn.getAttribute('aria-label') || btn.getAttribute('title'),
      'Missing accessible name: ' + btn.id
    )
  }
  for (const el of d.querySelectorAll('img')) assert(el.hasAttribute('alt'))
  for (const el of d.querySelectorAll('[href],[src],[data-src],[srcset]')) {
    for (const prop of ['href', 'src', 'data-src', 'srcset']) {
      const url = el.getAttribute(prop)
      if (!url) continue
      // A link the visitor may follow is fine. Loading anything from elsewhere is not.
      if (el.matches('a[target=_blank][rel=noopener]') && url.startsWith('https://')) continue
      if (url[0] === '#') {
        assert(d.getElementById(url.slice(1)), url)
        continue
      }
      assert(!url.startsWith('/') && !url.includes('..') && !url.includes('://'), url)
      const [name, sig] = url.split('?v=')
      const bytes = checked(name)
      if (sig) assert.equal(hash(bytes).slice(0, 12), sig, name)
    }
  }
  const cues = [...d.querySelectorAll('[data-cue]')].map((b) => Number(b.dataset.cue))
  assert.deepEqual(cues, [0, 19.4, 56, 109.1])
  for (const range of d.querySelectorAll('#time, #scoreTime')) assert.equal(range.max, '168')
  for (const key of ['#scorePlayer h2', '#notes h3[lang=en]'])
    assert(
      checked('credits.txt')
        .toString()
        .toLowerCase()
        .includes(d.querySelector(key).textContent.toLowerCase())
    )
  assert.equal(d.querySelector('#music').dataset.src, d.querySelector('[download]').getAttribute('href'))
  assert(!/\p{Script=Han}/u.test(d.querySelector('#hero').textContent) === en)
}
for (const [name, key] of Object.entries(models.hashes)) {
  if (name.endsWith('.webp')) assert.equal(hash(checked(name)).slice(0, 12), key, name)
}
for (const list of Object.values(models.chunks))
  for (const [name, size] of list) {
    const b = checked(name)
    assert.equal(b.length, size)
    assert.equal(b.subarray(0, 4).toString(), 'RMS5')
    assert.equal(name, 'mesh/' + hash(b).slice(0, 24) + '.bin')
  }
assert.equal(checked('three-license.txt').toString().includes('MIT'), true)
assert(checked('fonts/OFL.txt').toString().includes('SIL OPEN FONT LICENSE'))
const stars = JSON.parse(checked('review/sky1912.json'))
assert.equal(stars.directions.length, 5530)
assert.match(stars.license, /by-sa\/4.0/)
const programme = JSON.parse(readFileSync('tests/timeline.json'))
for (let i = 0; i < 44; i++) {
  const still = checked('stills/' + String(i).padStart(2, '0') + '.jpg')
  assert.equal(still.readUInt16BE(), 0xffd8)
  assert(code.includes(hash(still).slice(0, 12)), 'Programme has stale image ' + i)
}
const part = ([, name, size]) => {
  const bytes = checked(name)
  assert.equal(bytes.length - 4, size)
  assert.equal(bytes.subarray(0, 4).toString(), 'RMS8')
  const b = bytes.subarray(4)
  assert.equal(name, 'stream/' + hash(b).slice(0, 24) + '.bin')
  assert(code.includes(name), name)
  return b
}
assert.equal(info.local.skips.length + 1, info.parts.length)
assert.equal(info.parts.length, 103)
assert.equal(info.quality,'sd')
assert.equal(info.duration,168)
assert.equal(info.width,960)
assert.equal(info.height,408)
const stream = info.parts.map(part)
assert.equal(hash(Buffer.concat(stream)), info.stream)
const flat = Buffer.concat([
  part(info.local.header),
  ...stream.slice(1).map((b, i) => b.subarray(info.local.skips[i])),
])
assert.equal(flat.length, info.size)
assert.equal(hash(flat), info.flat)
if (readdirSync(dir).includes('finale.json')) {
  const hd = JSON.parse(checked('finale.json'))
  assert.equal(hd.start, 0)
  assert.equal(hd.origin, 0)
  assert.equal(hd.quality, 'hd')
  assert.equal(hd.origin + hd.duration, 168)
  assert.equal(hd.width, 1920)
  assert.equal(hd.height, 816)
  assert.equal(hd.codec, 'avc1.640029')
  assert.equal(hd.local.skips.length + 1, hd.parts.length)
  assert.equal(hd.parts.length, 186)
  const segments = hd.parts.map(part)
  assert(Math.max(...segments.map(b => b.length)) < 1000000)
  assert.equal(hash(Buffer.concat(segments)), hd.stream)
  const local = Buffer.concat([
    part(hd.local.header),
    ...segments.slice(1).map((b, i) => b.subarray(hd.local.skips[i])),
  ])
  assert.equal(local.length, hd.size)
  assert.equal(hash(local), hd.flat)
  console.log('Verified full-length HD, streamed and local formats, audio sample', Math.round(hd.origin * 48000))
}
const trailer = checked('trailer.html').toString()
const trailerJS = checked('trailer.js').toString()
assert(checked('hls-license.txt').toString().includes('Apache License'))
const library = hash(checked('hls.js')).slice(0, 12)
for (const bundle of [trailerJS, code]) assert(bundle.includes('hls.js?v=' + library))
const names = readdirSync(dir).includes('films') ? readdirSync(join(dir, 'films')) : []
const programme60 = JSON.parse(readFileSync('src/tour.json'))
assert.equal(programme60.length, 55)
assert.equal(new Set(programme60.map(([i]) => i)).size, 44)
for (const [n, [, at, key]] of programme60.entries()) {
  if (n > 0) assert(at > programme60[n - 1][1])
  assert(Math.abs(at * 60 - Math.round(at * 60)) < 0.0001)
  if (n >= 29) assert.equal(key, 'n' + String(n - 28).padStart(2, '0'))
}
const filmFile = (path) => {
  assert.match(path, /^[-a-z0-9]+\.(?:m3u8|mp4|jpg)$/)
  return checked('films/' + path)
}
const jpeg = (path) => assert.equal(filmFile(path).readUInt16BE(), 0xffd8)
const seconds = (d, n) => Math.abs(d - n / 60)
function inspectPlaylist(key, frames, visual) {
  const text = filmFile(key + '.m3u8').toString()
  assert.match(text, /#EXT-X-PLAYLIST-TYPE:VOD/)
  assert.match(text, /#EXT-X-ENDLIST/)
  const init = /#EXT-X-MAP:URI="([^"]+)"/.exec(text)[1]
  assert.equal(init, key + '-init.mp4')
  const header = filmFile(init)
  assert(header.includes('moov') && header.includes(visual ? 'avc1' : 'mp4a'))
  const rows = [...text.matchAll(/#EXTINF:([\d.]+),\n([^\n]+)/g)]
  // A priming-only 21 ms AAC tail can keep the last video frame waiting forever.
  assert.equal(rows.length, Math.ceil(frames / 120), key + ' segment count')
  let duration = 0, count = 0
  for (const [i, [, seconds, name]] of rows.entries()) {
    assert.equal(name, key + '-' + String(i).padStart(3, '0') + '.mp4')
    const data = filmFile(name)
    const trun = data.indexOf('trun')
    assert(data.includes('moof') && trun > 0 && data.includes('mdat'))
    const samples = data.readUInt32BE(trun + 8)
    assert(samples > 0)
    if (visual) {
      assert.equal(samples, Math.min(120, frames - count))
      assert(Math.abs(samples - seconds * 60) < 0.01)
    }
    count += samples
    duration += Number(seconds)
  }
  if (visual) assert.equal(count, frames)
  assert(seconds(duration, frames) < (visual ? 0.0001 : 0.036), key + ' length ' + duration)
}
for (const [v, frames] of [['tour', 12229], ['promo', 4800]]) {
  const exists = names.includes(v + '.m3u8')
  const home = new JSDOM(file('index.html').toString()).window.document
  assert.equal(Boolean(home.querySelector('[data-film=' + v + ']')), exists)
  if (!exists) continue
  jpeg(v + '.jpg')
  if (v === 'tour') for (const [, , key] of programme60) { if (key) jpeg(key + '.jpg') }
  if (v === 'promo') jpeg('share.jpg')
  const audio = ['score', 'effects']
  for (const n of audio) inspectPlaylist(v + '-' + n, frames, false)
  assert.notEqual(hash(filmFile(v + '-score-000.mp4')), hash(filmFile(v + '-effects-000.mp4')))
  for (const tier of [720, 1080, 1440]) inspectPlaylist(v + '-' + tier, frames, true)
  for (const k of [0, 1]) {
    const name = v + (k ? '-fx' : '') + '.m3u8'
    const manifest = filmFile(name)
    const text = manifest.toString()
    assert.equal(text.match(/#EXT-X-STREAM-INF:/g).length, 3)
    assert(text.includes('URI="' + v + '-' + audio[k] + '.m3u8"'))
    for (const u of [720, 1080, 1440]) {
      const w = u * 16 / 9
      assert(text.includes('RESOLUTION=' + (v === 'tour' ? w + 'x' + u : u + 'x' + w) + ',FRAME-RATE=60.000'))
      assert(text.includes('\n' + v + '-' + u + '.m3u8\n'))
    }
    assert(code.includes(name + '?v=' + hash(manifest).slice(0, 12)))
  }
}
for (const [, name] of trailer.matchAll(/(?:src|poster|content)="(?:https:[^"]*remastered\/)?(films\/[^"?]+)/g))
  assert(seen.has(name), 'Trailer page needs ' + name)
for (const name of readdirSync(dir, { recursive: true })) {
  const stat = lstatSync(join(dir, name))
  assert(!stat.isSymbolicLink(), name)
  if (stat.isDirectory()) continue
  assert(seen.has(name.split('\\').join('/')), 'Unused file: ' + name)
  assert(stat.size > 0 && stat.size < 25 * 1024 * 1024, name)
}
console.log(
  'Verified both pages, links, names, texture keys, star catalogue and both media layouts. Files:',
  seen.size
)
const out = await build({ entryPoints: ['src/cuts.js'], write: false, bundle: true, format: 'esm' })
const { shots, shotPose, shotAt, sim } = await import(
  'data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].contents).toString('base64')
)
assert.equal(shots.length, 44)
assert.equal(midship, 134.55)
assert.equal(bed, 3800)
assert.deepEqual(
  shots.map((s) => [s.start, s.end, s.name]),
  programme
)
for (const s of shots) {
  assert.equal(shotAt(s.start).id, s.id)
  assert.equal(shotAt(s.end - 0.001).id, s.id)
  for (const name of s.parts) assert(models.chunks['bell/yard/' + name + '.geo.gz'], name)
  if (s.key === 'night') continue
  for (const ar of [320 / 568, 390 / 844, 1, 16 / 9, 844 / 390, 2.35]) {
    let prior = null
    for (let i = 0; i <= 16; i++) {
      const { pos, at, fov } = shotPose(s, s.start + ((s.end - s.start) * i) / 16, ar)
      const sample = [...pos, ...at, fov]
      assert(sample.every(Number.isFinite), s.name)
      assert(fov > 0 && fov < 150)
      if (prior)
        assert(
          sample.some((x, k) => Math.abs(x - prior[k]) > 1e-7),
          s.name
        )
      prior = sample
    }
  }
}
let prev = -1,
  firstContact
for (let n = 0; n <= 25600; n++) {
  const t = n / 100
  if (t < 163.22) continue
  const x = sim(t)
  const s = disaster(x)
  const bow = joint(s.bow),
    stern = joint(s.stern)
  const d = s.depth + reach(s.bow[2])
  if (x <= touchdown) {
    assert(Math.hypot(bow[0] - stern[0], bow[1] - stern[1]) < 1e-7)
    assert.equal(s.release, 0)
  }
  assert(d <= bed + 0.00001)
  assert(s.sternDepth + reach(s.stern[2], 1) <= bed + 0.00001)
  if (d >= bed - 0.001 && !firstContact) firstContact = t
  assert(d >= prev - 0.05, 'Depth jumped at ' + t)
  prev = d
}
assert(Math.abs(firstContact - 239) < 0.06)
assert.equal(Math.round(prev), 3800)
console.log('44 chapter boundaries, six aspect ratios, aft hinge and 3,800 m landing verified.')
