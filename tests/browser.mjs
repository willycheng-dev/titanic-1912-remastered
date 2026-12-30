// Real pixels in Chromium: npm run test:browser [-- folder for screenshots]
// Uses software WebGL when there is no GPU, so it checks pictures, not speed.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdirSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { serve } from '../scripts/serve.mjs'

const { chromium } = createRequire(import.meta.url)('playwright')
const shots = process.argv[2]
if (shots) mkdirSync(shots, { recursive: true })
const server = createServer(serve)
await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
const site = `http://127.0.0.1:${server.address().port}/`
const serial = process.env.SOFTWARE_GL === '1'
// Headless Linux can also run ANGLE over Mesa without an X server.
const angle = process.env.TEST_ANGLE || 'swiftshader'
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=' + angle,
    ...(angle === 'swiftshader' ? ['--enable-unsafe-swiftshader'] : ['--enable-gpu']),
    '--ignore-gpu-blocklist'],
})
const state = (page) => page.evaluate(() => window.testFilm.state())
const live = (page) =>
  page.waitForFunction(
    () => {
      const s = window.testFilm?.state()
      return s?.active && !s.pending && !s.movie
    },
    null,
    { timeout: serial ? 180000 : 55000 }
  )
// Mean colour of the live canvas, read back through a 2D copy.
const colour = (page) =>
  page.evaluate(() => {
    const from = document.querySelector('#stage canvas:not([hidden])')
    const c = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }).getContext('2d')
    c.drawImage(from, 0, 0, 32, 32)
    const { data } = c.getImageData(0, 0, 32, 32)
    return [0, 1, 2].map((k) => data.filter((_, i) => i % 4 === k).reduce((a, b) => a + b) / 1024)
  })
const inside = async (page, id) => {
  const box = await page.locator(id).boundingBox()
  const { width, height } = page.viewportSize()
  assert(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1, id)
}

