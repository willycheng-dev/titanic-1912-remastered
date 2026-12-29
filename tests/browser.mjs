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
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const state = (page) => page.evaluate(() => window.testFilm.state())
const live = (page) =>
  page.waitForFunction(
    () => {
      const s = window.testFilm?.state()
      return s?.active && !s.pending && !s.movie
    },
    null,
    { timeout: 55000 }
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
    await page.waitForFunction(() => window.testFilm.state().tour, null, { timeout: 20000 })
    const { t } = await state(page)
    await page.waitForFunction((from) => window.testFilm.state().t > from + 0.3, t, { timeout: 20000 })
    await page.waitForFunction(() => window.testFilm.state().t >= 179, null, { timeout: 30000 })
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
    const rate = 8000, wave = Buffer.alloc(44 + rate * 200 * 2)
    wave.write('RIFF', 0); wave.writeUInt32LE(wave.length - 8, 4); wave.write('WAVEfmt ', 8)
    wave.writeUInt32LE(16, 16); wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22)
    wave.writeUInt32LE(rate, 24); wave.writeUInt32LE(rate * 2, 28); wave.writeUInt16LE(2, 32)
    wave.writeUInt16LE(16, 34); wave.write('data', 36); wave.writeUInt32LE(rate * 400, 40)
    await page.addInitScript(() => {
      const make = document.createElement.bind(document)
      document.createElement = (tag) => (tag === 'audio' ? (window.tune = make(tag)) : make(tag))
    })
    await page.goto(site + '?check')
    await page.click('#listen')
    await page.setInputFiles('#songFile', { name: 'my song.wav', mimeType: 'audio/wav', buffer: wave })
    await page.waitForSelector('#songStart:not([hidden])')
    await page.click('#songEnd')
    await page.waitForTimeout(400)
    await page.reload()
    await page.click('#listen')
    await page.waitForSelector('#songStart:not([hidden])')
    assert.equal(await page.textContent('#songAt'), '0:32')
    await page.click('#start')
    const heard = () => page.evaluate(() => ({
      gap: window.tune.currentTime - 32 - window.testFilm.state().t,
      paused: window.tune.paused, film: document.querySelector('#reel').muted, t: window.testFilm.state().t,
    }))
    await page.waitForFunction(() => window.testFilm.state().t > 2, null, { timeout: 30000 })
    const now = await heard()
    assert(!now.paused && now.film && Math.abs(now.gap) < 0.4, JSON.stringify(now))
    await page.click('#mute')
    assert((await heard()).paused)
    await page.click('#mute')
    await page.waitForFunction(() => !window.tune.paused)
    await page.click('#playBtn')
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
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => /shader|WebGLProgram|GL_INVALID/i.test(m.text()) && errors.push(m.text()))
    try {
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
await Promise.all([worker(), worker()])
await browser.close()
server.close()
process.exit(failed ? 1 : 0)
