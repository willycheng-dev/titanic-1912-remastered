import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { berg, lens } from '../show/contact.mjs'
import { midship } from '../show/descent.mjs'

// Reconstruct the actual eye from the orbit parameters passed to Three.
function eye({ target: [x, y, z], d, yaw, pitch, field, roll }) {
  assert([x, y, z, d, yaw, pitch, field, roll].every(Number.isFinite))
  assert(field > 12 && field < 124 && d > 0)
  const q = d * Math.cos(pitch)
  return [x + q * Math.sin(yaw), y + q * Math.cos(yaw), z + d * Math.sin(pitch)]
}
function distance(a, b) {
  return Math.hypot(...a.map((v, i) => v - b[i]))
}
const aspects = [1920 / 816, 16 / 9, 4 / 3, 1, 390 / 844, 9 / 21]
const dive = 157.22 - 163.22 + 17
const crane = 160.08 - 163.22 + 17
assert.equal(dive, 11)
assert(eye(lens(dive))[2] < -1.94)
assert(eye(lens(crane))[2] >= 89)
assert(eye(lens(crane - .0001))[2] < -4.67)
const poses = []
let checks = 0
for (let i = 0; i < 720; i++) {
  const t = dive + i / 120
  const frame = lens(t)
  poses.push(frame)
  const location = eye(frame)
  if (t < crane) {
    assert(location[2] < -1.9 && location[2] > -4.69)
    assert(location[1] > 11.6 && location[1] < 16.9)
  } else assert(location[2] > 89 && location[2] < 106)
  if (i && (t < crane || t - 1 / 120 >= crane)) {
    assert(distance(location, eye(poses[i - 1])) < .45)
    assert(Math.abs(frame.roll - poses[i - 1].roll) < .001)
  }
  for (const aspect of aspects) {
    const centered = lens(t, aspect)
    const zoom = lens(t, aspect, 0, 0, .36)
    assert(zoom.field < centered.field || zoom.d < centered.d)
    for (const [spin, tilt, scale] of [[-2.72, 1.37, 2], [.72, -1.37, .36], [3.14, 0, 1], [0, 0, 1]]) {
      const position = eye(lens(t, aspect, spin, tilt, scale))
      if (t < crane) assert(distance(position, location) < 1e-9)
      checks++
    }
  }
}
for (let i = poses.length - 1; i >= 0; i--) assert.deepEqual(lens(dive + i / 120), poses[i])
console.log('PASS dive, crane, portrait framing, pan, zoom and reverse seeks', checks)

// Optional cross-check with the native survey. Zero extra download in the app.
if (process.argv[2]?.endsWith('/beam')) {
  const buf = readFileSync(process.argv[2])
  const beam = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4)
  let error = 0
  for (let i = 0; i / 120 < 2.86; i++) {
    const u = i / 120 / 2.86, a = .7 * u + .3 * u * u * (3 - 2 * u)
    const x = berg(11 + i / 120)[0] - 27 + 2.38 * a + 6.8
    const n = (x + midship) * 4, k = Math.floor(n)
    const y = beam[k] + (n - k) * (beam[k + 1] - beam[k]) + 1.05 - .11 * a
    error = Math.max(error, distance(poses[i].target, [x, y, -2.91 + .25 * a]))
  }
  console.log('Peak starboard survey difference in metres', error)
  assert(error < .005)
}
