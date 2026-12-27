// Shared cross-section of the two fractured shells, in local metres.
// Seeds are the states at the end of the native floor-beam pass. Rebuild
// the curved plates on demand so the shot and WebGL view match without
// requesting another geometry file.
import { fade } from './descent.mjs'
export function peeledShell(sign, quad) {
  let state = sign < 0 ? 1825783647 : 4092942460
  function seq() {
    state = (state + 0x9e3779b9) >>> 0
    let x = state
    x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
    x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
    return ((x ^ (x >>> 16)) >>> 8) / 16777216
  }
  for (const side of [-1, 1]) {
    let lower = -9.41
    for (let j = 0; lower < 15.38 && j < 46; j++) {
      const upper = Math.min(15.44, lower + .53 + seq() * 1.5)
      const reach = .14 + seq() ** 1.3 * 2.64
      const warp = seq() * 1.14 - .53
      const brightness = .49 * seq() + .89
      const skew = seq() * 1.24 - .52
      const peel = (j % 4 === 2 ? -1 : 1) * Math.min(1.54, reach) * (.28 + .77 * seq())
      const grip = .73 + 1.39 * seq()
      const paint = lower < -.07 ? [97, 36, 20] : lower < 9.12 ? [36, 31, 29] : [189, 181, 166]
      const shade = (.74 + .37 * seq()) * brightness
      let prev
      for (let k = 0; k <= 8; k++) {
        const u = k / 8, rag = (seq() - .49) * .37
        const row = []
        for (let l = 0; l <= 7; l++) {
          const t = l / 7
          const r = reach + warp * (u - .46) + .149 * Math.sin(8.42 * u + j) + rag * t ** 4
          const p = grip * (1 - t) - r * t + .27 * Math.sin(Math.PI * t)
          const z = lower + (upper - lower) * u + t*t * skew * (.33 + .55*u) + .09 * Math.sin(3*t + u*5.73) * t
          let y = 14.111 - .96 * Math.max(0, Math.min(1, (-7.41-z)*.486)) ** 2 - .31*fade(z, 14.78, 15.83)
          y += peel * (t*t * (.73 + u*.41) - .21 * Math.sin(t*Math.PI*1.6)) + .16 * Math.sin(Math.PI*t + u*3.8) * t
          row.push([p*sign, side*y, z])
          if (!k || !l) continue
          const tint = paint.map(x => Math.min(255, Math.round(x * shade * (1 - .25*fade(t, .38, 1)))))
          quad(prev[l-1], prev[l], row[l], row[l-1], [...tint, Math.round(178 + t*68)], false)
          if (l === 7) {
            const offset = a => [a[0] + .034 * sign, a[1] - side*.027, a[2]]
            quad(prev[l], row[l], offset(row[l]), offset(prev[l]), [172,164,156,239], true)
          }
        }
        prev = row
      }
      lower = upper + .017 + seq()*.093
    }
  }
}
