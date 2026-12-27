// Lens rigs are expressed in the same metre units as the ship. They read
// the physical prop pose from the hand solver, also when dragging time.
import { local } from './route.js'
const { min, max } = Math
function ease(t, a, b) {
  const x = max(0, min(1, (t - a) / (b - a)))
  return x * x * (3 - 2 * x)
}
const lerp = (a, b, x) => a + (b - a) * x
const arc = (p, q, t) => p.map((x, i) => lerp(x, q[i], t))
const nudge = (p, q) => p.map((x, i) => x + q[i])
function anchor(world, t, which) {
  const e = world.court.e
  const h = (world.cupFrame ??= e.buffer(21 * 4))
  e[which](t, h)
  return Array.from(new Float32Array(e.memory.buffer, h + 11 * 4, 3))
}
// Match the two optical targets in cut/light.h. Re-evaluate on a seek
// or after a WebGL restore from the live kernel, in ship coordinates.
export function filmCamera(mark, world, time, ratio) {
  const { pos, at, fov } = mark.camera
  let aim = at
  if (mark.num === 7) {
    const cup = nudge([136.295, 4.286, 15.342016], anchor(world, time, 'china'))
    aim = arc(at, cup, 0.861)
  }
  if (mark.num === 15) aim = nudge(anchor(world, time, 'dish'), [-0.06, 0.014, 0.052])
  const reach = mark.num === 14 || mark.num === 8 ? 1.893 : mark.num === 12 ? 1.946 : 1.608
  const width = max(1, reach / max(0.346, ratio))
  const angle = (Math.atan(Math.tan((fov * Math.PI) / 360) * width ** 0.802) * 360) / Math.PI
  return [local(pos), local(aim), min(81, angle)]
}
function cup(world, t, portrait) {
  const chair = [136.295, 4.275, 15.300016]
  const a = nudge(chair, anchor(world, t, 'china'))
  const lift = ease(a[2], 16.061, 16.357)
  const near = ease(t < 36 ? t : t - 38.52, 4.52, 8.169)
  // Track from the far side of the saucer. Keep the optical centre
  // to port of the silver teapot until the rim clears the service.
  const start = portrait ? [135.842, 3.142, 16.269] : [135.911, 3.236, 16.226]
  const rail = arc(start, [135.949, 3.011, 16.282], near)
  const over = portrait ? [136.979, 3.487, 16.524] : [136.792, 3.554, 16.541]
  const p = arc(rail, over, lift)
  p[1] += 0.532 * lift * (1 - lift)
  p[2] += 0.187 * lift * (1 - lift)
  const lip = nudge(a, [-0.012 * (1 - lift), 0.009, 0.044])
  // Lead with the cup until it reaches his mouth. The hand is still
  // much nearer the lens than his face during the return arc.
  const close = ease(a[1], 3.778, 3.958) * ease(a[2], 16.238, 16.357)
  const q = arc(lip, [136.273, 3.976, 16.419], close * (portrait ? 0.53 : 0.677))
  return [local(p), local(q), portrait ? lerp(40, 42, lift) : lerp(26.92, 34.37, lift)]
}
function plate(world, t, portrait, aspect = portrait ? 0.64 : 1.97) {
  // The hand withdraws before the spoon descends. The lens moves on the
  // same side of the lamp throughout the two tastes and return to service.
  const delivery = ease(t, 10.31, 12.651) * (1 - ease(t, 60.389, 61.71))
  const lower = ease(t, 12.55, 15.687) * (1 - ease(t, 57.644, 60.684))
  const first = ease(t, 20.742, 23.12) * (1 - ease(t, 23.511, 26.257))
  const second = ease(t, 32.038, 34.516) * (1 - ease(t, 34.916, 37.663))
  const watch =
    ease(t, 26.62, 29.487) * (1 - ease(t, 29.866, 31.96)) +
    ease(t, 37.693, 40.552) * (1 - ease(t, 42.382, 45.249)) +
    ease(t, 48.98, 53.631) * (1 - ease(t, 55.216, 57.243))
  const close = first + second
  const attending = watch + close
  const lean = ease(t, 18.114, 24.223) * (1 - ease(t, 40.381, 51.759))
  const dish = anchor(world, t, 'dish')
  const steady = nudge(dish, [-0.027, 0.009, 0.064])
  const shoulder = arc([132.094, 8.831, 7.978], [132.004, 8.791, 7.723], lower)
  const beside = arc([131.901, 8.605, 7.833], [131.79, 8.71, 7.789], lean)
  const reach = arc([132.084, 8.77, 8.022], shoulder, delivery)
  const p = arc(reach, beside, attending)
  const guest = [131.112, 9.228, 7.693]
  const taste = [131.207, 9.219, 7.699]
  const q = arc(arc(guest, steady, delivery), arc(guest, taste, close), attending)
  const w = lerp(lerp(0.342, 0.204, delivery), 0.215 - 0.054 * close, attending)
  const h = w / Math.max(0.43, Math.min(1, aspect * 1.074))
  const f = (Math.atan2(h, Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])) * 360) / Math.PI
  return [local(p), local(q), Math.min(76, f)]
}
export function china(name, world) {
  const callback = name === 'lounge' ? cup : plate
  const start = name === 'lounge' ? 4.91 : 12.543
  const frame = callback(world, start, false)
  frame.upright = callback(world, start, true)
  frame.travel = (t, portrait, aspect) => callback(world, t, portrait, aspect)
  frame.wideTrim = 3
  return [start, frame]
}