const only = process.argv[3]?.split(',')
const cases = {
  async looks(page) {
    // A desktop session may grant clipboard access on click. Refuse it for
    // this one case to exercise the site's manual-copy link intentionally.
    await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async () => { throw new DOMException('Denied', 'NotAllowedError') } }
    }))
    await page.goto(site + '?check#view/8.4')
    await live(page)
    const film = await colour(page)
    await page.click('#looks button:nth-child(2)')
    await page.waitForTimeout(600)
    const blue = await colour(page)
    assert(blue[2] > blue[0] * 2, 'Blueprint is not blue: ' + blue)
    assert(film[0] - blue[0] > 10, 'The look did not change the picture')
    await page.click('#lenses button:nth-child(4)')
    await page.click('#copyTime')
    await page.waitForSelector('#manualLink:not([hidden])')
    assert.match(await page.inputValue('#linkField'), /#view\/8\.4\/\/blueprint-50$/)
    await page.click('#closeLink')
    await page.click('#places button:nth-child(4)')
    await live(page)
    assert.equal((await state(page)).look, 1)
  },
  async clipboard(page) {
    await page.context().grantPermissions(['clipboard-read','clipboard-write'], { origin: site })
    await page.goto(site + '?check')
    await page.evaluate(() => void window.testFilm.open(40, false))
    await page.waitForFunction(() => window.testFilm.state().movie && !window.testFilm.state().pending)
    await page.click('#copyTime')
    await page.waitForFunction(() => !document.querySelector('#notice').hidden)
    assert.match(await page.evaluate(() => navigator.clipboard.readText()), /#(?:film|hd)\/40$/)
    assert(await page.isHidden('#manualLink'))
  },
  async postcard(page) {
    await page.goto(site + '?check#view/39.5//engraving')
    await live(page)
    await inside(page, '#guide')
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('#photo')])
    assert.equal(file.suggestedFilename(), 'titanic-1912-07-engraving.jpg')
    assert(statSync(await file.path()).size > 100000)
    if (shots) await file.saveAs(shots + '/postcard.jpg')
  },
  async tour(page) {
    await page.goto(site + '?check#view/163.3/')
    await live(page)
    await page.click('#tour')
    // On a CPU rasterizer requestAnimationFrame itself can block for
    // seconds at the cut. Poll state independently of the paint callbacks.
    const stateCheck = serial ? { polling: 120, timeout: 150000 } : { timeout: 20000 }
    await page.waitForFunction(() => window.testFilm.state().tour, null, stateCheck)
    const { t } = await state(page)
    await page.waitForFunction((from) => window.testFilm.state().t > from + 0.3, t, stateCheck)
    await page.waitForFunction(() => window.testFilm.state().t >= 179 && window.testFilm.state().tour, null, serial ? stateCheck : { timeout: 30000 })
    await page.click('#tour')
    assert.equal((await state(page)).tour, false)
  },
  async cabinet(page) {
    await page.goto(site)
    await page.click('#cabinetStart')
    for (const [i, name] of ['telegraph', 'bell', 'key'].entries()) {
      await page.click(`#exhibits button:nth-child(${i + 1})`)
      await page.waitForSelector(`#plinth[data-ready=${name}]`, { timeout: 20000 })
      await page.click('#controls button:nth-child(2)')
    }
    await page.waitForFunction(() => /CQD/.test(document.querySelector('#readout').textContent))
    await page.click('#cabinet .exit')
    assert.equal(await page.evaluate(() => document.querySelector('#cabinet').open), false)
  },
  async prologue(page) {
    await page.goto(site + '?check')
    await page.click('#prologueStart')
    await page.waitForTimeout(700)
    if (await page.locator('#prologueSkip').isVisible()) await page.click('#prologueSkip')
    const { active, t } = await state(page)
    assert(active && t < 3)
  },
  async mix(page) {
    await page.goto(site + '?check')
    // The rendered film is the default. The mix is a choice.
    assert.equal(await page.getAttribute('#styles button:nth-child(2)', 'aria-pressed'), 'true')
    await page.evaluate(() => document.querySelector('#cover').dispatchEvent(new Event('load')))
    assert(await page.evaluate(() => document.querySelector('#sketch').hidden && document.querySelector('#divide').hidden))
    await page.click('#styles button')
    await page.waitForFunction(() => !document.querySelector('#sketch').hidden)
    assert.equal(await page.getAttribute('#styles button', 'aria-pressed'), 'true')
    const print = async (t) => {
      await page.evaluate((at) => void window.testFilm.open(at, false), t)
      await page.waitForFunction(() => !window.testFilm.state().pending)
      await page.waitForTimeout(700)
      return page.evaluate(() => {
        const from = document.querySelector('#print')
        return from.hidden ? null : from.width
      })
    }
    assert(await print(1), 'The opening is not drawn')
    assert.equal(await print(80), null)
    await page.click('#styleBtn')
    await inside(page, '#styleList')
    await page.click('#styleList button:nth-child(3)')
    assert(await print(80), 'The chosen look is missing')
    await page.click('#styleBtn')
    await page.click('#styleList button:nth-child(2)')
    assert.equal(await print(1), null)
  },
  // A quiet generated tone stands in for the viewer's own recording.
  async song(page) {
    // Playback controls fade out while a busy host finishes a seek.
    const control = async (selector) => {
      if (await page.locator('#player.sleeping').count()) await page.click('#stage')
      await page.click(selector)
    }
    const rate = 8000, wave = Buffer.alloc(44 + rate * 200 * 2)
    wave.write('RIFF', 0); wave.writeUInt32LE(wave.length - 8, 4); wave.write('WAVEfmt ', 8)
    wave.writeUInt32LE(16, 16); wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22)
    wave.writeUInt32LE(rate, 24); wave.writeUInt32LE(rate * 2, 28); wave.writeUInt16LE(2, 32)
    wave.writeUInt16LE(16, 34); wave.write('data', 36); wave.writeUInt32LE(rate * 400, 40)
    await page.addInitScript(() => {
      const make = document.createElement.bind(document)
      document.createElement = (tag) => (tag === 'audio' ? (window.tune = make(tag)) : make(tag))
      const start = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function (when, from, ...rest) {
        if (this.buffer?.duration === 200) {
          const cue = (window.cue = { when, from, source: this, paused: false })
          const stop = this.stop
          this.stop = function (...args) { cue.paused = true; return stop.apply(this, args) }
        }
        return start.call(this, when, from, ...rest)
      }
    })
    await page.goto(site + '?check')
    await page.click('#listen')
    await page.setInputFiles('#songFile', { name: 'my song.wav', mimeType: 'audio/wav', buffer: wave })
    await page.waitForSelector('#songStart:not([hidden])')
    const audition = () => page.evaluate(() => [
      !document.getElementById('music').paused, !window.tune.paused,
      document.getElementById('listen').getAttribute('aria-pressed'),
    ])
    assert.deepEqual(await audition(), [false, false, 'false'], 'Selecting a file should stop the score')
    await page.click('#scorePlay')
    await page.waitForFunction(() => !document.getElementById('music').paused)
    await page.click('#songEnd')
    await page.waitForFunction(() => !window.tune.paused && window.tune.currentTime > 32)
    assert.deepEqual(await audition(), [false, true, 'false'], 'Overlapping score and local preview')
    await page.click('#scorePlay')
    assert.deepEqual(await audition(), [true, false, 'true'], 'Resuming the score must stop the preview')
    await page.click('#songEnd')
    await page.waitForFunction(() => !window.tune.paused)
    await page.click('#scoreClose')
    assert.deepEqual(await audition(), [false, false, 'false'], 'Closing the panel must silence both sources')
    await page.waitForFunction(() => !!localStorage.getItem('titanic-song'))
    await page.reload()
    await page.click('#listen')
    await page.waitForSelector('#songStart:not([hidden])')
    assert.equal(await page.textContent('#songAt'), '0:32')
    await page.click('#start')
    const heard = () => page.evaluate(() => {
      const cue = window.cue
      const t = document.querySelector('#reel').currentTime
      const at = cue ? cue.from + (cue.source.context.currentTime - cue.when) : window.tune.currentTime
      return { gap: at - 32 - t, paused: window.tune.paused && (!cue || cue.paused),
        film: document.querySelector('#reel').muted, t }
    })
    await page.waitForFunction(() => window.testFilm.state().t > 2, null, { timeout: 30000 })
    const now = await heard()
    assert(!now.paused && now.film && Math.abs(now.gap) < 0.4, JSON.stringify(now))
    await control('#mute')
    assert((await heard()).paused)
    await control('#mute')
    await page.waitForFunction(() => !window.tune.paused || window.cue?.paused === false)
    await control('#playBtn')
    assert((await heard()).paused)
    await page.keyboard.press('Escape')
    await page.click('#listen')
    await page.click('#songScore')
    await page.click('#start')
    await page.waitForFunction(() => window.testFilm.state().t > 0.5, null, { timeout: 30000 })
    const score = await heard()
    assert(score.paused && !score.film, 'The original score did not return')
  },
  async phone(page) {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(site + 'en.html?check#view/8.4')
    await live(page)
    await page.click('#guideBtn')
    await inside(page, '#guide')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  },
}
let failed = 0
// Two pages at a time: software rendering already uses every core.
const queue = Object.entries(cases).filter(([name]) => !only || only.includes(name)).values()
const worker = async () => {
  for (const [name, run] of queue) {
    const started = Date.now()
    const page = await browser.newPage({ viewport: { width: 960, height: 620 }, acceptDownloads: true })
    if (serial) page.setDefaultTimeout(210000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => /shader|WebGLProgram|GL_INVALID/i.test(m.text()) && errors.push(m.text()))
    try {
      if (serial) console.log('Testing', name, 'via', angle)
      await run(page)
      assert.deepEqual(errors, [])
      console.log('✓', name, Date.now() - started + ' ms')
    } catch (e) {
      failed++
      console.log('✗', name, e.message, errors)
    }
    if (shots) await page.screenshot({ path: `${shots}/${name}.png` }).catch(() => {})
    await page.close()
  }
}
await Promise.all(serial ? [worker()] : [worker(), worker()])
await browser.close()
server.close()
process.exit(failed ? 1 : 0)
