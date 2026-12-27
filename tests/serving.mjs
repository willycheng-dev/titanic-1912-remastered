// Exercise the actual HTTP handler on files without binding any port.
import { serve } from '../scripts/serve.mjs'
import { readFileSync } from 'node:fs'
import { Writable } from 'node:stream'
import { once } from 'node:events'
import assert from 'node:assert/strict'

async function request(url, method = 'GET', range) {
  const chunks = []
  const result = new Writable({
    write(b, _, done) {
      chunks.push(b)
      done()
    },
  })
  result.writeHead = (status, headers) => Object.assign(result, { status, headers })
  const finished = once(result, 'finish')
  serve({ url, method, headers: { range } }, result)
  await finished
  result.body = Buffer.concat(chunks)
  return result
}
for (const url of ['/', '/en.html', '/style.css?v=update', '/app.js', '/camera.js', '/credits.txt']) {
  const r = await request(url)
  assert.equal(r.status, 200)
  assert.equal(r.headers['Content-Length'], r.body.length)
}
const sample = readFileSync('dist/score.m4a')
const head = await request('/score.m4a', 'HEAD')
assert.equal(head.headers['Content-Length'], sample.length)
assert.equal(head.body.length, 0)
for (const [range, expected] of [
  ['bytes=0-1', sample.subarray(0, 2)],
  ['bytes=-417', sample.subarray(-417)],
  [`bytes=${sample.length - 174}-`, sample.subarray(-174)],
  ['bytes=343-1302', sample.subarray(343, 1303)],
]) {
  const r = await request('/score.m4a?v=abc', 'GET', range)
  assert.equal(r.status, 206)
  assert.equal(r.headers['Content-Type'], 'audio/mp4')
  assert(r.body.equals(expected))
}
assert.equal((await request('/score.m4a', 'GET', 'bytes=99999999-')).status, 416)
assert.equal((await request('/score.m4a', 'GET', 'bytes=-0')).status, 416)
assert.equal((await request('/', 'POST')).status, 405)
for (const url of ['/node_modules', '/.git/config', '/%2e%2e/src/app.js', '/nonexistent', '/%ZZ']) {
  assert.equal((await request(url)).status, 404, url)
}
const { parts } = JSON.parse(readFileSync('dist/film.json'))
const first = await request('/' + parts[1][1])
assert.equal(first.body.subarray(0, 4).toString(), 'RMS8')
assert.equal(first.headers['Content-Length'], parts[1][2] + 4)
console.log(
  'Local server handler verified: both languages, content types, byte ranges and file boundaries.'
)