// Inspect the real clock, in local stair coordinates. The motion is a
// periodic dolly, with shorter focal coverage on very narrow screens.
// It is a function of show time, so the same frame can always be recalled.
export function timepiece(duration) {
  const laps = Math.max(1, Math.round(duration / 22))
  const travel = (t, tall, aspect) => {
    const phase = (2 * Math.PI * laps * t) / duration
    const x = Math.sin(phase),
      y = 0.5 + 0.5 * Math.cos(phase)
    const gap = tall
      ? 1.03 + 0.485 * y + Math.max(0, 0.7 - aspect) * (1.66 + Math.max(0, 0.482 - aspect) * 5.14)
      : 1.068 + 0.477 * y
    const rise = 0.103 * Math.sin(phase - 0.924) - 0.071
    const off = (tall ? 0.407 : 0.641) * x
    const aim = (tall ? 0.051 : 0.139) * x
    return [
      [off, 3.408 - gap, 3.58 + rise],
      [aim, 3.423, 3.581 + 0.042 * Math.sin(phase - 0.21)],
      tall ? 48.9 : 37.6 + 4.26 * y,
    ]
  }
  const frame = travel(0, false, 1.8)
  frame.upright = travel(0, true, 0.62)
  frame.travel = travel
  frame.wideTrim = 2.31
  return frame
}

// Camera arc about the actual cork ring. Keep the lettering and the lower
// bight in frame on a phone without stepping into the outer row of chairs.
export function lifebuoy(duration, centre) {
  const [x, y, z] = centre
  const laps = Math.max(1, Math.round(duration / 24))
  const travel = (t, tall, aspect) => {
    const q = (2 * Math.PI * laps * t) / duration
    const offset = 0.321 * Math.sin(q - 0.552)
    const distance = 1.856 + 0.198 * Math.cos(q) + Math.min(0.462, Math.max(0, (0.76 - aspect) * 1.395))
    const height = -0.127 * Math.cos(q - 0.185)
    const half = (0.685 + 0.034 * Math.cos(q)) / Math.min(1, aspect)
    const lens = (360 / Math.PI) * Math.atan2(half, distance - 0.043)
    return [
      [x + distance * Math.cos(offset), y + distance * Math.sin(offset), z + height],
      [x, y, z - 0.042],
      lens,
    ]
  }
  const frame = travel(0, false, 1.8)
  frame.upright = travel(0, true, 0.62)
  frame.travel = travel
  frame.adaptive = true
  return frame
}

