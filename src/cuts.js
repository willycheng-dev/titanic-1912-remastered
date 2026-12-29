import views from './angles.json'
import * as rig from '../show/china.js'
import { aboard } from '../show/route.js'
export const clamp = (x, l = 0, h = 1) => Math.max(l, Math.min(h, x))
const mix = (a, b, f) => a + (b - a) * f
const blend = (a, b, u) => a.map((x, i) => mix(x, b[i], u))
const add = (a, b) => a.map((x, i) => x + b[i])
const glide = (u) => 0.58 * u + 0.42 * u * u * u * (10 + u * (-15 + 6 * u))
export const length = 256
export const shots = []
const addShot = (start, key, name, camera, parts, sky = 'day') =>
  shots.push({ start, key, name, camera, parts, sky })
function ship(t, label, p, q, a, b, l, r, parts = ['offing'], sky = 'day') {
  addShot(
    t,
    'ship',
    label,
    (u, aspect) => {
      const wide = Math.max(1, 1.85 / aspect)
      const at = blend(q, b, u),
        base = blend(p, a, u)
      const travel = blend(at, base, wide ** 0.61)
      const arc = 4 * u * (1 - u),
        dx = base[0] - at[0],
        dy = base[1] - at[1],
        d = Math.hypot(dx, dy) || 1
      const bow = arc * Math.min(d * 0.019, 1.45)
      return {
        pos: add(travel, [(-dy / d) * bow, (dx / d) * bow, bow * 0.48]),
        at,
        fov: mix(l, r, u) * wide ** 0.25,
      }
    },
    parts,
    sky
  )
}
function room(t, key, name, i, pan = 0.23, push = 0.16, lift = 0.04) {
  const parts = key === 'stair' ? ['prom', 'stair'] : key === 'lounge' ? ['lounge', 'prom'] : [key]
  addShot(
    t,
    key,
    name,
    (u, aspect) => {
      const [p, q, fov] = views[key][i],
        d = Math.hypot(...p.map((x, i) => q[i] - x))
      const side = [(q[1] - p[1]) / d, (p[0] - q[0]) / d, 0]
      const curve = 4 * u * (1 - u)
      const pos = add(
        blend(p, q, u * Math.min(push, 1.25 / d)),
        side.map(
          (x, k) => pan * x * (u - 0.45 + 0.065 * curve) + (k === 2 ? lift * u + 0.055 * curve : 0)
        )
      )
      const at = blend(q, add(q, side), 0.14 * pan * (u - 0.5))
      return {
        pos: aboard(pos),
        at: aboard(at),
        fov: Math.min(84, (fov - 6 - 3 * u) * Math.max(1, 0.97 / aspect) ** 0.53),
      }
    },
    parts
  )
}
// Each macro move is a short arc about a material detail. Distances are
// ship metres. The off-axis bow gives slow foreground / background parallax.
function macro(t, key, name, p, q, a, b, l, r, bow) {
  addShot(
    t,
    key,
    name,
    (u, aspect) => {
      const pos = add(
        blend(p, a, u),
        bow.map((x) => 4 * u * (1 - u) * x)
      )
      const fov = Math.min(
        79,
        (360 / Math.PI) *
          Math.atan(Math.tan((mix(l, r, u) * Math.PI) / 360) * Math.max(1, 1.03 / aspect))
      )
      return { pos, at: blend(q, b, u), fov }
    },
    key === 'lounge' ? ['lounge', 'prom'] : [key]
  )
}
function clockDial(t) {
  const rail = rig.timepiece(24)
  addShot(
    t,
    'stair',
    '榮譽與光榮',
    (u, aspect) => {
      const [p, q, fov] = rail.travel(24 * mix(0.78, 1.14, u), aspect < 0.95, aspect)
      return { pos: aboard(p), at: aboard(q), fov }
    },
    ['prom', 'stair']
  )
}
ship(0, '北大西洋', [-79, -180, 82], [110, 0, 12], [-42, -192, 52], [115, 0, 12], 36, 33)
ship(7, '破浪的船首', [-49, -45, 5], [12, 0, 11], [-28, -42, 9], [15, 0, 10], 36, 31, [
  'stem',
  'forward',
])
ship(13, '駕駛台', [30, -34, 26], [58, -4, 20], [39, -29, 30], [61, -3, 21], 37, 34, [
  'forward',
  'house',
])
ship(
  19.95,
  '錨鏈與絞盤',
  [11.1, -0.01, 15.42],
  [11.86, -1.12, 14.98],
  [11.66, 0.22, 15.21],
  [11.93, -1.19, 14.98],
  43,
  32,
  ['stem']
)
ship(24.9, '艇甲板', [61, -35, 30], [76, -9, 20], [78, -32, 24], [88, -9, 20], 37, 33, [
  'forward',
  'house',
  'after',
])
room(30, 'prom', '散步甲板', 0, 0.54, 0.22)
room(35, 'prom', '廊窗', 3, -0.32, 0.19)
room(39.5, 'stair', '頭等大樓梯', 0, 0.96, 0.21, 0.34)
room(45, 'stair', '玻璃穹頂', 5, -0.69, 0.12, 0.42)
clockDial(49.5)
room(54.4, 'stair', '雕花扶梯', 3, -0.39, 0.1, -0.26)
room(58.9, 'lounge', '路易十五交誼廳', 0, 0.65, 0.24)
macro(
  64,
  'lounge',
  '提花絨面',
  [143.87, 5.53, 16.11],
  [143.52, 4.94, 16.005],
  [143.53, 5.45, 16.25],
  [143.47, 4.84, 16.18],
  42,
  34,
  [0.018, 0.041, 0.023]
)
macro(
  68.5,
  'lounge',
  '座鐘',
  [127.79, -0.465, 17.046],
  [127.2, -0.194, 17.001],
  [127.681, -0.094, 17.191],
  [127.215, -0.045, 17.128],
  43,
  34,
  [0.048, 0.008, 0.024]
)
macro(
  73,
  'lounge',
  '瓷杯與茶席',
  [135.791, 3.287, 16.291],
  [136.138, 3.506, 16.11],
  [136.041, 3.065, 16.216],
  [136.145, 3.5, 16.095],
  35,
  26,
  [-0.023, -0.032, 0.018]
)
room(77.7, 'passage', '頭等艙走廊', 1, -0.18, 0.24)
room(82.4, 'suite', '頭等套房', 0, -0.23, 0.15)
macro(
  87.3,
  'suite',
  '旅行箱',
  [94.689, 9.788, 13.205],
  [95.077, 9.615, 13.067],
  [94.624, 9.426, 13.062],
  [95.063, 9.452, 13.016],
  38,
  29,
  [-0.044, -0.011, 0.035]
)
macro(
  92.2,
  'suite',
  '瓷壺',
  [95.211, 11.479, 13.769],
  [95.395, 11.9, 13.56],
  [94.982, 11.632, 13.485],
  [95.389, 11.902, 13.497],
  49,
  43,
  [-0.034, -0.037, 0.025]
)
macro(
  97.6,
  'suite',
  '舷窗',
  [93.753, 12.326, 14.146],
  [94.092, 13.395, 13.959],
  [94.078, 12.791, 13.984],
  [94.132, 13.401, 14.017],
  53,
  44,
  [-0.059, 0.017, 0.021]
)
room(102.6, 'arrival', '接待大廳', 3, 0.58, 0.16, 0.15)
room(107.66, 'dine', '頭等餐廳', 0, -0.33, 0.14)
macro(
  112.2,
  'dine',
  '水晶杯',
  [131.666, 9.141, 7.435],
  [131.74, 9.428, 7.433],
  [131.503, 9.23, 7.552],
  [131.739, 9.435, 7.486],
  32,
  37,
  [-0.012, -0.018, 0.008]
)
macro(
  117,
  'dine',
  '白麻與銀器',
  [135.152, 8.619, 7.645],
  [134.975, 8.892, 7.382],
  [134.953, 8.571, 7.488],
  [134.967, 8.877, 7.385],
  34,
  31,
  [0.015, -0.024, 0.029]
)
room(121.8, 'cafe', '巴黎咖啡廳', 0, 0.26, 0.19)
macro(
  126.6,
  'cafe',
  '午後茶點',
  [186.408, 13.259, 13.343],
  [186.279, 12.922, 13.225],
  [186.104, 13.265, 13.54],
  [186.181, 12.837, 13.244],
  35,
  38,
  [-0.008, 0.042, 0.024]
)
macro(
  131.5,
  'cafe',
  '花與藤椅',
  [185.629, 12.886, 13.523],
  [186.013, 12.983, 13.401],
  [185.654, 13.154, 13.564],
  [186.004, 13.006, 13.432],
  40,
  36,
  [-0.03, 0.006, 0.018]
)
ship(
  136,
  '船尾餘暉',
  [289, -63, 23],
  [232, 0, 10],
  [268, -61, 14],
  [222, 0, 12],
  40,
  38,
  ['stern', 'after', 'house'],
  'dusk'
)
ship(
  141,
  '最後的日落',
  [271, -203, 37],
  [152, 0, 10],
  [241, -209, 19],
  [143, 0, 9],
  35,
  33,
  ['offing'],
  'twilight'
)
export const ocean = 146.22
// Simulated event time is shared by the hull, particles, tracking camera and gauge.
// The opening of the last reel cuts forward from waterline impact to
// the already listing ship. No hold frame while waiting for the next shot.
export const timeline = [
  [163.22, 8.141],
  [171.22, 16.5],
  [179.22, 26.4],
  [186.72, 33.3],
  [192.72, 39.8],
  [201, 53],
  [207, 66],
  [217, 94],
  [226, 117],
  [232, 126],
  [239, 135],
  [247, 143],
  [256, 152],
]
export function sim(t) {
  if (t < 163.22) return t - 163.22
  const i = Math.max(
    1,
    timeline.findIndex(([v]) => v >= t)
  )
  const [a, p] = timeline[i - 1],
    [b, q] = timeline[i]
  return mix(p, q, clamp((t - a) / (b - a)))
}
for (const [t, s, v] of [
  [ocean, '冰海之夜', 0],
  [151.22, '右舷擦撞', 0],
  [157.22, '水線之下', 0],
  [163.22, '船首吃水', 0],
  [171.22, '船尾抬升', 3],
  [179.22, '第三、四煙囪間斷裂', 0],
  [186.72, '龍骨牽引', 1],
  [192.72, '船尾直立', 0],
  [201, '沉入海中', 3],
  [207, '微光帶', 0],
  [217, '午夜帶', 4],
  [226, '深海', 1],
  [232, '海床浮現', 3],
  [239, '觸底分離', 0],
  [247, '海底長眠', 3],
]) {
  addShot(t, 'night', s, v, [])
}
export const chapters = [
  [0, '北大西洋'],
  [19.95, '甲板機械'],
  [30, '散步甲板'],
  [39.5, '大樓梯'],
  [58.9, '交誼廳'],
  [77.7, '頭等套房'],
  [102.6, '接待廳與餐廳'],
  [121.8, '巴黎咖啡廳'],
  [136, '日落'],
  [ocean, '冰海碰撞'],
  [179.22, '船體斷裂'],
  [201, '深海下沉'],
  [239, '觸底'],
]
shots.forEach((s, i) => {
  s.id = i
  s.end = shots[i + 1]?.start ?? length
})
export function shotAt(t) {
  for (let i = shots.length - 1; i > 0; i--) if (shots[i].start <= t) return shots[i]
  return shots[0]
}
export const shotPose = (s, t, ar) => s.camera(glide(clamp((t - s.start) / (s.end - s.start))), ar)
