// The night unit and interactive unit use the same ship coordinates.
import { fade, midship, keel, rad } from './descent.mjs'
import { halfBeam } from './bilge-data.mjs'
const { sin, cos, atan2, hypot, max, min, PI, sqrt, floor, imul } = Math
export const leadIn = 17
export const before = [
  [0, '浮冰現身'],
  [5, '擦過船首'],
  [11, '水線之下'],
]
// Starboard envelope sampled against the measured hull, at 10 Hz.
// Each row holds the ice centre, contact station and signed waterline gap.
const leadTrack = [[17.8,-41.7354,42.9775],[17.8,-41.2443,42.1487],[17.8,-40.3207,41.3199],[17.8,-39.2377,40.4911],[17.8,-38.1218,39.6623],[17.8,-37.002,38.8335],[17.8,-35.882,38.0047],[17.8,-34.762,37.1759],[17.8,-33.642,36.3471],[17.8,-32.522,35.5183],[17.8,-31.402,34.6895],[17.8,-30.282,33.8607],[17.8,-29.162,33.0319],[17.8,-28.042,32.2031],[17.8,-26.922,31.3743],[17.8,-25.802,30.5455],[17.8,-24.682,29.7167],[17.8,-23.562,28.8879],[17.8,-22.442,28.0591],[17.8,-21.322,27.2303],[17.8,-20.202,26.4015],[17.8,-19.082,25.5727],[17.8,-17.962,24.7439],[17.8,-16.842,23.9151],[17.8,-15.722,23.0863],[17.8,-14.602,22.2575],[17.8,-13.482,21.4287],[17.8,-12.362,20.5999],[17.8,-11.242,19.7711],[17.8,-10.122,18.9423],[17.8,-9.002,18.1135],[17.8,-7.882,17.2847],[17.8,-6.762,16.4559],[17.8,-5.642,15.6271],[17.8,-4.5221,14.7983],[17.8,-3.4044,13.9695],[17.8,-2.3082,13.1407],[17.8,-1.3305,12.3119],[17.8,-0.7395,11.4831],[17.8,-0.9242,10.9573],[17.8,-1.9379,10.4265],[17.8,-2.9925,9.821],[17.8,-3.1656,8.9922],[17.8,-2.4846,8.1634],[17.8,-1.4955,7.3346],[17.8,-0.5414,6.5058],[17.8,0.2856,6.03],[17.8,0.845,5.7873],[17.8,0.4695,5.4989],[17.8,-1.4495,5.2131],[17.8,-3.848,4.4048],[17.8,-4.9452,3.576],[17.8,-4.5808,2.7472],[17.8,-3.5997,1.9184],[17.8,-2.4934,1.0896],[17.8,-1.374,0.2608],[17.8,-0.254,-0.568],[18.2299,0.866,-0.501],[18.6592,1.986,-0.3632],[19.0197,3.106,-0.2883],[19.3398,4.226,-0.2554],[19.6411,5.346,-0.2451],[19.9355,6.466,-0.2438],[20.2277,7.586,-0.2464],[20.5179,8.706,-0.2518],[20.8056,9.826,-0.2588],[21.0904,10.946,-0.2542],[21.3728,12.066,-0.2456],[21.6541,13.186,-0.2412],[21.9359,14.306,-0.2393],[22.2192,15.426,-0.2389],[22.5041,16.546,-0.2401],[22.7898,17.666,-0.244],[23.0746,18.786,-0.2519],[23.3567,19.906,-0.2631],[23.6351,21.026,-0.2584],[23.9101,22.146,-0.2477],[24.1832,23.266,-0.2419],[24.456,24.386,-0.2395],[24.7299,25.506,-0.2393],[25.0048,26.626,-0.2414],[25.2795,27.746,-0.2467],[25.5521,28.866,-0.257],[25.8202,29.986,-0.2699],[26.0827,31.106,-0.2618],[26.34,32.226,-0.2503],[26.5938,33.346,-0.2443],[26.8461,34.466,-0.2421],[27.0981,35.586,-0.2423],[27.3498,36.706,-0.2446],[27.6001,37.826,-0.2501],[27.8468,38.946,-0.2607],[28.0878,40.066,-0.2714],[28.3223,41.186,-0.2622],[28.5506,42.306,-0.2524],[28.7743,43.426,-0.2476],[28.995,44.546,-0.2461],[29.2137,45.666,-0.247],[29.4298,46.786,-0.2504],[29.6412,47.906,-0.2582],[29.8452,49.026,-0.2728],[30.0393,50.146,-0.2846],[30.2222,51.266,-0.2716],[30.395,52.386,-0.258],[30.5599,53.506,-0.252],[30.7189,54.626,-0.253],[30.8731,55.746,-0.2526],[31.0222,56.866,-0.256],[31.1644,57.986,-0.264],[31.2975,59.106,-0.2755],[31.4192,60.226,-0.2816],[31.529,61.346,-0.2733],[31.6277,62.466,-0.2625],[31.7173,63.586,-0.257],[31.8001,64.706,-0.254],[31.8775,65.826,-0.2524],[31.9497,66.946,-0.2537],[32.016,68.066,-0.2603],[32.0748,69.186,-0.2721],[32.1246,70.306,-0.2726],[32.1655,71.426,-0.2643],[32.1988,72.546,-0.2542],[32.2266,73.666,-0.2487],[32.2512,74.786,-0.2465],[32.2789,75.906,-0.2412],[32.3149,77.026,-0.2276],[32.3588,78.146,-0.2061],[32.4096,79.266,-0.1775],[32.4664,80.386,-0.1344],[32.5292,81.506,-0.0727],[32.5986,82.626,-0.0033],[32.6758,83.746,0.0738],[32.7616,84.866,0.1596],[32.8569,85.986,0.2549],[32.962,87.106,0.36],[33.077,88.226,0.475],[33.202,89.346,0.6],[33.337,90.466,0.735],[33.482,91.586,0.88],[33.637,92.706,1.035],[33.802,93.826,1.2],[33.977,94.946,1.375],[34.162,96.066,1.56],[34.357,97.186,1.755],[34.562,98.306,1.96],[34.777,99.426,2.175],[35.002,100.546,2.4],[35.237,101.666,2.635],[35.482,102.786,2.88],[35.737,103.906,3.135],[36.002,105.026,3.4],[36.277,106.146,3.675],[36.562,107.266,3.96],[36.857,108.386,4.255],[37.162,109.506,4.56],[37.477,110.626,4.875],[37.802,111.746,5.2],[38.137,112.866,5.535],[38.482,113.986,5.88],[38.837,115.106,6.235],[39.202,116.226,6.6],[39.577,117.346,6.975],[39.962,118.466,7.36],[40.357,119.586,7.755],[40.762,120.706,8.16],[41.177,121.826,8.575],[41.602,122.9458,9.0],[42.037,124.0617,9.435],[42.482,125.1447,9.88],[42.937,126.0683,10.335],[43.402,126.5594,10.8]]
export function envelope(t) {
  const u = min(leadTrack.length - 1, max(0, t * 10))
  const i = min(leadTrack.length - 2, floor(u))
  return along(leadTrack[i], leadTrack[i + 1], u - i)
}
export function berg(t) {
  const x = (t - 6.35) * 11.2
  return [x - midship, envelope(t)[0], 0.085 * sin(t + 146.22)]
}
export function inbound(t) {
  const pitch = fade(t, 10, 24) * 4.5,
    bank = -2 * fade(t, 8, 16) + 6 * fade(t, 16, 28)
  const z = -fade(t, 10, 22)
  return {
    bow: [0, z, pitch],
    stern: [0, z, pitch],
    bank,
    depth: keel * cos(pitch * rad) - z,
    look: [0, 0, 10],
    range: 268,
    release: 0,
  }
}
function along(a, b, k) {
  return a.map((v, j) => v + (b[j] - v) * k)
}
// The camera below the waterline travels in the gap between two solids.
// Use the same starboard survey and shutter path as the 157.22 s shot.
export function breadth(x) {
  const i = floor(x)
  return (halfBeam[i] + (halfBeam[i + 1] - halfBeam[i]) * (x - i)) / 1000
}
function passageLens(t, aspect, spin, tilt, zoom) {
  const plates = t < 11, dive = t < 13.86
  const u = plates ? (t - 8.28) / 2.72 : dive ? (t - 11) / 2.86 : (t - 13.86) / (17 - 13.86)
  const a = .7 * u + .3 * fade(u, 0, 1)
  const [bx, by, bz] = berg(t)
  let eye, target, field, roll
  if (plates) {
    // 154.50 s. Move parallel to the ship with the leading edge of the
    // berg. Zoom and steering pivot at the eye in this narrowing channel.
    const strip = envelope(t)[1]
    eye = [bx + 34 - 3*a, 16.23 + .56*a, 3.12 + 3.62*a]
    target = [strip - midship + 1, breadth(strip) + 1, 3 + .4*a]
    field = 37 - 2*a
    roll = 1.3 - 5.1*a
  } else if (dive) {
    const x = bx - 27 + 2.38 * a
    eye = [x, 11.63 + 5.26 * a - .12 * sin(PI * u), -1.95 - 2.73 * a]
    target = [x + 6.8, breadth(x + midship + 6.8) + 1.05 - .11 * a, -2.91 + .25 * a]
    field = 44 - 3 * a
    roll = -3.44 + 5.81 * a
  } else {
    eye = [bx - 49 + 81 * a, by + 37 + 21 * a, bz + 90 + 15 * a]
    target = [-75 + 45 * a, 13, 6 + 2 * a]
    field = 46 + 5 * a
    roll = -4 + 7 * a
  }
  const [x, y, z] = eye.map((v, j) => v - target[j])
  const yaw = atan2(x, y) + spin
  const pitch = min(1.46, max(-1.31, atan2(z, hypot(x, y)) + tilt))
  const d = hypot(x, y, z)
  const vertical = Math.tan(.5 * field * rad)
  if (dive) {
    // A full orbit or a portrait dolly would put the lens inside the
    // hull or ice. Pan from the surveyed eye and zoom optically here.
    const r = d * cos(pitch)
    target = [eye[0] - r * sin(yaw), eye[1] - r * cos(yaw), eye[2] - d * sin(pitch)]
    const cover = max(1, 1.25 / max(.315, aspect))
    field = 2 * Math.atan(min(1.72, vertical * cover * zoom)) / rad
    return { target, yaw, pitch, d, field, roll: roll * rad }
  }
  // From the air allow the normal orbital controls again. Split the
  // portrait correction between lens and range to keep both wakes visible.
  const cover = max(1, 1.62 / max(.315, aspect))
  const angle = min(.94, vertical * cover ** .72)
  const range = d * cover * vertical / angle
  return { target, yaw, pitch, d: range * zoom, field: 2 * Math.atan(angle) / rad, roll: roll * rad }
}
export function lens(t, aspect = 1920 / 816, spin = 0, tilt = 0, zoom = 1) {
  if (t >= 8.28) return passageLens(t, aspect, spin, tilt, zoom)
  let k, from, at, fl
  if (t < 5) {
    k = t / 5
    from = along([-111, 194, 49], [-50, 151, 34], k)
    at = along([31, 0, 12], [54, 0, 10], k)
    fl = 0.84
  } else {
    k = (t - 5) / 6
    from = along([-56, 1, 26], [-26, 13, 28], k)
    at = along([2, 8, 6], [36, 12, 7], k)
    fl = 0.91
  }
  from[2] += 0.11 * sin(t * 1.72)
  const [x, y, z] = from.map((v, j) => v - at[j])
  at[0] -= midship
  const cover = max(1, (t < 5 ? 2.02 : 1.68) / max(0.315, aspect))
  const angle = min(0.677, ((0.5 * 816) / 1920 / fl) * cover ** 0.83)
  const d = ((hypot(x, y, z) * cover * 0.5 * 816) / 1920 / fl / angle) * zoom
  const yaw = atan2(x, y) + spin,
    pitch = atan2(z, hypot(x, y)) + tilt
  return { target: at, yaw, pitch, field: (Math.atan(angle) * 360) / PI, d }
}
// Counter-based random access keeps pieces of ice on the same ballistic
// trajectories through a seek, time step or camera change.
const unit = (x) => {
  x = (x ^ (x >>> 16)) >>> 0
  x = imul(x, 0x7feb352d)
  x = imul(x ^ (x >>> 15), 0x846ca68b)
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}
export function chips(t, emit) {
  if (t < 5.5 || t > 14.98) return
  for (let j = 0; j < 1240; j++) {
    let k = j * 32771
    const life = (t - 5.51) * 0.52 + unit(k)
    if (life < 1) continue
    k += floor(life) * 433
    const age = (life - floor(life)) * 1.92,
      s = t - age
    if (s < 5.51 || s > 13.18) continue
    const [, front, gap] = envelope(s)
    const surge = fade(s, 5.5, 5.76) * (1 - fade(s, 12.36, 13.18)) * (1 - fade(gap, 0.02, 0.71))
    const z = (1.3 + 9.5 * unit(k + 5)) * age - 4.9 * age * age + 1.3 * unit(k + 6)
    if (z < -0.1 || surge < 0.02) continue
    const x = front + age * (7.3 + 6.7 * unit(k + 1)) + 5.78 * unit(k + 2) - 2
    const side = 14.1 * (1 - min(1, max(0, 1 - x / 84)) ** 2)
    const y = side + 0.12 + unit(k + 3) * 1.8 + age * unit(k + 4) * 3.3
    const angle = age * (3.1 + 7.21 * unit(k + 10)),
      length = (0.021 + 0.127 * unit(k + 11) ** 2) * surge
    emit(x - midship, y, z, length, angle, unit(k + 7), unit(k + 8), unit(k + 9))
  }
}
export function survey(data, step = 1) {
  const view = new DataView(data),
    c = view.getUint16(4, true),
    r = view.getUint16(6, true)
  if (
    view.getUint32(0, false) !== 0x49434531 ||
    c !== 1088 ||
    r !== 371 ||
    data.byteLength !== 8 + 9 * r * c ||
    ![1, 2].includes(step)
  )
    throw Error('Invalid glacial survey')
  const size = c * r,
    p = new Uint8Array(data, 8)
  // The medial surface continued below the frame is original to the live
  // version. Close the underside at 79 metres for the submerged camera.
  const apron = 32,
    w = c / step,
    h = (r - 1) / step + apron + 1
  const pos = new Float32Array(w * h * 3),
    shade = new Int8Array(w * h * 4)
  const triangles = new Uint32Array((h - 1) * w * 6)
  const row = new Int16Array(3 * c)
  for (let y = 0; y < r; y++) {
    let x0 = 0,
      x1 = 0,
      x2 = 0
    for (let x = 0, k = c * y; x < c; x++, k++) {
      const d = 3 * x
      x0 += row[d] += p[k] | (p[k + size] << 8)
      x1 += row[d + 1] += p[k + 2 * size] | (p[k + 3 * size] << 8)
      x2 += row[d + 2] += p[k + 4 * size] | (p[k + 5 * size] << 8)
      if (x % step || y % step) continue
      const v = (apron + y / step) * w + x / step,
        l = 3 * v,
        m = 4 * v
      pos[l] = ((x0 << 16) >> 16) * 0.001
      pos[l + 1] = ((x1 << 16) >> 16) * 0.001
      pos[l + 2] = ((x2 << 16) >> 16) * 0.001
      shade[m] = p[k + 6 * size]
      shade[m + 1] = p[k + 7 * size]
      shade[m + 2] = p[k + 8 * size] - 128
    }
  }
  // Extend each lip point along a rough elliptical keel. No borrowed geometry.
  for (let i = 0; i < apron; i++)
    for (let j = 0; j < w; j++) {
      const v = i * w + j,
        a = apron * w + j,
        f = 1 - i / apron
      const u = (j * 2 * PI) / w,
        scale = sqrt(max(0, 1 - f ** 2.41)) * (1 + 0.72 * sin(PI * f))
      const loose = f * (1 - f)
      const swell =
        scale *
        (1 + loose * (0.34 * sin(7 * u - f * 3) + 0.17 * cos(11 * u + f * 7) + 0.067 * sin(53 * u)))
      const p0 = pos[a * 3],
        p1 = pos[a * 3 + 1]
      const l = v * 3,
        m = v * 4
      pos[l] = p0 * swell + 7 * f
      pos[l + 1] = p1 * swell + 12 * f
      pos[l + 2] =
        pos[a * 3 + 2] * (1 - f) - 79 * f + loose * (5 * sin(9 * u + f * 2) + 2.4 * cos(4 * u - f * 8))
      const tilt = (0.84 - f * 1.48) * 2.1,
        ex = cos(u),
        ey = sin(u) * 1.6
      const q = 127 / (Math.abs(ex) + Math.abs(ey) + Math.abs(tilt))
      shade[m] = Math.round((ex + Math.sign(ex) * max(0, -tilt)) * q)
      shade[m + 1] = Math.round((ey + Math.sign(ey) * max(0, -tilt)) * q)
      shade[m + 2] = 48
    }
  for (let y = 0, i = 0; y < h - 1; y++)
    for (let x = 0; x < w; x++) {
      const a = y * w + x,
        b = y * w + ((x + 1) % w)
      triangles[i++] = a
      triangles[i++] = b
      triangles[i++] = a + w
      triangles[i++] = b
      triangles[i++] = b + w
      triangles[i++] = a + w
    }
  return { pos, shade, triangles, w, h, apron }
}