// Continuous orbit of the starboard service. These are ship coordinates
// in metres. Keep the camera at this table throughout (no cuts or cards).
// Last value is the radius of the area to frame, before the aspect fit.
const highTea = [
  [186.495, 13.189, 13.348, 186.228, 12.93, 13.222, 0.127],
  [186.358, 13.249, 13.297, 186.228, 12.93, 13.231, 0.103],
  [186.142, 13.193, 13.565, 186.161, 12.755, 13.298, 0.174],
  [185.917, 12.903, 13.758, 185.976, 12.749, 13.252, 0.234],
  [185.641, 12.825, 13.489, 185.903, 12.746, 13.232, 0.124],
  [185.749, 12.394, 13.436, 186.002, 12.732, 13.262, 0.192],
  [186.025, 12.284, 13.361, 186.161, 12.688, 13.284, 0.148],
  [186.268, 12.285, 13.394, 186.188, 12.704, 13.281, 0.151],
  [186.506, 12.416, 13.401, 186.42, 12.845, 13.235, 0.131],
  [186.52, 12.586, 13.404, 186.426, 12.854, 13.225, 0.104],
  [186.542, 12.806, 13.602, 186.307, 12.782, 13.274, 0.272],
  [186.567, 13.044, 13.513, 186.237, 12.911, 13.219, 0.182],
]
// A second pass centred on the vase, from folded leaves up to the high
// bloom. The camera stays outside the stems even on very narrow screens.
const roseWater = [
  [186.295, 12.742, 13.527, 186.042, 12.985, 13.439, 0.103],
  [186.176, 12.701, 13.49, 186.02955, 12.998, 13.475, 0.059],
  [185.993, 12.711, 13.476, 186.019, 12.986, 13.438, 0.088],
  [185.747, 12.796, 13.492, 186.001, 12.974, 13.421, 0.094],
  [185.713, 13.031, 13.527, 186.004, 13.011, 13.413, 0.153],
  [185.802, 13.296, 13.534, 186.02955, 12.998, 13.45, 0.128],
  [186.016, 13.423, 13.541, 186.031, 13.0, 13.446, 0.099],
  [186.227, 13.265, 13.597, 186.02955, 12.998, 13.453, 0.096],
  [186.249, 13.13, 13.665, 186.02955, 12.998, 13.458, 0.079],
  [186.233, 12.958, 13.725, 186.048, 12.996, 13.446, 0.123],
  [186.294, 12.889, 13.697, 186.056, 12.972, 13.441, 0.142],
]
// Start across the arm and circle the seat without passing through its
// back. The return looks past the curve of the post into the café.
const bentwood = [
  [186.371, 12.492, 13.507, 187.013, 12.826, 13.194, 0.226],
  [186.469, 12.619, 13.478, 187.076, 12.795, 13.322, 0.123],
  [186.657, 12.578, 13.379, 187.066, 12.732, 13.307, 0.111],
  [186.745, 12.782, 13.36, 187.086, 12.864, 13.242, 0.093],
  [186.756, 12.938, 13.35, 187.018, 12.978, 13.16, 0.108],
  [186.748, 12.974, 13.401, 186.855, 13.064, 13.079, 0.127],
  [186.751, 12.808, 13.419, 186.795, 12.893, 12.937, 0.212],
  [186.639, 12.747, 13.353, 186.751, 12.607, 13.097, 0.125],
  [186.527, 12.473, 13.393, 186.678, 12.616, 13.093, 0.112],
  [186.459, 12.284, 13.253, 186.713, 12.616, 13.072, 0.125],
  [186.617, 12.226, 13.155, 186.886, 12.61, 13.013, 0.208],
  [186.964, 12.191, 13.209, 186.933, 12.753, 13.101, 0.257],
  [187.229, 12.156, 13.394, 186.95, 12.761, 13.114, 0.275],
  [187.174, 12.273, 13.582, 187.066, 12.736, 13.229, 0.175],
  [186.869, 12.331, 13.633, 187.069, 12.811, 13.331, 0.168],
  [186.574, 12.373, 13.586, 186.993, 12.81, 13.192, 0.206],
]
export function cane(duration) {
  return teaCamera(duration, bentwood)
}
export function bouquet(duration) {
  return teaCamera(duration, roseWater)
}
export function patisserie(duration) {
  return teaCamera(duration, highTea)
}
function teaCamera(duration, rail, laps = Math.max(1, Math.round(duration / 39))) {
  const travel = (t, tall, aspect) => {
    const tempo = (t * laps * rail.length) / duration
    const n = Math.floor(tempo),
      u = tempo - n
    const key = (i) => rail[(i + n + rail.length) % rail.length]
    const a = key(-1),
      b = key(0),
      c = key(1),
      d = key(2)
    const k = b.map((p, i) => {
      const m0 = (c[i] - a[i]) * 0.41,
        m1 = (d[i] - p) * 0.41
      return lerp(p, c[i], u * u * (3 - 2 * u)) + u * (1 - u) * ((1 - u) * m0 - u * m1)
    })
    const radius = k[6] / Math.max(0.427, Math.min(1, aspect * 1.071))
    const distance = Math.hypot(k[3] - k[0], k[4] - k[1], k[5] - k[2])
    const p = k.slice(0, 3),
      q = k.slice(3, 6)
    // Change the field of view, not the path. Moving the entire rail on a
    // narrow display accelerated the lateral move past the flower vase.
    return [local(p), local(q), (360 / Math.PI) * Math.atan2(radius, distance)]
  }
  const frame = travel(0, false, 1.77)
  frame.upright = travel(0, true, 0.52)
  frame.travel = travel
  frame.adaptive = true
  return frame
}

