import { program, gpuArray, bind } from './gpu.js'
import light from './overcast.js'
import vertex from './sea.vert'
import fragment from './sea.frag'
import waves from './waves.glsl'
import octaves from './octave.glsl'
import spectra from './spectral.glsl'
import { SpectralAtlas } from './spectral.js'
const swell = waves + '\n' + octaves + '\n' + spectra
import air from './chine.vert'
import film from './chine.frag'
function flow(g) {
  const a = new Uint8Array(512 * 512 * 4)
  let state = 1912
  for (let j = 0; j < a.length; j++) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    a[j] = state >>> 24
  }
  const tex = g.createTexture(),
    T = g.TEXTURE_2D
  g.bindTexture(T, tex)
  g.texImage2D(T, 0, g.RGBA, 512, 512, 0, g.RGBA, g.UNSIGNED_BYTE, a)
  g.generateMipmap(T)
  g.texParameteri(T, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR)
  return tex
}
export class Sea {
  constructor(g,initial) {
    this.g = g
    this.s = program(g, 'Atlantic', swell + vertex, light + swell + fragment, initial)
    this.tex = flow(g)
    this.bank = [this.grid(460, 180), this.grid(184, 80)]
  }
  grid(w, h) {
    const g = this.g
    let coords = new Float32Array((w + 1) * (h + 1) * 2),
      index = new Uint32Array(w * h * 6)
    for (let i = 0, j = 0, k = 0; i <= w; i++)
      for (let s = 0; s <= h; s++) {
        let a = (i / w) * 2 - 1,
          b = (s / h) * 2 - 1
        coords[j++] = a
        coords[j++] = b
        if (i === w || s === h) continue
        let n = i * (h + 1) + s,
          m = n + h + 1
        index[k++] = n
        index[k++] = m
        index[k++] = n + 1
        index[k++] = n + 1
        index[k++] = m
        index[k++] = m + 1
      }
    const vao = g.createVertexArray()
    g.bindVertexArray(vao)
    const v = gpuArray(g, g.ARRAY_BUFFER, coords)
    bind(g, v, 8, [[0, 2, g.FLOAT, false, 0]])
    const i = gpuArray(g, g.ELEMENT_ARRAY_BUFFER, index)
    g.bindVertexArray(null)
    return { vao, v, i, n: index.length }
  }
  draw(court) {
    const g = this.g,
      s = this.s.use()
    court.environment(s)
    s.f('focusPx', court.focusPx)
    s.f('gust', Math.max(-0.1, court.worldLight?.gust ?? 0.35))
    s.sampler('grain', 2, this.tex)
    this.atlas ??= new SpectralAtlas(g)
    this.atlas.light(g, s, court.t)
    // Allocate most samples between eye and hull. During a free orbit
    // the tessellation follows the observer without dragging the waves.
    const [x, y, z] = court.camera.pos
    const [tx, ty] = court.camera.at
    const close = z < 34 && Math.abs(y) < 155
    const grid = close && !court.worldLight?.field && !court.mobile
      ? (this.bank[2] ??= this.grid(662, 386))
      : this.bank[court.lite && z > 6 ? 1 : 0]
    const d = Math.hypot(x-tx,y-ty)
    const centre = Math.min(273,Math.max(0,x))
    s.v2('centre', [.59*x+.41*centre,.58*y])
    s.v2('spacing', [Math.min(319,Math.max(32,.76*d,.97*z)),Math.min(288,Math.max(21,.94*Math.abs(y),z))])
    g.bindVertexArray(grid.vao)
    g.drawElements(g.TRIANGLES, grid.n, g.UNSIGNED_INT, 0)
    g.bindVertexArray(null)
  }
  spray(court, meet, gain = 1) {
    if (!(gain > 0)) return
    const [x, y, z] = court.camera.pos
    const distance = Math.hypot(x - 9, y, z)
    const [a, b, c] = court.camera.at
    if ((a - x) * (10 - x) + (b - y) * -y + (c - z) * (1 - z) < -17 * Math.hypot(a - x, b - y, c - z))
      return
    const g = this.g
    this.drops ??= program(g, 'Bow • spray', swell + air, light + film)
    const s = this.drops.use()
    const modest = court.lite || court.mobile
    // Keep a continuous, aerated contact sheet even when there is
    // little screen space for individual droplets. The last few hundred
    // jets are detail for the close passes.
    const jets = court.lite ? 396 : modest ? 720 : 924
    const count = distance > 163 ? 6 : modest ? 11 : 28
    this.atlas.light(g, s, court.t)
    s.i('grains', count)
    s.v('eye', court.camera.pos)
    s.f('tick', court.t)
    s.m('vp', court.vp)
    s.v2('size', court.size)
    s.f('focusPx', court.focusPx)
    s.f('exposure', court.light.exposure)
    s.i('linearPlate', +!!court.linearPlate)
    s.f('gain', gain * (765 / jets))
    for (const name of ['keyLight', 'keyPower', 'skyIrradiance']) s.v(name, court.light[name])
    g.enable(g.BLEND)
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA)
    g.depthMask(false)
    g.bindVertexArray(null)
    const plate = court.atmospherePlate
    const depth = plate?.exposeDepth()
    const near = court.camera.near || 0.014
    const far = court.camera.far || 860
    try {
      g.bindSampler(6, null)
      s.sampler('oceanStop', 6, depth || this.tex)
      const multi = depth && plate.samples > 0
      s.v('rangeGate', depth ? [near, near / far, +multi] : [0, 0, 0])
      if (depth && !multi) g.disable(g.DEPTH_TEST)
      g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, jets * count)
    } finally {
      g.bindTexture(g.TEXTURE_2D, null)
      if (depth) {
        plate.restoreDepth()
        g.enable(g.DEPTH_TEST)
      }
      g.depthMask(true)
      g.disable(g.BLEND)
    }
  }
  dispose() {
    const g = this.g
    this.s.destroy()
    this.drops?.destroy()
    for (const { vao, v, i } of this.bank) {
      g.deleteVertexArray(vao)
      g.deleteBuffer(v)
      g.deleteBuffer(i)
    }
    if (this.atlas) g.deleteTexture(this.atlas.tex)
    g.deleteTexture(this.tex)
  }
}
