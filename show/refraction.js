// Each placed goblet carries its irradiance footprint. The tablecloth
// can be viewed from either side without moving the source or the pattern.
const count = 16
const centre = ([x, y, z, a]) => [x + 97.93 * Math.cos(a), y + 97.93 * Math.sin(a), z + 15.488673]
export class Stemware {
  constructor(section) {
    const copies = (label) => section.groups.find((k) => k.id === 'dinner/' + label)?.copies || []
    const lamps = copies('rose').map(centre)
    this.settings = []
    for (let shape = 0; shape < 3; shape++) {
      const liquid = new Set(copies('glass' + shape).map((row) => row.join(',')))
      for (const row of copies('cut' + shape)) {
        const [x, y, z] = centre(row)
        let best = Infinity,
          dx = 0,
          dy = 0
        for (const [u, v, w] of lamps) {
          const d = (u - x) ** 2 + (v - y) ** 2 + (w - z) ** 2
          if (d >= best) continue
          best = d
          dx = u - x
          dy = v - y
        }
        this.settings.push({
          x,
          y,
          z,
          kind: shape * 2 + Number(liquid.has(row.join(','))),
          dx,
          dy,
          d: 0,
        })
      }
    }
    this.xy = new Float32Array(count * 4)
    this.uv = new Float32Array(count * 4)
    this.visible = 0
  }
  bind(s, camera) {
    const [x, y, z] = camera.pos
    if (this.x !== x || this.y !== y || this.z !== z) {
      this.x = x
      this.y = y
      this.z = z
      let near = []
      for (const p of this.settings) {
        p.d = (x - p.x) ** 2 + (y - p.y) ** 2 + (z - p.z) ** 2
        if (p.d < 26) near.push(p)
      }
      near.sort((a, b) => a.d - b.d)
      this.visible = Math.min(count, near.length)
      const end = Math.min(4.7, Math.sqrt(near[count]?.d ?? 26))
      for (let i = 0; i < this.visible; i++) {
        const p = near[i],
          r = Math.hypot(p.dx, p.dy) || 1
        const fade = Math.max(0, Math.min(1, (end - Math.sqrt(p.d)) / 0.96))
        this.xy.set([p.x, p.y, p.z, p.kind], 4 * i)
        this.uv.set([p.dx / r, p.dy / r, 0.205 / (0.305 + r * r), fade * fade * (3 - 2 * fade)], 4 * i)
      }
    }
    s.i('places', this.visible)
    if (this.visible) {
      s.v4('tumbler[0]', this.xy)
      s.v4('compass[0]', this.uv)
    }
  }
}