// A card table and its two chairs under the reading lamp, from the
// forward chair's local frame. The aisle, plinths and desk stay fixed.
const cardRoom = [
  [0.613, 0.588, 1.04, 0.03, -0.118, 0.745, 0.431],
  [0.624, 0.606, 0.822, 0.342, 0.218, 0.63, 0.16],
  [0.531, 0.422, 0.755, 0.323, 0.05, 0.635, 0.12],
  [0.301, 0.271, 0.868, 0.029, -0.243, 0.729, 0.203],
  [0.238, 0.302, 1.202, 0.0, -0.387, 1.14, 0.159],
  [-0.13, 0.127, 1.223, 0.004, -0.388, 1.154, 0.097],
  [-0.363, 0.187, 0.984, -0.211, -0.248, 0.882, 0.171],
  [-0.563, 0.483, 0.831, -0.35, 0.204, 0.612, 0.092],
  [-0.709, 0.602, 0.535, -0.26, 0.245, 0.313, 0.238],
  [-0.797, 0.651, 0.43, -0.223, 0.51, 0.282, 0.232],
  [-0.835, 0.762, 0.461, 0.04, 1.121, 0.232, 0.295],
  [-0.864, 1.01, 0.639, -0.297, 1.068, 0.621, 0.213],
  [-0.772, 1.304, 0.808, -0.399, 1.139, 0.741, 0.103],
  [-0.654, 1.418, 0.948, -0.051, 1.198, 0.746, 0.166],
  [-0.509, 1.362, 1.157, 0.088, 1.36, 0.913, 0.218],
  [-0.338, 1.158, 1.279, 0.072, 1.365, 1.157, 0.141],
  [-0.113, 0.927, 1.3, 0.072, 1.366, 1.152, 0.143],
  [0.182, 0.828, 1.276, 0.065, 1.333, 0.958, 0.247],
  [0.432, 0.838, 1.18, -0.037, 1.118, 0.764, 0.244],
  [0.724, 0.923, 1.054, -0.029, 1.19, 0.745, 0.247],
  [0.84, 0.825, 0.942, 0.092, 0.796, 0.714, 0.303],
  [0.802, 0.713, 0.998, 0.252, 0.19, 0.632, 0.33],
].map((row) => {
  const c = Math.cos(-0.48 * Math.PI),
    s = Math.sin(-0.48 * Math.PI)
  const place = (x, y, z) => [143.452 - s * x - c * y, 5.174 + c * x - s * y, 15.300303 + z]
  return [...place(...row), ...place(...row.slice(3)), row[6]]
})
export function marquetry(duration) {
  return teaCamera(duration, cardRoom, 1)
}

// View from the hearth. The pause over the seconds dial is timed to
// two o'clock. Steer past each taper without ever touching the wax.
const chimneypiece = [
  [0.08, -1.232, 0.064, 0, -0.096, 0.026, 0.464],
  [0.35, -1.14, 0.192, 0.12, -0.09, 0.085, 0.338],
  [0.607, -0.871, 0.243, 0.618, -0.017, 0.044, 0.279],
  [0.837, -0.618, 0.216, 0.853, -0.021, 0.064, 0.158],
  [0.917, -0.512, 0.04, 0.849, -0.024, -0.099, 0.106],
  [0.772, -0.579, -0.095, 0.635, -0.041, -0.227, 0.161],
  [0.537, -0.549, -0.094, 0.341, -0.082, -0.189, 0.163],
  [0.457, -0.471, 0.061, 0.242, -0.109, -0.007, 0.134],
  [0.566, -0.46, 0.163, 0.171, -0.131, 0.058, 0.144],
  [0.433, -0.573, 0.331, 0.144, -0.103, 0.12, 0.176],
  [0.24, -0.459, 0.412, 0.026, -0.012, 0.319, 0.173],
  [0.063, -0.519, 0.49, 0, -0.048, 0.342, 0.135],
  [-0.237, -0.592, 0.351, -0.062, -0.045, 0.282, 0.191],
  [-0.493, -0.539, 0.127, -0.246, -0.066, 0.007, 0.156],
  [-0.677, -0.514, 0.125, -0.595, -0.028, 0.032, 0.162],
  [-0.843, -0.484, 0.21, -0.854, -0.018, 0.068, 0.127],
  [-0.78, -0.603, 0.142, -0.633, -0.029, 0.097, 0.116],
  [-0.553, -0.72, 0.039, -0.263, -0.102, -0.042, 0.231],
  [-0.377, -0.651, -0.107, -0.181, -0.108, -0.207, 0.134],
  [-0.228, -0.508, -0.045, -0.117, -0.162, -0.094, 0.109],
  [-0.091, -0.504, 0.087, -0.071, -0.162, 0.079, 0.115],
  [0.055, -0.561, 0.101, 0.042, -0.162, 0.089, 0.143],
  [0.077, -0.627, 0.006, 0.041, -0.159, -0.02, 0.18],
  [0.033, -0.512, -0.052, 0.002, -0.165, -0.042, 0.098],
  [-0.011, -0.483, -0.082, 0, -0.161, -0.061, 0.077],
  [-0.036, -0.544, -0.102, 0.002, -0.162, -0.07, 0.089],
  [-0.117, -0.734, -0.079, 0, -0.155, -0.105, 0.184],
  [-0.214, -0.927, -0.04, -0.047, -0.121, -0.061, 0.279],
  [-0.14, -1.142, -0.014, -0.018, -0.105, 0.014, 0.411],
].map((row) => {
  const place = (x, y, z) => [127.095 - y, x, 17.055564 + z]
  return [...place(...row), ...place(...row.slice(3)), row[6]]
})
export function pendule(duration) {
  return teaCamera(duration, chimneypiece, 1)
}

