import { joint, midship, rad, fracture } from './descent.mjs'
import { silhouette } from './frame-water.js'
const { sin, cos, min, max, tan, abs } = Math
export function typography(width, height) {
  return { font: min(15, max(11, width * 0.0132)), margin: min(24, max(11, min(width, height) * 0.031)) }
}
// At broadside the sensor axes are -X and -Z. Geometry is in metres,
// extension marks & lettering in CSS pixels. Keep both inside one field.
export function profilePoints(poses, w, h) {
  const { font, margin } = typography(w, h),
    corners = []
  for (let i = 0; i < 2; i++) {
    const [x, z, p] = poses[i],
      a = p * rad,
      c = cos(a),
      s = sin(a)
    for (const [u, y, k] of silhouette[i])
      for (const side of [-1, 1]) {
        corners.push([x + u * c - k * s, z + u * s + k * c, y * side, 0, 0])
      }
    const [x0, z0] = joint(poses[i])
    const reach = (i ? midship : -midship) - fracture
    // Enclose endpoints, ticks and up to 10 em of type. The short labels
    // hide automatically if the available length falls below 5.2 em.
    for (const u of [0, reach]) {
      for (const v of [-22, margin + 4.5]) {
        corners.push([x0 + u * c, z0 + u * s, 0, -s * v, c * v])
      }
    }
    for (const dx of [-5.12 * font, 5.12 * font]) {
      for (const v of [margin, margin + font * 1.46 + 5.5]) {
        corners.push([x0 + reach * 0.5 * c, z0 + reach * 0.5 * s, 0, -s * v + c * dx, c * v + s * dx])
      }
    }
  }
  return corners
}
export function safeLimits(w, h, north, south, east) {
  // On short screens guard against controls wrapping onto a second row.
  const top = min(north + 8, h * 0.33),
    bottom = h - min(south + 8, h * 0.35)
  return [max(w * 0.061, 16), top, w - max(w * 0.085, east), bottom]
}
export function profileFrame(poses, target, w, h, fov, inset) {
  const points = profilePoints(poses, w, h)
  const [left, top, right, bottom] = inset
  const factor = (h * 0.5) / tan(fov * rad * 0.5)
  let lowerX, upperX, lowerZ, upperZ
  const solve = (distance) => {
    lowerX = lowerZ = -Infinity
    upperX = upperZ = Infinity
    for (const [x, z, y, i, j] of points) {
      const px = (distance - y) / factor
      lowerX = max(lowerX, x + (left - w * 0.5 - i) * px)
      upperX = min(upperX, x + (right - w * 0.5 - i) * px)
      lowerZ = max(lowerZ, z + (top - h * 0.5 - j) * px)
      upperZ = min(upperZ, z + (bottom - h * 0.5 - j) * px)
    }
    return lowerX <= upperX && lowerZ <= upperZ
  }
  // Bounded solve from the lens & viewport. Stable on any seek, regardless
  // of the camera's previous orientation and the number of animation ticks.
  let low = 112,
    high = (390 * factor) / max(25, min(bottom - top, right - left)) + 310
  if (!solve(high)) high *= 2
  for (let i = 0; i < 16; i++) {
    const m = (low + high) * 0.5
    if (solve(m)) high = m
    else low = m
  }
  const distance = 1.047 * high
  solve(distance)
  target[0] = (lowerX + upperX) * 0.5
  target[2] = (lowerZ + upperZ) * 0.5
  return distance
}
