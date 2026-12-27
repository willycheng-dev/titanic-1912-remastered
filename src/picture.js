import { shots, shotAt, sim, length as worldLength, clamp } from './cuts.js'
import plan from './picture.json'

// The preserved 3D tour has its own timebase. Keep legacy #view links,
// physical lens positions, night simulation and depth soundings intact.
export const feature = plan.map(([id, start, end, from, to], index) => ({
  id, start, end, from, to, index,
  get name() { return shots[id].name }
}))
export const length = feature[feature.length - 1].end
export const ocean = feature.find((p) => shots[p.id].key === 'night').start
export const roll = (explore) => explore ? shots : feature
export const runtime = (explore) => explore ? worldLength : length

export function cut(t, explore = false) {
  if (explore) return shotAt(t)
  for (let i = feature.length - 1; i > 0; --i)
    if (feature[i].start <= t) return feature[i]
  return feature[0]
}
export function source(t) {
  const s = cut(t)
  return s.from + (s.to - s.from) * clamp((t - s.start) / (s.end - s.start))
}
export const moment = (t) => sim(source(t))
const nearest = new Map([[3, 2], [4, 2], [6, 5], [10, 7], [12, 11], [13, 14],
  [15, 16], [17, 16], [18, 19], [20, 21], [23, 22], [24, 21], [25, 14], [26, 14]])
export function toFilm(t) {
  const { id } = shotAt(t)
  if (nearest.has(id)) return feature.find((p) => p.id === nearest.get(id)).start
  const s = feature.find(p => p.id === id)
  // A visitor can stand outside the edited handles of a retained shot.
  // Keep that visitor inside the same shot on return.
  const p = (t - s.from) / (s.to - s.from)
  if (t >= worldLength) return length
  return Math.min(s.end - 1 / 24000, s.start + (s.end - s.start) * clamp(p))
}
export function neighbor(t, explore, step) {
  const r = roll(explore)
  const i = r.indexOf(cut(t, explore))
  return r[clamp(i + step, 0, r.length - 1)].start
}