// B deck. Follow the inlaid shoulder over the lip and return by way of
// the foot of the basin. Finally the valise rail is low enough to see
// which straps pass beneath the rounded metal corner fittings.
function berth(row) {
  const place = (x, y, z) => [92.911 - y, 10.859 + x, 12.388673 + z]
  return [...place(...row), ...place(...row.slice(3)), row[6]]
}
const ablution = [
  [1.392, -1.492, 1.438, 1.455, -2.438, 1.09, 0.42],
  [1.58, -1.691, 1.407, 1.259, -2.473, 1.124, 0.293],
  [1.654, -1.933, 1.291, 1.16, -2.487, 1.143, 0.211],
  [1.446, -2.087, 1.236, 1.166, -2.431, 1.102, 0.166],
  [1.285, -2.095, 1.411, 1.22, -2.484, 1.236, 0.128],
  [1.223, -2.238, 1.581, 1.172, -2.497, 1.237, 0.153],
  [1.066, -2.352, 1.623, 1.119, -2.5, 1.22, 0.144],
  [0.864, -2.307, 1.46, 1.014, -2.496, 1.193, 0.114],
  [0.651, -2.195, 1.224, 1.002, -2.474, 1.123, 0.126],
  [0.653, -2.039, 1.078, 1.051, -2.436, 1.043, 0.14],
  [0.912, -2.036, 0.955, 1.084, -2.461, 0.97, 0.154],
  [1.157, -2.018, 0.986, 1.175, -2.441, 0.98, 0.126],
  [1.326, -1.879, 1.101, 1.273, -2.46, 0.995, 0.17],
  [1.521, -1.84, 1.055, 1.524, -2.254, 0.989, 0.124],
  [1.852, -1.848, 1.022, 1.663, -2.271, 1.002, 0.097],
  [2.05, -1.864, 1.217, 1.687, -2.315, 1.026, 0.182],
  [2.048, -2.057, 1.328, 1.668, -2.41, 1.032, 0.19],
  [1.895, -2.229, 1.496, 1.618, -2.46, 1.022, 0.196],
  [1.681, -2.335, 1.584, 1.591, -2.459, 0.931, 0.279],
  [1.501, -2.264, 1.604, 1.561, -2.547, 0.99, 0.242],
  [1.435, -2.102, 1.389, 1.563, -2.548, 1.002, 0.16],
  [1.326, -1.914, 1.238, 1.587, -2.414, 1.006, 0.199],
  [1.318, -1.616, 1.261, 1.553, -2.445, 1.03, 0.322],
].map(berth)
const voyage = [
  [-0.507, -1.282, 1.239, -1.307, -2.112, 0.462, 0.635],
  [-0.727, -1.421, 1.011, -1.291, -2.234, 0.511, 0.451],
  [-0.768, -1.736, 0.768, -1.128, -2.214, 0.589, 0.23],
  [-0.842, -1.921, 0.656, -1.139, -2.212, 0.674, 0.134],
  [-1.065, -1.913, 0.822, -1.133, -2.186, 0.694, 0.085],
  [-1.228, -1.767, 0.851, -1.221, -2.165, 0.657, 0.109],
  [-1.31, -1.693, 0.826, -1.412, -2.151, 0.655, 0.143],
  [-1.443, -1.825, 0.697, -1.431, -2.142, 0.634, 0.097],
  [-1.626, -1.785, 0.566, -1.489, -2.149, 0.559, 0.102],
  [-1.749, -1.696, 0.516, -1.625, -2.205, 0.524, 0.149],
  [-1.869, -1.741, 0.708, -1.718, -2.223, 0.66, 0.175],
  [-1.901, -1.839, 0.932, -1.738, -2.232, 0.699, 0.145],
  [-1.805, -1.679, 1.176, -1.573, -2.365, 0.728, 0.244],
  [-1.74, -1.478, 1.063, -1.392, -2.203, 0.631, 0.278],
  [-1.658, -1.39, 0.831, -1.414, -2.149, 0.562, 0.257],
  [-1.62, -1.318, 0.582, -1.67, -2.103, 0.382, 0.243],
  [-1.729, -1.55, 0.443, -1.728, -2.079, 0.297, 0.165],
  [-1.814, -1.708, 0.249, -1.771, -2.091, 0.271, 0.143],
  [-1.697, -1.706, 0.19, -1.585, -2.061, 0.198, 0.138],
  [-1.497, -1.672, 0.157, -1.471, -2.048, 0.139, 0.187],
  [-1.281, -1.621, 0.212, -1.343, -2.048, 0.184, 0.153],
  [-1.195, -1.652, 0.338, -1.376, -2.076, 0.341, 0.147],
  [-1.063, -1.735, 0.369, -1.153, -2.062, 0.31, 0.119],
  [-0.728, -1.682, 0.434, -0.98, -2.082, 0.38, 0.179],
  [-0.568, -1.561, 0.663, -1.129, -2.125, 0.386, 0.286],
  [-0.473, -1.422, 0.985, -1.273, -2.116, 0.482, 0.523],
].map(berth)
export function ewer(duration) {
  return teaCamera(duration, ablution, 1)
}
export function valise(duration) {
  return teaCamera(duration, voyage, 1)
}

