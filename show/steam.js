import { program, bind, gpuArray, viewRotation, v3 } from './gpu.js'
import smokeVert from './smoke.vert'
import smoke from './smoke.frag'
import light from './overcast.js'
const { PI, sin, cos, floor, max, min, hypot, exp, pow } = Math
const n = 64
function turbulence(g) {
  // Periodic, different seeds on the three axes. Advected in 3D, never a sprite map.
  const data = new Uint8Array(n * n * n)
  let k = 1912
  for (let i = 0; i < data.length; i++) {
    k = (Math.imul(k, 1664525) + 1013904223) >>> 0
    data[i] = k >>> 24
  }
  const tex = g.createTexture(),
    t = g.TEXTURE_3D
  g.bindTexture(t, tex)
  g.texImage3D(t, 0, g.R8, n, n, n, 0, g.RED, g.UNSIGNED_BYTE, data)
  g.generateMipmap(t)
  g.texParameteri(t, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR)
  g.texParameteri(t, g.TEXTURE_MAG_FILTER, g.LINEAR)
  return tex
}
const count = 85
const outlet = [80.5, 116.5, 152]
const interval = 0.198
export function parcels(t, eye, gust, rows, strength = 1) {
  // Lagrangian puffs with accelerated entrainment and mixing in the apparent wind.
  // The fourth stack provides ventilation and a flue for ancillary spaces. It has
  // no boiler exhaust stream. Modelled in the funnel, not as a fourth coal source.
  let n = 0
  for (let h = 0; h < outlet.length; h++) {
    const track = t / interval + h * 0.314
    for (let i = 0; i < count; i++) {
      const age = (i + track - floor(track)) * interval
      const id = (Math.floor(track) - i) * 68.47 + 3.33 * h
      const a = age + 0.001
      const uptake = 1 - exp(-age * 0.736)
      const heat = 1 - exp(-age * 0.46)
      const v = gust(t - age)
      const advect = age - uptake * 0.829
      const ageNoise = sin(id * 94.74 + age * 0.62)
      const x = outlet[h] + 11.29 * advect + 0.131 * ageNoise
      const y =
        -3.5 * advect +
        0.611 * sin((t - age) * 1.78 + h * 2.3) +
        0.257 * ageNoise +
        heat * (1.277 * sin(t * 0.492 + 0.486 * a + 1.11 * h) + 0.412 * (0.4 + v) * a)
      const z =
        41.82 +
        12.51 * heat +
        0.597 * age +
        0.342 * ageNoise +
        0.59 * sin(id * 0.557) +
        heat * (1.43 * sin(id * 0.731) + 1.475 * cos(age * 0.63 + t * 0.315 + h) +
          1.216 * sin(age * .983 + t * .547 + h * 3.121))
      const r = (2.798 + age * 0.743 + 0.776 * heat * (0.8 + v)) * (1 + 0.151 * sin(id * 74.42))
      const puff = max(0.004, 1 - age / (interval * count))
      const weight =
        strength *
        min(1, age * 3.2) *
        (0.352 + 0.121 * sin(id * 0.24)) *
        (0.92 + 0.57 * v) *
        pow(2.93 / r, 1.452) *
        puff *
        puff
      const j = n++ * 8
      rows[j] = x
      rows[j + 1] = y
      rows[j + 2] = z
      rows[j + 3] = r
      rows[j + 4] = age
      rows[j + 5] = id
      rows[j + 6] = weight
      rows[j + 7] = hypot(x - eye[0], y - eye[1], z - eye[2])
    }
  }
  return n
}
export class Exhaust {
  constructor(g) {
    this.g = g
    this.s = program(g, 'Coal exhaust', smokeVert, light + smoke)
    this.tex = turbulence(g)
    this.vao = g.createVertexArray()
    g.bindVertexArray(this.vao)
    this.quad = gpuArray(g, g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]))
    bind(g, this.quad, 8, [[2, 2, g.FLOAT, false, 0]])
    this.buffer = g.createBuffer()
    bind(g, this.buffer, 32, [
      [0, 4, g.FLOAT, false, 0],
      [1, 4, g.FLOAT, false, 16],
    ])
    for (let i = 0; i < 2; i++) g.vertexAttribDivisor(i, 1)
    this.parcels = new Float32Array(3 * count * 8)
    this.ordered = new Float32Array(this.parcels.length)
    this.index = Array.from({ length: 3 * count }, (_, i) => i)
    g.bufferData(g.ARRAY_BUFFER, this.ordered.byteLength, g.STREAM_DRAW)
    g.bindVertexArray(null)
  }
  draw(c, meet, strength) {
    const p = this.parcels,
      cam = c.camera
    parcels(c.t, cam.pos, (t) => .324 + .152 * sin(.517 * t) + .123 * sin(1.09 * t + .942), p, strength)
    const order = this.index,
      g = this.g
    order.sort((a, b) => p[8 * b + 7] - p[8 * a + 7])
    for (let i = 0; i < order.length; i++) {
      const j = order[i] * 8
      for (let k = 0; k < 8; k++) this.ordered[i * 8 + k] = p[j + k]
    }
    const s = this.s.use()
    s.m('vp', c.vp)
    for (const name of ['keyLight', 'keyPower', 'skyIrradiance']) s.v(name, c.light[name])
    s.v('eye', cam.pos)
    s.f('tick', c.t)
    s.f('exposure', c.light.exposure)
    s.i('linearPlate', +!!c.linearPlate)
    s.i('weather', c.light.weather)
    s.i('moving', c.lite || c.mobile ? 1 : 0)
    s.sampler('eddy', 0, this.tex, g.TEXTURE_3D)
    const rot = viewRotation(v3(cam.pos), v3(cam.at), v3([0, 0, 1])).elements
    s.v('right', rot.slice(0, 3))
    s.v('up', rot.slice(4, 7))
    g.enable(g.BLEND)
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA)
    g.depthMask(false)
    g.bindVertexArray(this.vao)
    g.bindBuffer(g.ARRAY_BUFFER, this.buffer)
    g.bufferSubData(g.ARRAY_BUFFER, 0, this.ordered)
    g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, order.length)
    g.bindVertexArray(null)
    g.depthMask(true)
    g.disable(g.BLEND)
  }
  dispose() {
    this.g.deleteBuffer(this.quad)
    this.g.deleteBuffer(this.buffer)
    this.g.deleteVertexArray(this.vao)
    this.g.deleteTexture(this.tex)
    this.s.destroy()
  }
}
