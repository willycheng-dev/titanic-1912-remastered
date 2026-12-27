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
const queue = Object.entries(cases).values()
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
