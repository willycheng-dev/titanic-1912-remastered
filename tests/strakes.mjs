import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { peeledShell } from '../show/strakes.mjs'
const points = []
for (const sign of [-1,1]) {
  peeledShell(sign, (a,b,c,d,tint,rim) => {
    assert(tint.length === 4 && tint.every(x => Number.isInteger(x) && x >= 0 && x <= 255))
    for (const v of [a,b,c,d]) {
      assert(v.every(Number.isFinite))
      assert(Math.abs(v[0]) < 4 && Math.abs(v[1]) < 17 && v[2] >= -11 && v[2] < 17)
    }
    if (!rim) for (const v of [a,b,c,a,c,d]) points.push(...v)
  })
}
assert(points.length > 60000)
console.log('Peeled shell', points.length / 9, 'triangles')
if (process.argv[2]?.endsWith('.bin')) {
  const ref = readFileSync(process.argv[2])
  assert.equal(ref.length, points.length * 4)
  let delta = 0
  for (let i=0; i<points.length; i+=3) {
    const e = Math.hypot(...[0,1,2].map(n => points[i+n] - ref.readFloatLE(4*(i+n))))
    delta = Math.max(delta,e)
  }
  console.log('Maximum distance from native geometry in metres',delta)
  assert(delta < .0001)
}
