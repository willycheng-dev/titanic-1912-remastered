// The break lies 28 metres aft of midships. Both transforms send (28,0,-keel) to
// the same point, even on a backwards seek. Angles increase bow down.
import { keel, midship, supports } from './lines.mjs'
export { midship, keel }
export const fracture = 28 // between funnels 3 and 4, as in cinema/sink.py
const contactLine = (() => {
  const [, [x0, y0], [x1, y1]] = supports[1]
  const waterway = [fracture, y0 + (y1-y0)*(fracture-x0)/(x1-x0)]
  const atHinge = ([x,z]) => [x-fracture,z]
  return [
    [waterway,...supports[0]].map(atHinge),
    [waterway,...supports[1].filter(([x])=>x>fracture)].map(atHinge),
  ]
})()
const ease = (u) => u * u * (3 - 2 * u)
export const end = 152,
  bed = 3800
export const fade = (t, a, b) => ease(Math.max(0, Math.min(1, (t - a) / (b - a))))
function curve(t, keys) {
  let i = 0
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++
  const [a, x] = keys[i],
    [b, y] = keys[i + 1]
  const slope = (j) => {
    if (!j || j === keys.length - 1) return 0
    let [a, x] = keys[j - 1],
      [b, y] = keys[j],
      [c, z] = keys[j + 1]
    let l = (y - x) / (b - a),
      r = (z - y) / (c - b)
    return l * r > 0 ? (2 * l * r) / (l + r) : 0
  }
  const u = Math.max(0, Math.min(1, (t - a) / (b - a)))
  return x + (y - x) * ease(u) + (b - a) * u * (1 - u) * ((1 - u) * slope(i) - u * slope(i + 1))
}
// Dot products against the exact lower convex envelope of each piece.
// Returning the point as well as its depth lets the bow pivot on the mud.
export const rad = Math.PI / 180
export function support(angle, half = 0) {
  const sn = Math.sin(angle * rad),
    cs = Math.cos(angle * rad)
  let down = -Infinity,
    foot = 0
  for (const [x, z] of contactLine[half]) {
    const y = -x * sn - z * cs
    if (y > down) {
      down = y
      foot = x * cs - z * sn
    }
  }
  return [down, foot]
}
export const reach = (angle, half) => support(angle, half)[0]
export const joint = ([x, z, a]) => [
  x + fracture * Math.cos(a * rad) + keel * Math.sin(a * rad),
  z + fracture * Math.sin(a * rad) - keel * Math.cos(a * rad),
]
export const opening = 29,
  touchdown = 135
export function disaster(t) {
  const k = (...a) => curve(t, a)
  const angle = k(
    [0, 0],
    [9, 5],
    [19, 16],
    [25, 26],
    [29, 33],
    [34, 49],
    [42, 66],
    [52, 83],
    [58, 88],
    [74, 80],
    [89, 73],
    [109, 69],
    [122, 61],
    [131, 43],
    [138, 29],
    [144, 7],
    [148, 1.2],
    [152, 0]
  )
  const fold = k(
    [0, 0],
    [29, 0],
    [33, 36],
    [36, 34],
    [42, 23],
    [51, 6],
    [58, 3],
    [74, 14],
    [89, 23],
    [109, 17],
    [122, 26],
    [131, 27],
    [138, 21],
    [144, 2],
    [148, 1],
    [152, 0]
  )
  const freeDepth = k(
    [0, 10.51],
    [9, 12],
    [19, 15],
    [25, 19],
    [29, 24],
    [33, 28],
    [38, 37],
    [45, 61],
    [52, 96],
    [58, 144],
    [65, 275],
    [76, 702],
    [92, 1568],
    [108, 2535],
    [122, 3315],
    [130, 3632],
    [135, 3704],
    [138, 3722],
    [144, 3773],
    [148, 3795],
    [152, 3794]
  )
  const landing = bed - reach(angle)
  // The original plunge curve and the depth instrument use the central
  // keel datum. Propagate it to the hinge before constraining either part.
  const hingeDepth = freeDepth - fracture * Math.sin(angle * rad)
  const depth = Math.min(landing, hingeDepth + (landing - hingeDepth) * fade(t, 130, touchdown))
  const tail =
    angle -
    fold +
    fade(t, touchdown, 142) * k([0, 0], [135, 0], [141, 12], [147, 3.2], [150, 0.4], [152, 0])
  const release = fade(t, touchdown, 149)
  const drift = k(
    [0, 0],
    [29, 0],
    [40, -4],
    [54, -13],
    [85, -33],
    [115, -90],
    [130, -131],
    [135, -136],
    [152, -140]
  )
  // The forward end bears on the seabed. The other half continues down
  // under its own inertia and comes to rest a short distance astern.
  const roll = 134 * (Math.cos(angle * rad) - Math.cos(35 * rad)) * fade(t, 135, 141)
  const pivot = drift + roll + fracture * Math.cos(angle * rad)
  const aftLimit = bed - reach(tail, 1)
  const freeStern = k(
    [0, 0],
    [132, 3713],
    [135, 3724.66],
    [139, 3736],
    [145, 3778],
    [149, 3795],
    [152, bed - reach(0, 1)]
  )
  const released = depth + (freeStern - fracture * Math.sin(tail * rad) - depth) * fade(t, 135, 138)
  const sternDepth = Math.min(aftLimit, released)
  function part(p, x, d) {
    const a = p * rad
    return [x - fracture * Math.cos(a) - keel * Math.sin(a), keel * Math.cos(a) - fracture * Math.sin(a) - d, p]
  }
  const bow = part(angle, pivot - 4 * release, depth)
  const stern = part(tail, pivot + 15 * release, sternDepth)
  const far = k(
    [0, 248],
    [15, 234],
    [28, 255],
    [36, 287],
    [48, 337],
    [56, 373],
    [66, 497],
    [80, 921],
    [94, 1140],
    [105, 860],
    [120, 409],
    [135, 357],
    [146, 342],
    [152, 319]
  )
  const look = [
    drift + roll + fracture * Math.cos(angle * rad) * fade(t, 22, 30) * (1-fade(t, 40, 60)) + k([0, 0], [30, 0], [35, 8], [51, 2], [80, -4], [126, -4], [138, 2], [152, 5]),
    0,
    -depth - fracture * Math.sin(angle * rad) * (1-fade(t, 22, 30) * (1-fade(t, 40, 60))) +
      k(
        [0, 19],
        [29, 17],
        [35, -13],
        [41, -11],
        [53, -1],
        [70, 0],
        [110, -5],
        [130, -16],
        [138, -8],
        [145, 26],
        [152, 21]
      ),
  ]
  return { bow, stern, look, range: far, depth, sternDepth, release }
}
// Follow a plumb line through the midnight zone. Move the camera down
// more slowly than the keel and pan up, across and down as the liner
// passes the lens at 2,380 m. Absolute time for identical scrubs.
export function passing(t, depth, aspect = 2.35) {
  const dz = (depth - 2380) * 0.526
  const side = 149 * Math.max(1, 1.24 / aspect)
  const yaw = -0.969 + 0.603 * fade(t, 92, 117)
  return { yaw, pitch: Math.atan2(dz, side), range: Math.hypot(dz, side) }
}
