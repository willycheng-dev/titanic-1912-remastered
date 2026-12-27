import { object } from './io.js'
const utf = new TextDecoder()
function volume(g, D, w, h, d, bytes, wrap = false) {
  const T = g.createTexture()
  g.bindTexture(D, T)
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false)
  g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  g.texImage3D(D, 0, g.RGBA8, w, h, d, 0, g.RGBA, g.UNSIGNED_BYTE, bytes)
  if (wrap) g.generateMipmap(D)
  g.texParameteri(D, g.TEXTURE_MIN_FILTER, wrap ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR)
  g.texParameteri(D, g.TEXTURE_MAG_FILTER, g.LINEAR)
  g.texParameteri(D, g.TEXTURE_WRAP_S, wrap ? g.REPEAT : g.CLAMP_TO_EDGE)
  g.texParameteri(D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE)
  g.texParameteri(D, g.TEXTURE_WRAP_R, g.CLAMP_TO_EDGE)
  return T
}
function nearest(a, p) {
  const x = a[0] - p[0],
    y = a[1] - p[1],
    z = a[2] - p[2]
  return x * x + y * y + z * z
}
// At the centre of each actor, integrate geometry-filtered solid angle.
// Unlike ranking points near the camera, these three lobes do not move as
// the viewer moves. The fragment pass evaluates the actual skin normal.
function banks(file, data, offset) {
  const { width: w, height: h, windows = 0 } = data
  if (!windows) return null
  const cells = new Uint8Array(file, offset + w * h * windows, 17 * w * h * 4).slice()
  const at = (k) => Math.max(0, Math.min(1, k))
  function visible(x, y, z, l, k) {
    const a = 0.5 + Math.atan2(z, x) / (2 * Math.PI),
      b = 0.5 + Math.asin(Math.max(-1, Math.min(1, y / l))) / Math.PI
    const u = w * a - 0.5,
      v = h * b - 0.5,
      j = Math.floor(u),
      i = Math.floor(v),
      su = u - j,
      sv = v - i
    const p = (i, j) => {
      const cell = (Math.min(h - 1, Math.max(0, i)) + (k >> 2) * h) * w + ((j + w) % w)
      const t = at(((cells[4 * cell + (k & 3)] * 18.56) / 255 - l) / (0.163 + 0.051 * l) + 0.84)
      return t * t * (3 - 2 * t)
    }
    return (
      (p(i, j) * (1 - su) + p(i, j + 1) * su) * (1 - sv) +
      (p(i + 1, j) * (1 - su) + p(i + 1, j + 1) * su) * sv
    )
  }
  const table = []
  for (let k = 0; k < 11; k++) {
    const rear = k >= 9,
      bank = k < 5 ? 0 : k < 9 ? 1 : 2
    const x = rear ? 104.548 : 102.996 - 1.94 * (k < 5 ? k : k - 4)
    const y = rear ? -5.984 + 1.887 * (k - 9) : 8.878 * (k < 5 ? -1 : 1)
    for (const u of [-0.167, 0.167])
      for (const v of [4.318, 4.675, 5.051]) {
        table.push([x + (rear ? 0 : u), y + (rear ? u : 0), 15.488673 + v, bank])
      }
  }
  return {
    bytes: cells.byteLength,
    sample([px, py, pz]) {
      const values = new Float32Array(12)
      if (px < 94 || px > 104.6 || Math.abs(py) > 8.71 || pz < 16.1 || pz > 21.5) return values
      for (let k = 0; k < table.length; k++) {
        const [x, y, z, index] = table[k]
        const dx = px - x,
          dy = py - y,
          dz = pz - z,
          r2 = dx * dx + dy * dy + dz * dz,
          l = Math.sqrt(r2)
        const inc = Math.abs(index === 2 ? dx : dy) / l
        if (inc < 0.046) continue
        const q = (visible(dx, dy, dz, l, k) * inc * 0.737) / (6 * Math.PI * (r2 + 0.737 / Math.PI))
        const row = index * 4
        values[row] -= (dx * q) / l
        values[row + 1] -= (dy * q) / l
        values[row + 2] -= (dz * q) / l
        values[row + 3] += q
      }
      for (let row = 0; row < 12; row += 4) {
        const s = 1 / Math.max(1e-9, Math.hypot(values[row], values[row + 1], values[row + 2]))
        for (let k = row; k < row + 3; k++) values[k] *= s
      }
      return values
    },
  }
}
export async function probeVolume(g, key) {
  const file = await object('yard/' + key + '.lux.gz')
  const [tag, nHead, nDiffuse, nSpec] = new Uint32Array(file, 0, 4)
  if (tag !== 0x3158554c || file.byteLength !== 16 + nHead + nDiffuse + nSpec)
    throw Error('Probe data ' + key)
  const info = JSON.parse(utf.decode(new Uint8Array(file, 16, nHead)))
  const { at, span, dim, width, height, lamps, probes } = info
  const [w, h, d] = dim,
    layers = probes.length + (info.distancePages || 0)
  const rx = info.receivers,
    area = rx ? rx[6] * rx[7] * 2 : 0
  if (nDiffuse !== w * h * d * 16 || nSpec !== width * height * 4 * layers + area)
    throw Error('Volume ' + key)
  const sh = volume(g, g.TEXTURE_3D, w, h, d * 4, new Uint8Array(file, 16 + nHead, nDiffuse))
  const spec = volume(
    g,
    g.TEXTURE_2D_ARRAY,
    width,
    height,
    layers,
    new Uint8Array(file, 16 + nHead + nDiffuse, nSpec - area),
    true
  )
  let shade = null
  if (rx) {
    const target = g.TEXTURE_2D
    shade = g.createTexture()
    g.bindTexture(target, shade)
    g.texImage2D(
      target,
      0,
      g.RG8,
      rx[6],
      rx[7],
      0,
      g.RG,
      g.UNSIGNED_BYTE,
      new Uint8Array(file, file.byteLength - area, area)
    )
    g.texParameteri(target, g.TEXTURE_MAG_FILTER, g.LINEAR)
    g.texParameteri(target, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR)
    for (const axis of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T])
      g.texParameteri(target, axis, g.CLAMP_TO_EDGE)
    g.generateMipmap(target)
  }
  const inverse = span.map((x) => 1 / x),
    step = dim.map((x) => 0.5 / x)
  const windows = banks(file, info, 16 + nHead + nDiffuse)
  const fixtures = lamps.map(([x, y, z, r, v, b, d], i) => [
    x,
    y,
    z,
    d,
    r,
    v,
    b,
    info.distancePages ? 4 * probes.length + i + 1 : 0,
  ])
  const boxes = probes.map(([x, y, z, a, b, c], i) => [x, y, z, i, a, b, c, 1])
  return {
    key,
    info,
    sh,
    spec,
    shade,
    windows,
    memory: nDiffuse + (nSpec * 4) / 3 + (windows?.bytes || 0),
    prepare(eye) {
      // Uniform lists for this view. Keep a margin for reflections behind the lens.
      const byDist = (a, b) => nearest(a, eye) - nearest(b, eye)
      this.fittings = fixtures.sort(byDist).slice(0, 20).flat()
      this.cells = boxes.sort(byDist).slice(0, 8).flat()
    },
    actor(s, head) {
      if (windows) s.v4('apertures[0]', windows.sample(head))
      // Fit the lights to this actor for consistency right around the subject.
      const f = fixtures
        .sort((a, b) => nearest(a, head) - nearest(b, head))
        .slice(0, 20)
        .flat()
      s.i('bulbs', f.length >> 3)
      if (f.length) s.v4('bulb[0]', f)
    },
    apply(s) {
      s.v('fieldMin', at)
      s.v('fieldInv', inverse)
      s.v('fieldPad', step)
      s.i('windowBase', info.windows || 0)
      s.i('probeCount', this.cells.length >> 3)
      s.v4('cell[0]', this.cells)
      s.i('bulbs', this.fittings.length >> 3)
      if (this.fittings.length) s.v4('bulb[0]', this.fittings)
    },
    dispose() {
      g.deleteTexture(sh)
      g.deleteTexture(spec)
      if (shade) g.deleteTexture(shade)
    },
  }
}
export function bindField(g, s, field) {
  if (s.slot('probeCount') === null) return
  s.sampler('irradiance', 9, field?.sh || null, g.TEXTURE_3D)
  s.sampler('surround', 10, field?.spec || null, g.TEXTURE_2D_ARRAY)
  if (s.slot('receivers') !== null) {
    s.sampler('receivers', 5, field?.shade || null)
    const r = field?.info.receivers
    s.v('table', r ? [1 / r[2], 1 / r[3], r[5]] : [0, 0, 0])
    if (r) s.v('rug', [r[0], r[1], r[4]])
  }
  if (field) field.apply(s)
  else {
    s.i('windowBase', 0)
    s.i('probeCount', 0)
    s.i('bulbs', 0)
  }
}
