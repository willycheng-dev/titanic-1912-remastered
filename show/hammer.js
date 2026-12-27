import { object } from './io.js'
import { bind, gpuArray, v3 } from './gpu.js'
import { Box3 } from 'three/src/math/Box3.js'
// Metres, radius / height / surface normal angle / baked cavity visibility.
// A slight shoulder in the profile avoids a bead-on-a-string look.
export const section = [
  [0.0196, -0.0039, 87, 0.315],
  [0.0193, 0.00042, 81, 0.51],
  [0.0183, 0.00307, 58, 0.836],
  [0.0152, 0.00688, 41, 0.969],
  [0.0101, 0.01009, 21, 0.997],
  [0.0047, 0.01147, 10, 1],
  [0, 0.01188, 0, 1],
]
function tool(sides = 13) {
  const points = [],
    tri = [],
    lines = []
  for (let j = 0; j < section.length; j++) {
    const [r, z, theta, ao] = section[j]
    for (let i = 0; i < sides; i++) {
      const t = (2 * Math.PI * i) / sides,
        x = Math.cos(t),
        y = Math.sin(t)
      const u = theta * 0.0174532925
      points.push(r * x, r * y, z, x * Math.sin(u), y * Math.sin(u), Math.cos(u), ao)
      if (j === section.length - 1) continue
      const a = i + j * sides,
        b = j * sides + ((i + 1) % sides)
      tri.push(a, b, a + sides)
      if (j < section.length - 2) tri.push(b, b + sides, a + sides)
      lines.push(a, b, a, a + sides)
    }
  }
  return { v: new Float32Array(points), tri: new Uint16Array(tri), lines: new Uint16Array(lines) }
}
export class Hammer {
  constructor(g, bytes) {
    const [n, count] = new Uint32Array(bytes, 0, 2)
    if (n + 8 + count * 24 !== bytes.byteLength) throw Error('鉚接資料不完整')
    const groups = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 8, n)))
    let offset = 0
    this.cells = groups.map(([sector, count, l, b, h, r, f, t]) => {
      const d = { count, offset, sector, box: new Box3(v3([l, b, h]), v3([r, f, t])) }
      offset += count
      return d
    })
    if (offset !== count) throw Error('鉚接索引不完整')
    const draw = tool()
    this.size = [draw.tri.length, draw.lines.length]
    this.vao = g.createVertexArray()
    g.bindVertexArray(this.vao)
    this.g = g
    this.v = gpuArray(g, g.ARRAY_BUFFER, draw.v)
    bind(g, this.v, 28, [
      [0, 3, g.FLOAT, false, 0],
      [9, 3, g.FLOAT, false, 12],
      [10, 1, g.FLOAT, false, 24],
    ])
    this.element = [draw.tri, draw.lines].map((a) => gpuArray(g, g.ELEMENT_ARRAY_BUFFER, a))
    this.anchors = gpuArray(g, g.ARRAY_BUFFER, new Uint8Array(bytes, 8 + n))
    this.attributes = [
      [2, 4, g.UNSIGNED_BYTE, true, 16],
      [3, 4, g.UNSIGNED_BYTE, false, 20],
      [6, 3, g.FLOAT, false, 0],
      [7, 2, g.SHORT, true, 12],
      [8, 1, g.UNSIGNED_BYTE, false, 23],
    ]
    for (const [i] of this.attributes) {
      g.enableVertexAttribArray(i)
      g.vertexAttribDivisor(i, 1)
    }
    g.bindVertexArray(null)
  }
  draw(s, eye, clip, ships, wire) {
    const g = this.g,
      index = wire ? 1 : 0
    let start = 0,
      count = 0,
      bound = false
    this.draws = 0
    this.instances = 0
    const emit = () => {
      if (!count) return
      if (!bound) {
        g.bindVertexArray(this.vao)
        s.i('peened', 1)
        s.v('rivetEye', eye.toArray())
        g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, this.element[index])
        g.bindBuffer(g.ARRAY_BUFFER, this.anchors)
        bound = true
      }
      for (const [i, w, t, n, x] of this.attributes)
        g.vertexAttribPointer(i, w, t, n, 24, start * 24 + x)
      g.drawElementsInstanced(wire ? g.LINES : g.TRIANGLES, this.size[index], g.UNSIGNED_SHORT, 0, count)
      this.draws++
      this.instances += count
      count = 0
    }
    for (const k of this.cells) {
      if (!ships[k.sector] || k.box.distanceToPoint(eye) > 18.08 || !clip.intersectsBox(k.box)) continue
      if (start + count !== k.offset) emit()
      if (!count) start = k.offset
      count += k.count
    }
    emit()
    if (bound) {
      s.i('peened', 0)
      g.bindVertexArray(null)
    }
  }
  dispose() {
    for (const b of [this.v, this.anchors, ...this.element]) this.g.deleteBuffer(b)
    this.g.deleteVertexArray(this.vao)
  }
}
export async function upset(g) {
  return new Hammer(g, await object('yard/heads.bin.gz'))
}
