import { fade, rad } from './descent.mjs'

// Keep the lettering upright in the ship's frame while the real horizon
// rolls away. A world-up orbit here would flip when looking vertically down.
export function onCounter(t) {
  return t >= 201 && t < 203.61
}

export function counterView(cam, target, stern, time, spin, tilt, zoom) {
  const u = (time - 201) / 2.61
  const travel = 0.7 * u + 0.3 * u * u * (3 - 2 * u)
  const pull = travel * travel
  const lift = pull * (0.43 + 0.57 * pull)
  const tx = 134.22, ty = 0.12 - 0.53 * travel, tz = 9.63 - 5.21 * pull
  const dx = 143.56 + 78 * lift - tx
  const dy = 3.61 - 20.24 * travel - ty
  const dz = 8.09 + pull * 8.38 - tz
  const distance = Math.hypot(dx, dy, dz) * zoom * Math.max(1, 1.22 / cam.aspect)
  const az = Math.atan2(dy, dx) - spin
  const el = Math.max(-1.28, Math.min(1.28, Math.atan2(dz, Math.hypot(dx, dy)) + tilt))
  const reach = distance * Math.cos(el)
  const x = tx + reach * Math.cos(az)
  const y = ty + reach * Math.sin(az)
  // Lift over the taffrail on a manual orbit towards the deck. The
  // authored backward move never enters this guard region.
  let z = tz + distance * Math.sin(el)
  const clear = fade(x, 134.56, 138.05)
  z += (1 - clear) * (1 - fade(Math.abs(y), 12, 17)) * Math.max(0, 19.1 - z)
  const [sx, sz, deg] = stern
  const ca = Math.cos(deg * rad), sa = Math.sin(deg * rad)
  target[0] = sx + tx * ca - tz * sa
  target[1] = ty
  target[2] = sz + tx * sa + tz * ca
  cam.position.set(sx + x * ca - z * sa, y, Math.max(1.7, sz + x * sa + z * ca))
  cam.up.set(-sa, 0, ca)
  cam.fov = 36 + 8 * travel
  cam.lookAt(...target)
  cam.rotateZ((5.14 - 21.14 * travel) * rad)
  return Math.hypot(cam.position.x - target[0], cam.position.y - target[1], cam.position.z - target[2])
}