// Keep the camera to the cabin side of the brass stops. Both silk and
// the polished lamp arm are inspected against the light, then in shadow.
const lampArc = [
  [-1.634, -0.31, 1.559, -2.431, 0.086, 1.683, 0.295],
  [-1.894, -0.177, 1.714, -2.409, 0.086, 1.757, 0.192],
  [-2.093, -0.152, 1.758, -2.397, 0.085, 1.754, 0.153],
  [-2.154, -0.133, 1.576, -2.391, 0.084, 1.646, 0.122],
  [-1.951, -0.068, 1.412, -2.472, 0.086, 1.559, 0.146],
  [-2.046, 0.28, 1.431, -2.489, 0.086, 1.519, 0.131],
  [-2.106, 0.482, 1.51, -2.491, 0.086, 1.538, 0.137],
  [-2.201, 0.436, 1.54, -2.49, 0.086, 1.579, 0.112],
  [-2.096, 0.452, 1.751, -2.431, 0.086, 1.67, 0.188],
  [-1.936, 0.461, 1.874, -2.381, 0.084, 1.761, 0.177],
  [-1.846, 0.274, 1.986, -2.371, 0.085, 1.799, 0.18],
  [-1.69, 0.025, 1.884, -2.378, 0.084, 1.752, 0.252],
  [-1.581, -0.18, 1.695, -2.431, 0.085, 1.696, 0.318],
].map(berth)
const glassArc = [
  [1.882, -1.599, 1.243, 2.365, -1.831, 1.208, 0.208],
  [1.98, -1.717, 1.164, 2.354, -1.831, 1.154, 0.112],
  [2.058, -1.906, 1.047, 2.355, -1.831, 1.114, 0.101],
  [2.031, -2.011, 1.27, 2.356, -1.824, 1.229, 0.124],
  [1.984, -1.808, 1.428, 2.394, -1.879, 1.303, 0.16],
  [1.815, -1.553, 1.538, 2.428, -1.766, 1.364, 0.278],
  [1.613, -1.284, 1.621, 2.548, -1.439, 1.501, 0.493],
  [1.495, -1.114, 1.68, 2.537, -1.18, 1.58, 0.629],
  [1.714, -0.891, 1.604, 2.529, -1.193, 1.647, 0.481],
  [2.016, -0.984, 1.569, 2.543, -1.317, 1.746, 0.272],
  [2.036, -1.279, 1.564, 2.532, -1.497, 1.826, 0.186],
  [1.994, -1.512, 1.617, 2.514, -1.628, 1.73, 0.186],
  [1.845, -1.571, 1.478, 2.413, -1.756, 1.387, 0.269],
].map(berth)
export function sconce(duration) {
  return teaCamera(duration, lampArc, 2)
}
export function porthole(duration) {
  return teaCamera(duration, glassArc, 1)
}

// Follow the writing, not every wrist tremor. A change of direction starts
// before Clara lifts her hand. While the ink dries we see her expression.
// The time axis is the one used by letterdesk::path, in real seconds.
const nibRail = [
  // time, eye, aim, half-height of field in metres at focus
  [0, 90.933, 12.003, 13.665, 90.749, 12.129, 13.227, 0.174],
  [6.23, 90.923, 12.041, 13.609, 90.749, 12.117, 13.216, 0.142],
  [10.3586667, 90.9088, 12.05107, 13.6039, 90.758, 12.1432895, 13.2141193, 0.1224],
  [13.72, 90.874, 12.023, 13.569, 90.756, 12.169, 13.218, 0.1047],
  [16.04, 90.991, 11.698, 13.645, 91.065, 12.147, 13.396, 0.256],
  [18.14, 90.787, 11.809, 13.604, 91.18, 12.162, 13.537, 0.151],
  [19.34, 90.761, 11.824, 13.589, 91.184, 12.166, 13.547, 0.147],
  [21.49, 90.959, 11.694, 13.637, 91.072, 12.142, 13.391, 0.247],
  [24.14, 90.91, 11.971, 13.585, 90.779, 12.118, 13.219, 0.117],
  [29.28, 90.906, 12.061, 13.604, 90.788, 12.175, 13.227, 0.122],
  [31.07, 90.921, 12.052, 13.576, 90.794, 12.216, 13.256, 0.148],
  [34.93, 90.838, 12.214, 13.521, 90.783, 12.538, 13.268, 0.137],
  [37.33, 90.748, 12.185, 13.493, 90.782, 12.501, 13.276, 0.158],
  [41.2, 90.524, 11.932, 13.577, 90.916, 12.178, 13.351, 0.314],
  [47, 90.544, 11.73, 13.517, 91.013, 12.143, 13.459, 0.202],
  [57.46, 90.689, 11.699, 13.613, 91.274, 12.174, 13.496, 0.251],
  [65, 90.649, 11.622, 13.594, 91.155, 12.159, 13.49, 0.239],
  [76, 90.545, 11.539, 13.685, 90.887, 12.141, 13.366, 0.337],
]
export function nib() {
  const travel = (t, tall, aspect) => {
    let n = 1
    while (n < nibRail.length - 1 && t > nibRail[n][0]) n++
    const [a, b, c, d] = [n - 2, n - 1, n, n + 1].map((i) => nibRail[max(0, min(i, nibRail.length - 1))])
    const dt = c[0] - b[0],
      u = max(0, min(1, (t - b[0]) / dt))
    // Times are nonuniform. Limit the slopes next to short holds.
    const k = b.map((v, i) => {
      const cut = (e, z) => 0.75 * min(0.44, dt / (z[0] - e[0])) * (z[i] - e[i])
      const m0 = cut(a, c),
        m1 = cut(b, d)
      return lerp(v, c[i], u * u * (3 - 2 * u)) + u * (1 - u) * ((1 - u) * m0 - u * m1)
    })
    const p = k.slice(1, 4),
      q = k.slice(4, 7)
    const letter = 1 - ease(t, 31, 34)
    const view = letter * (1 - ease(t, 13.75, 17.1) + ease(t, 19.44, 23.74))
    const radius = k[7] / min(1, max(0.36, aspect * (1.131 - 0.205 * view)))
    const dist = Math.hypot(...q.map((x, i) => x - p[i]))
    return [local(p), local(q), min(88, (360 / Math.PI) * Math.atan2(radius, dist))]
  }
  const frame = travel(5.68, false, 1.77)
  frame.upright = travel(5.68, true, 0.59)
  frame.travel = travel
  frame.adaptive = true
  return frame
}

