import { rad, fade, fracture } from './descent.mjs'
const { sin, cos, min, max, tan } = Math
// Conservative corners of the profile: heel, plating, bulwarks, funnel and spar.
export const silhouette = [
  [
    [-134, 0, 16],
    [-125, 7, -9.4],
    [-124, 6, 17],
    [-93, 0, 60],
    [-63, 14, 21],
    [-54, 4, 42],
    [-18, 4, 42],
    [17, 4, 42],
    [fracture, 14, 21],
    [fracture, 12, -10.5],
  ],
  [
    [fracture, 14, 21],
    [fracture, 12, -10.5],
    [52, 4, 42],
    [96, 0, 56],
    [126, 7, -8.6],
    [134, 0, 12],
    [139, 0, 18],
  ],
]
// A position-aware composition prevents the nearer end being magnified
// off-screen. The solve is independent of the previous frame and of zoom.
export function frameWater(poses, target, theta, phi, dist, aspect, field, crop = false) {
  const out = [sin(theta) * cos(phi), cos(theta) * cos(phi), sin(phi)]
  const across = [-cos(theta), sin(theta), 0],
    up = [-sin(theta) * sin(phi), -cos(theta) * sin(phi), cos(phi)]
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const pts = []
  for (let i = 0; i < 2; i++) {
    const [x, z, p] = poses[i],
      a = p * rad
    for (const [u, w, h] of silhouette[i])
      for (let side of [-1, 1]) {
        const d = [
          x + u * cos(a) - h * sin(a) - target[0],
          side * w - target[1],
          z + u * sin(a) + h * cos(a) - target[2],
        ]
        pts.push([dot(d, across), dot(d, up), dot(d, out)])
      }
  }
  let shiftX = 0,
    shiftY = 0
  const k = tan(field * 0.5 * rad)
  const maxX = (crop ? 0.88 : aspect < 1 ? 0.812 : 0.805) * aspect * k,
    maxY = (crop ? 0.852 : aspect < 0.82 ? 0.717 : 0.777) * k
  for (let pass = 0; pass < 4; pass++) {
    let x0 = 1e6,
      x1 = -1e6,
      y0 = 1e6,
      y1 = -1e6
    for (const [x, y, r] of pts) {
      const z = max(8, dist - r),
        u = (x - shiftX) / z,
        v = (y - shiftY) / z
      x0 = min(x0, u)
      x1 = max(x1, u)
      y0 = min(y0, v)
      y1 = max(y1, v)
    }
    const scale = max(((x1 - x0) * 0.5) / maxX, ((y1 - y0) * 0.5) / maxY)
    shiftX += (x1 + x0) * dist * 0.46
    shiftY += (y1 + y0) * dist * 0.46
    dist *= max(1, scale)
  }
  const offX = crop ? 0 : aspect < 1 ? 0.051 : 0.024
  for (let i = 0; i < 3; i++)
    target[i] +=
      (shiftX + offX * dist * aspect * k) * across[i] + (shiftY + (crop ? 0 : 0.026) * dist * k) * up[i]
  return dist
}
export function overview(time, spin = 0, tilt = 0) {
  const plunge = fade(time, 46, 68) * (1 - fade(time, 116, 143))
  let yaw =
    spin -
    0.48 +
    0.645 * fade(time, 0, 27) -
    0.28 * fade(time, 27, 47) +
    plunge * 0.57 * sin(time * 0.084) +
    0.46 * fade(time, 106, 134) -
    0.77 * fade(time, 134, 152)
  let pitch =
    0.091 +
    0.25 * fade(time, 5, 26) -
    0.141 * fade(time, 29, 41) +
    0.234 * fade(time, 41, 51) -
    0.55 * fade(time, 51, 66) +
    0.433 * fade(time, 109, 135) +
    0.133 * fade(time, 133, 152) +
    tilt
  return { yaw, pitch }
}

export function underKeel(time, depth, spin = 0, tilt = 0) {
  const last = fade(depth, 3299, 3710)
  const yaw = spin - 0.506 + 0.26 * fade(time, 23, 88) - 0.246 * last
  const pitch = tilt - 0.277 + 0.144 * fade(time, 40, 61) - 0.122 * fade(time, 61, 115) + 0.577 * last
  const d = 244 + 166 * fade(time, 66, 89) * (1 - fade(time, 105, 133))
  return { yaw, pitch, d }
}