// D deck. Both lenses stay on the service side of the guest. The first
// rail looks through double-walled glass, then up into the pleated silk.
// Keeping the wrist below the lens leaves the glass leg visible while
// Luc carries the dish across the far edge of the field.
const claretRail = [
  [131.906, 9.119, 7.494, 131.737, 9.444, 7.423, 0.094],
  [131.837, 9.133, 7.458, 131.728, 9.429, 7.442, 0.069],
  [131.753, 9.184, 7.428, 131.728, 9.427, 7.417, 0.059],
  [131.697, 9.203, 7.422, 131.729, 9.427, 7.389, 0.041],
  [131.626, 9.243, 7.467, 131.734, 9.429, 7.451, 0.048],
  [131.557, 9.299, 7.526, 131.729, 9.43, 7.467, 0.056],
  [131.527, 9.319, 7.647, 131.742, 9.435, 7.481, 0.094],
  [131.551, 9.188, 7.69, 131.922, 9.382, 7.614, 0.14],
  [131.631, 9.051, 7.728, 131.935, 9.372, 7.63, 0.151],
  [131.82, 8.979, 7.714, 131.964, 9.379, 7.686, 0.116],
  [131.993, 8.996, 7.683, 131.955, 9.374, 7.687, 0.092],
  [132.04, 9.054, 7.621, 131.988, 9.263, 7.627, 0.062],
  [132.017, 9.045, 7.545, 131.946, 9.276, 7.599, 0.058],
  [131.959, 9.046, 7.468, 131.954, 9.378, 7.533, 0.108],
  [131.941, 9.028, 7.427, 131.953, 9.378, 7.426, 0.075],
  [131.933, 9.034, 7.461, 131.947, 9.375, 7.421, 0.084],
  [131.946, 8.971, 7.597, 131.777, 9.463, 7.458, 0.168],
  [131.968, 9.03, 7.591, 131.751, 9.496, 7.451, 0.143],
]
const leatherRail = [
  [134.124, 9.038, 7.614, 133.763, 9.204, 7.556, 0.108],
  [134.051, 9.126, 7.621, 133.755, 9.264, 7.573, 0.077],
  [133.973, 9.228, 7.597, 133.761, 9.277, 7.561, 0.047],
  [133.969, 9.323, 7.549, 133.75, 9.248, 7.564, 0.041],
  [134.037, 9.32, 7.471, 133.764, 9.207, 7.525, 0.087],
  [134.127, 9.243, 7.378, 133.856, 9.302, 7.381, 0.142],
  [134.14, 9.203, 7.384, 134.043, 9.463, 7.239, 0.121],
  [133.989, 9.242, 7.427, 134.204, 9.449, 7.252, 0.075],
  [134.008, 9.267, 7.366, 134.227, 9.449, 7.247, 0.056],
  [134.059, 9.204, 7.285, 134.201, 9.446, 7.228, 0.06],
  [134.119, 9.144, 7.222, 134.206, 9.446, 7.162, 0.095],
  [134.145, 9.167, 7.285, 134.186, 9.448, 7.134, 0.087],
  [134.028, 9.238, 7.379, 133.846, 9.379, 7.234, 0.092],
  [134.004, 9.274, 7.454, 133.798, 9.264, 7.207, 0.115],
  [134.123, 9.217, 7.544, 133.784, 9.196, 7.343, 0.185],
  [134.138, 9.089, 7.56, 133.766, 9.191, 7.482, 0.17],
]
export function crystal(duration) {
  return teaCamera(duration, claretRail, 1)
}
export function walnut(duration) {
  return teaCamera(duration, leatherRail, 1)
}

const naperyRail = [
  [135.202, 8.608, 7.597, 134.975, 8.887, 7.382, 0.115],
  [135.161, 8.642, 7.618, 134.972, 8.892, 7.38, 0.086],
  [135.089, 8.661, 7.559, 134.942, 8.902, 7.383, 0.061],
  [134.976, 8.653, 7.473, 134.979, 8.886, 7.383, 0.065],
  [134.842, 8.65, 7.508, 134.994, 8.902, 7.383, 0.058],
  [134.741, 8.771, 7.535, 134.976, 8.892, 7.385, 0.064],
  [134.688, 8.858, 7.624, 134.912, 8.949, 7.387, 0.071],
  [134.742, 8.924, 7.723, 134.933, 8.941, 7.391, 0.097],
  [134.841, 8.848, 7.776, 134.946, 8.918, 7.396, 0.144],
  [134.93, 8.72, 7.701, 134.992, 8.914, 7.383, 0.129],
  [135.043, 8.616, 7.633, 135.037, 8.935, 7.385, 0.105],
  [135.159, 8.547, 7.582, 135.024, 8.911, 7.383, 0.148],
]
const pantryRail = [
  [120.997, -0.807, 8.418, 120.677, -0.882, 8.278, 0.084],
  [121.018, -0.942, 8.416, 120.681, -0.911, 8.27, 0.09],
  [121.09, -1.187, 8.437, 120.67, -0.976, 8.269, 0.146],
  [121.154, -1.295, 8.292, 120.681, -1.331, 8.179, 0.173],
  [121.18, -1.361, 8.227, 120.686, -1.487, 8.043, 0.129],
  [121.092, -1.442, 8.174, 120.672, -1.504, 8.034, 0.084],
  [121.04, -1.538, 8.125, 120.668, -1.487, 8.028, 0.073],
  [121.081, -1.483, 8.036, 120.672, -1.483, 8.012, 0.109],
  [121.217, -1.296, 8.001, 120.692, -1.146, 7.92, 0.214],
  [121.255, -1.031, 7.958, 120.713, -0.912, 7.761, 0.247],
  [121.148, -0.822, 7.852, 120.733, -0.907, 7.734, 0.149],
  [121.063, -0.718, 7.817, 120.762, -0.882, 7.69, 0.084],
  [121.006, -0.733, 7.872, 120.76, -0.903, 7.665, 0.105],
  [121.196, -0.903, 7.944, 120.752, -0.922, 7.716, 0.165],
  [121.288, -0.96, 8.192, 120.699, -0.904, 8.029, 0.205],
  [121.193, -0.833, 8.437, 120.664, -0.895, 8.235, 0.174],
]
export function napery(duration) {
  return teaCamera(duration, naperyRail, 1)
}
export function pantry(duration) {
  return teaCamera(duration, pantryRail, 1)
}

// A dolly along the hearth. Both people sit behind the taking camera.
// At tea time the reflected line of sight passes just above the mantel.
const silvered = [
  [129.12, -0.616, 17.696, 126.79, 0.005, 17.413, 0.773],
  [128.839, -0.652, 17.794, 126.79, 0.018, 17.474, 0.599],
  [128.627, -0.705, 17.876, 126.79, 0.024, 17.573, 0.417],
  [128.561, -0.632, 17.94, 126.79, 0.062, 17.652, 0.329],
  [128.414, -0.481, 17.977, 126.79, 0.154, 17.703, 0.29],
  [128.338, -0.246, 17.946, 126.79, 0.307, 17.66, 0.304],
  [128.291, 0.022, 17.891, 126.79, 0.47, 17.6, 0.363],
  [128.243, 0.275, 17.734, 126.79, 0.562, 17.496, 0.435],
  [128.197, 0.532, 17.482, 126.79, 0.63, 17.32, 0.459],
  [128.23, 0.736, 17.271, 126.86, 0.58, 17.211, 0.482],
  [128.346, 0.885, 17.116, 126.9, 0.42, 17.11, 0.532],
  [128.554, 0.973, 17.062, 126.91, 0.293, 17.094, 0.584],
  [128.817, 1.027, 17.253, 126.79, 0.313, 17.227, 0.687],
  [128.977, 0.92, 17.571, 126.79, 0.263, 17.365, 0.738],
  [129.071, 0.748, 17.786, 126.79, 0.183, 17.496, 0.709],
  [129.092, 0.494, 17.911, 126.79, 0.074, 17.562, 0.673],
  [129.105, 0.186, 17.966, 126.79, 0.02, 17.609, 0.617],
  [129.156, -0.055, 18.007, 126.79, 0.009, 17.657, 0.54],
  [129.305, -0.242, 17.973, 126.79, 0.038, 17.609, 0.567],
  [129.427, -0.367, 17.862, 126.79, 0.016, 17.586, 0.679],
  [129.362, -0.514, 17.738, 126.79, -0.048, 17.463, 0.771],
]
export function lookingGlass(duration) {
  return teaCamera(duration, silvered, 1)
}
