// The common navigation surface is in metres. Local x = starboard, y = forward,
// z = up. Door and deck transitions preserve the integrator, look and film time.
import { Lift } from './lift.js'
export const centre = 97.93,
  datum = 15.488673
export const aboard = ([x, y, z]) => [centre - y, x, datum + z]
export const local = ([u, v, h]) => [v, centre - u, h - datum]
const { sin, cos, abs, max, min, hypot, pow, PI } = Math
export const clamp = (t, a = 0, b = 1) => min(b, max(a, t))
const mix = (a, b, u) => a + (b - a) * u
const smooth = (u) => (u = clamp(u)) * u * (3 - 2 * u)
const ramp = (a, b, x) => smooth((x - a) / (b - a))
const ease = (u) => (u = clamp(u)) * u * u * (10 + u * (6 * u - 15))
const sheer = (x) => 3.1 * pow(max(0, 1 - x / 130), 2) + 1.8 * pow(max(0, (x - 140) / 129), 2)
export const rise = (y) => (sheer(centre - y) - sheer(centre)) * ramp(1.84, 7.3, abs(y))
export const width = (y) => 1.287 + 0.856 * clamp((1.84 - y) / 3.19) ** 2
const height = (a) => (a > 0 ? 3.15 : a === -3 ? -8.7 : a === -2 ? -5.9 : a * 3.1)
const levels = [0, 1, -1, -2, -3]
const within = (x, y, [l, r, b, f], pad = 0) => x > l - pad && x < r + pad && y > b - pad && y < f + pad
const segment = (x, y, ax, ay, bx, by) => {
  let dx = bx - ax,
    dy = by - ay
  let t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy + 0.00000001))
  return hypot(x - ax - t * dx, y - ay - t * dy)
}
// Tables and armchairs have a low enough centre that the head and
// shoulders can pass above. Use a narrower knee envelope there. Round
// corners are important at the entrances to the window bays.
class Supper {
  constructor(area) {
    this.area = area
    this.cells = new Map()
    let used = 0
    const standing = new Set(area.occupants?.map((o) => o[1]) || [])
    const add = (x, y, rx, ry, turn, pad) => {
      const range = hypot(rx, ry) + pad,
        shape = { x, y, rx, ry, c: cos(turn), s: sin(turn), pad: pad * pad }
      for (let u = Math.floor(x - range); u <= x + range; u++)
        for (let v = Math.floor(y - range); v <= y + range; v++) {
          const k = u + 64 * v
          if (!this.cells.has(k)) this.cells.set(k, [])
          this.cells.get(k).push(shape)
        }
    }
    const sizes = {
      square: [0.543, 0.543],
      family: [0.709, 0.543],
      eight: [0.694, 0.694],
      six: [0.834, 0.542],
      ten: [1.449, 0.542],
    }
    for (const [i, [x, y, form, a, chairs]] of area.tablebook.entries()) {
      const size = sizes[form]
      if (size) add(x, y, ...size, a, 0.166)
      else add(x, y, 0, 0, 0, 0.754)
      for (const [j, [cx, cy, q]] of chairs.entries()) {
        const wide = standing.has(i) || (form === 'private' && j === 0)
        add(cx - 0.03 * sin(q), cy + 0.03 * cos(q), wide ? 0.316 : 0.258, 0.283, q, 0.152)
      }
      used += 1 + chairs.length
    }
    for (const [l, r, b, f, base, top] of area.solids.slice(used)) {
      if (base > -6.764 || top < -8.634) continue
      add((l + r) * 0.5, (b + f) * 0.5, (r - l) * 0.5, (f - b) * 0.5, 0, 0.197)
    }
  }
  clear(x, y) {
    if (!this.area.walk.some((w) => within(x, y, w))) return false
    const set = this.cells.get(Math.floor(x) + 64 * Math.floor(y))
    if (set)
      for (const box of set) {
        const dx = x - box.x,
          dy = y - box.y
        const u = max(0, abs(dx * box.c + dy * box.s) - box.rx)
        const v = max(0, abs(-dx * box.s + dy * box.c) - box.ry)
        if (u * u + v * v < box.pad) return false
      }
    return true
  }
}
class Swing {
  constructor(k, d) {
    this.id = k
    const [x, y, z, h, span, top, sign] = d.local
    Object.assign(this, { x, y, z, h, span, top, sign, t: 0, linger: 0, hold: false, lock: 0, angle: 0 })
  }
  point(x, y) {
    return [
      (x - this.x) * cos(this.h) + (y - this.y) * sin(this.h),
      this.sign * ((y - this.y) * cos(this.h) - (x - this.x) * sin(this.h)),
    ]
  }
  distance([x, y, z]) {
    return z < this.z || z > this.z + this.top + 0.01 ? 1e6 : hypot(x - this.x, y - this.y)
  }
  activate() {
    const hold = !(this.hold || this.t > 0.55)
    for (const d of this.pair ? [this, this.pair] : [this]) {
      d.waitBlocked = false
      d.hold = hold
      d.lock = hold ? 0 : 2.3
      if (!hold) d.linger = 0
    }
  }
  animating() {
    return (
      this.linger > 0 || this.lock > 0 || (!this.waitBlocked && (this.hold ? this.t < 1 : this.t > 0))
    )
  }
  leaf(x, y, angle = this.angle) {
    const [a, b] = this.point(x, y),
      r = this.span * 0.5
    return segment(a, b, 0.044, r, 0.044 + sin(angle) * this.span, r - cos(angle) * this.span)
  }
  step(at, dt, toward, drive, override) {
    const [x, y] = at
    let [a, b] = this.point(x, y)
    const dist = this.distance(at)
    this.lock = max(0, this.lock - dt)
    const beside = this.pair && abs((this.x + this.pair.x) * 0.5 - x) < 1.003 && dist < 2.674
    if (!this.lock && toward && (this.pair ? beside && abs(a) < 2.173 : abs(b) < 0.664 && dist < 1.992))
      this.linger = 1.61
    else this.linger = max(0, this.linger - dt)
    if (this.hold && dist > 3.87) this.hold = false
    // Keep the spring door clear of both shoulders while anyone remains
    // inside its sweep. Do not let it settle behind one shoulder on a stop.
    const occupied =
      this.t > 0.493 &&
      a > -0.293 &&
      a < this.span + 0.341 &&
      (this.pair ? beside : this.id === 'paris' && abs(b) < this.span * 0.5 + 0.242 && dist < 1.662)
    const opening = this.linger > 0 || this.hold || occupied
    let next = clamp(this.t + dt * (opening ? 1 / 0.812 : -1 / 1.04))
    let theta = 1.521 * ease((next - 0.114) / 0.886)
    this.waitBlocked =
      dist < 1.32 && this.leaf(x, y, theta) < 0.244 && this.leaf(x, y, theta) < this.leaf(x, y)
    if (this.waitBlocked) next = this.t
    this.waitBlocked ||= occupied && next >= 1
    this.t = next
    this.angle = 1.521 * ease((next - 0.114) / 0.886)
    drive[this.id] = this.angle * this.sign
    drive[this.id + '.lever'] =
      -0.46 * this.sign * ramp(0.003, 0.142, next) * (1 - ramp(0.376, 0.697, next))
    if (override && this.id in override) {
      drive[this.id] = override[this.id]
      drive[this.id + '.lever'] = override[this.id + '.lever'] || 0
      this.angle = this.sign * override[this.id]
      this.waitBlocked = true
    }
  }
}
export class Passage {
  constructor(areas) {
    this.rooms = areas
    this.lowerway = areas.find((r) => r.lowerway)?.lowerway
    this.well = areas.find((r) => (r.full || r.name) === 'stair')
    this.descent = areas.find((r) => r.descent)
    this.arrival = areas.find((r) => r.arrival)
    this.lift = new Lift(this)
    this.cabin = areas.find((r) => (r.full || r.name) === 'suite')
    this.passage = areas.find((r) => (r.full || r.name) === 'passage')
    this.cafe = areas.find((r) => (r.full || r.name) === 'cafe')
    const feast = areas.find((r) => (r.full || r.name) === 'dine')
    if (feast) this.supper = new Supper(feast)
    this.salon = areas.find((r) => (r.full || r.name) === 'lounge')
    this.hinges = Object.entries(Object.assign({}, ...areas.map((a) => a.hinges || {}))).map(
      ([k, d]) => new Swing(k, d)
    )
    this.pairPortals()
    const upper = areas.filter(
      (a) => !['suite', 'cafe', 'passage', 'dine', 'descent', 'arrival'].includes(a.full || a.name)
    )
    this.blocks = upper.flatMap((a) => a.solids || [])
    this.blocks.push(
      [8.347, 8.687, -1.877, -1.637, -0.2, 2.32],
      [8.347, 8.687, -0.731, -0.57, -0.2, 2.32]
    )
    this.walk = upper.flatMap((a) => a.walk || [])
    this.walk.push([8.22, 8.91, -1.623, -0.737], [7.009, 7.838, -6.737, -6.08])
    this.controls = {}
    this.people = []
    this.index = 0
    this.place([10, -6.5, 1.58])
  }
  pairPortals() {
    for (const d of this.hinges)
      if (d.id.startsWith('meal')) {
        d.pair = this.hinges.find((e) => e !== d && e.id.slice(0, -1) === d.id.slice(0, -1))
      }
  }
  adjoin(info) {
    const key = info.full || info.name
    if (this.rooms.some((r) => (r.full || r.name) === key)) return
    this.rooms.push(info)
    if (info.lowerway) this.lowerway = info.lowerway
    if (key === 'stair') this.well = info
    if (key === 'descent') this.descent = info
    if (key === 'arrival') this.arrival = info
    if (key === 'suite') this.cabin = info
    if (key === 'passage') this.passage = info
    if (key === 'cafe') this.cafe = info
    if (key === 'lounge') this.salon = info
    if (key === 'dine') this.supper = new Supper(info)
    if (!['suite', 'cafe', 'passage', 'dine', 'descent', 'arrival'].includes(key)) {
      this.blocks.push(...(info.solids || []))
      this.walk.push(...(info.walk || []))
    }
    for (const [k, d] of Object.entries(info.hinges || {})) this.hinges.push(new Swing(k, d))
    this.pairPortals()
    this.area = this.region()
  }
  place(p, eye = 1.581) {
    this.p = p.slice()
    this.eye = eye
    this.trip = null
    this.mode = 0
    // A guide or view selection releases the passenger. The car itself
    // can finish the trip and return to service.
    this.lift.carry = false
    this.lift.release()
    const [x, y, h] = p,
      a = abs(x)
    if (y > -1.481 && y < 3.86 && a < 3.101) {
      const onCentre = a < width(y)
      const floors = this.descent ? [0, -1, -2, -3] : [0, -1]
      this.trip = floors.reduce((a, b) =>
        abs(h - eye - this.stair(y, onCentre, a)) <= abs(h - eye - this.stair(y, onCentre, b)) ? a : b
      )
      this.mode = onCentre ? 0 : 1
    } else this.mode = 0
    this.level = levels.reduce(
      (best, n) => (abs(h - eye - height(n)) < abs(h - eye - height(best)) ? n : best),
      0
    )
    this.area = this.region()
    this.moved = false
    this.drum = null
  }
  region() {
    const [x, y] = this.p
    if (this.trip != null) return this.trip <= -2 ? 'descent' : 'stair'
    if (this.level === -3) return this.supper && (!this.arrival || y < -14.652) ? 'dine' : 'arrival'
    if (this.level === -2 && this.descent) return 'descent'
    if (this.level === -1 && this.cafe && y < -70.521 && x > 8.689) return 'cafe'
    if (this.level === -1 && this.passage && y < -6.232) return 'passage'
    if (
      this.level === -1 &&
      this.cabin &&
      this.cabin.walk.some((w) => within(x, y, w, 0.03)) &&
      y > 2.067
    )
      return 'suite'
    if (this.level || this.trip != null) return 'stair'
    if (!this.level && y > 33.96) return 'prom'
    if (
      this.salon &&
      y < -28.577 &&
      (abs(x) < 8.44 || this.salon.walk.some((k) => within(x, y, k, 0.016)))
    )
      return 'lounge'
    if (
      this.rooms.some((r) => (r.full || r.name) === 'prom') &&
      (y < -6.379 ? x > 4.986 : y < 3.632 ? x > 8.551 : x > 9.27)
    )
      return 'prom'
    return 'stair'
  }
  stair(y, main, id) {
    let h = main
      ? min(1.8, max(0, ((y + 1.406) * 1.8) / 3.246))
      : min(3.15, 1.8 + (max(0, 1.84 - y) * 1.35) / 2.61)
    return height(id) + h * (id < -1 ? 2.8 / 3.15 : id < 0 ? 3.1 / 3.15 : 1)
  }
  depth(x, y) {
    // Keep the treads for foot contacts, with a continuous pelvis path for
    // first-person visitors. Successive flights use their measured rise.
    if (this.lift.carry) return -5.9 - 2.8 * this.lift.car
    if (this.trip != null) return this.stair(y, this.mode === 0, this.trip)
    if (this.level === -3) {
      let floor = height(-3) + rise(y) * ramp(6.4, 12, -y)
      if (abs(abs(x) - 7.451) < 0.899) floor += 0.012 * (1 - ramp(0.056, 0.192, abs(y + 14.652)))
      return floor
    }
    if (this.level === -1 && y < -6.221) {
      const base = -3.1 + rise(y) * ramp(6.403, 8.252, -y)
      if (y < -70) {
        const door = this.cafe?.paris?.door
        return (
          base + (door && abs(y - door) < 0.559 ? 0.025 * (1 - ramp(0.089, 0.277, abs(x - 8.715))) : 0)
        )
      }
      return base
    }
    if (this.level === -1)
      return (
        -3.1 +
        (this.lowerway && abs(x - 10.859) < 0.48 ? 0.011 * (1 - ramp(0.109, 0.237, abs(y - 2.161))) : 0)
      )
    if (this.level !== 0) return height(this.level)
    let z = rise(y)
    for (const d of this.hinges) {
      if (d.z < -1.5) continue
      const [u, v] = d.point(x, y)
      if (abs(v) < 0.461) z += 0.026 * (1 - ramp(0.067, 0.211, abs(u)))
    }
    return z
  }
  check(x, y, move = false) {
    const a = abs(x),
      u = this.p[0],
      v = this.p[1]
    let level = this.level,
      trip = this.trip,
      mode = this.mode
    const chamber = a < 3.13 && y >= -1.352 && y < 3.858
    if (chamber) {
      const landing = y > 2.136
      const w = width(y)
      if (
        (a > 2.902 && (y < -0.998 || y > -0.774 || (level !== 1 && !(trip === 0 && mode === 1)))) ||
        y > 3.554
      )
        return false
      if (!landing && abs(a - w) < 0.274) return false
      const lane = a < w ? 0 : 1
      if (trip === null) {
        trip = level - (lane === 1 ? 1 : 0)
        if (trip > 0 || trip < -3) return false
        if (
          (trip === -2 && (!this.descent || !this.well)) ||
          (trip === -3 && (!this.descent || !this.arrival))
        )
          return false
        if (trip >= -1 && !this.well && !this.rooms.some((r) => r.stair)) return false
      }
      if (!landing) mode = lane
      if ((y < 1.892 && a < 0.254) || (y < -0.721 && a < 0.424) || (y > 1.309 && y < 2.152 && a < 0.323))
        return false
      if (y > 3.072 && a < 1.402) return false
      if (y > 3.013 && a > 2.684) return false
    } else {
      if (trip !== null) {
        if (y < -1.34) level = trip + mode
        else if (mode === 1 && y < -0.773) level = trip + 1
        else return false
        trip = null
      }
      if (level === 0) {
        if (!this.walk.some((q) => within(x, y, q, 0.002))) return false
        if (y > 42.492 || a > 13.233 - 0.1112 * max(0, y - 34)) return false
        if (y < 34 && x < -8.211 && (!this.salon || y > -28.577)) return false
        if (!this.salon && y < -28.196 && x < 8.781) return false
        // Cabinet, inside sills and canted bay lights. Only the marked
        // walkable projection continues past the straight portion of the wall.
        if (this.salon && y < -28.196 && y > -28.971 && x < 8.781 && (a < 3.756 || a > 4.315))
          return false
        for (const q of this.blocks) {
          if (!within(x, y, q, 0.188)) continue
          if (q[4] > 1.974 || q[5] < -0.377) continue
          return false
        }
        if (a < 3.17 && y >= -1.349 && y < 3.858) return false
        if (y > -28.671 && y < -6.218 && x > 4.647 && x < 5.2) return false
        if (a > 3.11 && a < 4.992 && y > -28.657 && y < -6.022 && (a > 4.46 || a < 3.585)) return false
        for (const d of this.hinges)
          if (d.z > -1.5 && d.leaf(x, y) < 0.233 && d.leaf(x, y) < d.leaf(u, v)) return false
      } else if (level === 1) {
        if (a > 8.244 || y > 3.601 || y < -6.039) return false
        for (const q of this.blocks) {
          if (q[4] < 2.977 || q[4] > 4.983 || q[5] < 3.208) continue
          if (within(x, y, q, 0.183)) return false
        }
        if (y > -4.39 && a < 3.366 && y < -1.162) return false
        if (a < 3.32 && y > -0.773 && y < 3.493) return false
        if (a > 2.843 && a < 3.414 && abs(y + 1.342) < 0.343) return false
      } else if (level === -2 || level === -3) {
        if (this.lift.carry) return false
        if (level === -3 && this.supper && y < -14.888) {
          if (!this.supper.clear(x, y)) return false
        } else if (level === -3 && this.supper && this.arrival && y <= -14.462) {
          if (abs(a - 7.451) > 0.616) return false
        } else {
          const floor = level === -3 ? this.arrival : this.descent
          if (!floor || !floor.walk.some((w) => within(x, y, w))) return false
          const lift = this.lift.clear(x, y, level)
          for (const q of floor.solids) {
            if (!within(x, y, q, 0.197)) continue
            if (q[2] > -1.351 && q[2] < -1.33 && q[3] > 6.22 && q[0] < -3.22 && q[1] > 3.22) {
              if (lift || (a < 3.137 && y < -1.349)) continue
            }
            return false
          }
        }
        if (level === -3 && this.supper && this.arrival && abs(y + 14.652) < 1.252) {
          for (const d of this.hinges)
            if (d.pair && d.leaf(x, y) < 0.242 && d.leaf(x, y) < d.leaf(u, v)) return false
        }
      } else if (level === -1) {
        const well = a < 2.788 && y > -5.982
        const room = this.cabin && x > 8.519 && x < 13.221 && y < 7.618 && y > 2.513
        const sill = this.cabin && this.lowerway && abs(x - 10.859) < 0.247 && y > 1.56 && y < 2.813
        let passage = false
        if (this.lowerway) {
          const [vestibule, pass, branch] = this.lowerway
          // Allow an overlap at the corners. The clearances include the raised
          // rail and the depth of the latch, not just the wall plane.
          const connection = x > 2.525 && x < 3.728 && abs(y + 3.83) < 0.827
          passage =
            connection ||
            within(x, y, vestibule, -0.313) ||
            within(x, y, pass, -0.309) ||
            within(x, y, branch, -0.329) ||
            (x > pass[0] + 0.308 && x < pass[1] - 0.313 && abs(y - pass[2]) < 0.439) ||
            (y > branch[2] + 0.328 && y < branch[3] - 0.328 && abs(x - branch[0]) < 0.416)
        }
        const cafe = this.cafe && this.cafe.walk[0] && within(x, y, this.cafe.walk[0], -0.092)
        // The joined passage contains a dogleg just aft of the level vestibule.
        // Keep a solid end at both reveals until the next streamed floor exists.
        const longWay =
          this.passage && (this.lowerway || y < -6.597) && this.passage.walk.some((w) => within(x, y, w))
        const paris = this.cafe?.paris
        const lintel = paris && this.passage && abs(y - paris.door) < 0.319 && x > 8.153 && x < 9.435
        if (!well && !room && !sill && !passage && !cafe && !longWay && !lintel) return false
        if (longWay) for (const q of this.passage.solids) if (within(x, y, q, 0.21)) return false
        if (cafe || lintel) {
          for (const q of this.cafe.solids) if (within(x, y, q, 0.192)) return false
        }
        if (this.cabin && (room || sill)) {
          for (const q of this.cabin.solids) if (within(x, y, q, 0.187)) return false
        }
        for (const d of this.hinges)
          if (d.z < -2.2 && d.z > -5 && d.leaf(x, y) < 0.227 && d.leaf(x, y) < d.leaf(u, v)) return false
      } else return false
    }
    for (const body of this.people) {
      if (abs(this.p[2] - body[2]) > 1.42) continue
      const r = body[3] || 0.487
      if (
        hypot(body[0] - x, body[1] - y) < r &&
        hypot(body[0] - u, body[1] - v) >= hypot(body[0] - x, body[1] - y)
      )
        return false
    }
    if (move) {
      this.level = level
      this.mode = mode
      this.trip = trip
    }
    return true
  }
  freeStart() {
    const [x, y] = this.p
    if (this.check(x, y)) return true
    // A window inspection lens starts outside the shell. When the user
    // takes a step, return just inside that same sash, facing the same way.
    if (this.region() === 'cafe' && x >= 13.48) {
      for (let k = 0; k <= 18; k++)
        for (const d of [0, 0.28, -0.28]) {
          const a = 13.427 - k * 0.135,
            b = y + d
          if (
            this.check(a, b, true) &&
            !this.people.some(
              (q) => abs(this.p[2] - q[2]) < 1.5 && hypot(a - q[0], b - q[1]) < q[3] + 0.12
            )
          ) {
            this.p[0] = a
            this.p[1] = b
            return true
          }
        }
    }
    const extent = this.level === -3 ? 58 : 31
    for (let k = 1; k < extent; k++)
      for (let i = 0; i < 26; i++) {
        let a = (i * 2 * PI) / 26,
          nx = x + 0.031 * k * cos(a),
          ny = y + 0.031 * k * sin(a)
        if (
          this.level === -3 &&
          this.people.some(
            (q) => abs(this.p[2] - q[2]) < 1.5 && hypot(nx - q[0], ny - q[1]) < q[3] + 0.046
          )
        )
          continue
        if (this.check(nx, ny, true)) {
          this.p[0] = nx
          this.p[1] = ny
          return true
        }
      }
    return false
  }
  nearest() {
    if (this.lift.available()) return this.lift
    let best = 2.67,
      term = null
    for (let d of this.hinges) {
      if (d.id.startsWith('meal') && !this.arrival) continue
      if ((d.id === 'stateroom' && !this.lowerway) || (d.id === 'paris' && !this.passage)) continue
      const r = d.distance(this.p)
      if (r < best) {
        best = r
        term = d
      }
    }
    return term
  }
  stage(dt, vec = [0, 0], override = null) {
    this.lift.step(dt, vec, this.controls)
    const [x, y] = this.p
    for (const door of this.hinges) {
      if (door.id.startsWith('meal') && !this.arrival) continue
      const room = door.id === 'stateroom'
      if ((room && !this.lowerway) || (door.id === 'paris' && !this.passage)) continue
      let toward = (door.x - x) * vec[0] + (door.y - y) * vec[1] > 0.001
      if (door.pair) toward = (door.y - y) * vec[1] > 0.00001 && abs(vec[1]) > abs(vec[0]) * 0.409
      // Walking along the corridor must not pull a private room open.
      if (room) toward = toward && abs(vec[1]) > abs(vec[0]) * 0.52 && (door.y - y) * vec[1] > 0
      door.step(this.p, dt, toward, this.controls, override)
    }
    if (!this.level && abs(x) < 4.93 && abs(x) > 3.14 && y < -9.09 && y > -14.78) {
      const key = x > 0 ? 'drumR' : 'drumL'
      const a = Math.acos(clamp((y + 11.934) / 0.53, -1, 1))
      this.controls[key] = -a * Math.sign(x)
    }
    if (override) Object.assign(this.controls, override)
    return this.controls
  }
  servingDoor(dt, x, y) {
    const d = this.hinges.find((d) => d.id === 'paris')
    if (!d || (!d.hold && !d.linger) || d.lock) return [x, y]
    const [u, v] = d.point(...this.p)
    if (abs(v) > 0.644 || abs(u) > 1.648) return [x, y]
    const lateral = 0.5 * d.span - v
    const step = max(abs(x), abs(y))
    const pull = d.hold && step < 1e-6
    const comingOut = x < 0 && -x > abs(y) * 0.77
    if (
      d.angle < 1.382 &&
      (pull || comingOut) &&
      u > 0.052 &&
      (u - 0.044) * cos(d.angle) - lateral * sin(d.angle) > 0
    ) {
      const out = d.span + 0.291 - u,
        side = -0.125 - v
      const r = min(1, ((0.496 + 1.18 * ramp(0.021, 0.216, d.t)) * dt) / max(0.158, hypot(out, side)))
      return [max(0, out * r), side * r]
    }
    if (step && abs(x) > abs(y) * 1.079 && (abs(u) < 0.734 || x * u < 0)) {
      const f = ramp(1.426, 0.492, abs(u)) * ramp(0.642, 0.493, abs(v))
      y = mix(y, clamp(-0.041 - v, -0.659 * abs(x), 0.659 * abs(x)), f)
    }
    return [x, y]
  }
  saloonStep(dt, x, y) {
    const [px, py] = this.p,
      sx = px - Math.sign(px) * 7.451,
      sy = py + 14.652 - 0.044
    if (abs(sx) > 0.976 || abs(sy) > 1.818) return [x, y]
    const leaf = this.hinges.find((d) => d.pair && Math.sign(d.x) === Math.sign(px))
    if (!leaf || (!leaf.hold && !leaf.linger) || leaf.lock) return [x, y]
    // Step out of the sweep on the pull side. The pair's meeting stiles
    // both remain solid until there is real clearance between them.
    const reach = min(leaf.angle, leaf.pair.angle)
    const into = y < 0 && abs(y) > abs(x) * 0.576
    if (
      reach < 1.278 &&
      sy > 0.026 &&
      sy < 1.218 &&
      (into || (leaf.hold && hypot(x, y) < 1e-7)) &&
      sy * cos(reach) > (0.889 - abs(sx)) * sin(reach)
    ) {
      const r = min(1, (dt * 1.214) / max(0.135, hypot(sx, 1.201 - sy)))
      return [-sx * r, max(0, (1.201 - sy) * r)]
    }
    if (abs(y) > abs(x) * 1.035 && (abs(sy) < 0.573 || sy * y < 0)) {
      const side = clamp(-sx, -0.751 * abs(y), 0.751 * abs(y))
      x = mix(x, side, ramp(1.794, 0.635, abs(sy)) * ramp(0.983, 0.74, abs(sx)))
      if (reach < 0.943 && into && sy > 1.194) y = 0
    }
    return [x, y]
  }
  openStep(dt, x, y) {
    if (this.trip == null && this.level <= -2) {
      if (this.lift.available()) return this.lift.guide(dt, x, y)
      if (this.level === -3 && this.supper && this.arrival) return this.saloonStep(dt, x, y)
    }
    if (this.level === -1 && this.passage && this.cafe && this.p[1] < -72.305)
      return this.servingDoor(dt, x, y)
    if (this.level !== -1 || this.trip !== null || !this.lowerway || !this.cabin) return [x, y]
    const door = this.hinges.find((d) => d.id === 'stateroom')
    if (!door || (!door.hold && !door.linger) || door.lock) return [x, y]
    const [u, v] = this.p,
      sx = u - door.x,
      sy = v - door.y - 0.044
    if (abs(sx) > 0.596 || sy > 1.272 || sy < -1.171) return [x, y]
    const step = max(abs(x), abs(y))
    // Open from the inside like a person drawing the leaf clear. At the
    // first berth view the eye itself starts inside the swept quadrant.
    // Move only on an explicit pull, or while advancing towards the door.
    const pull = door.hold && step < 0.000001
    const across = y < 0 && abs(y) > abs(x) * 0.66
    const lat = sx + 0.5 * door.span
    if (
      door.angle < 1.322 &&
      (pull || across) &&
      sy > 0.023 &&
      sy * cos(door.angle) - lat * sin(door.angle) > 0
    ) {
      const easeIn = ramp(0.013, 0.214, door.t)
      const tx = 0.211 - sx,
        ty = 1.038 - sy
      const gain = min(1, ((0.421 + 0.906 * easeIn) * dt) / max(0.172, hypot(tx, ty)))
      return [tx * gain, ty * gain]
    }
    if (step && abs(y) > abs(x) * 1.11 && (abs(sy) < 0.651 || y * sy < 0)) {
      const gain = ramp(1.124, 0.451, abs(sy)) * ramp(0.598, 0.481, abs(sx))
      x = mix(x, clamp(0.036 - sx, -0.709 * abs(y), 0.709 * abs(y)), gain)
    }
    return [x, y]
  }
  drift(x, y) {
    const p = this.p
    if (
      this.trip === 0 &&
      this.mode === 1 &&
      p[1] < -0.693 &&
      p[1] > -1.46 &&
      abs(p[0]) > 2.37 &&
      x * p[0] > 0 &&
      Math.abs(x) > Math.abs(y)
    ) {
      // Ease away from the carved ball at the landing end, within the width of the stair.
      y = clamp(-0.89 - p[1], -1.8 * abs(x), 1.8 * abs(x))
    }
    if (!this.level && abs(p[0]) < 4.94 && abs(p[0]) > 3.114 && p[1] < -10.741 && p[1] > -13.127) {
      // The revolving leaf and visitor share the same angular displacement.
      const xx = 4.028 * Math.sign(p[0])
      const dy = p[1] + 11.934
      let vy = y
      if (abs(dy) <= 0.53) vy *= max(0.209, Math.sqrt(max(0, 1 - (dy / 0.53) ** 2)))
      const where = clamp((dy + vy) / 0.53, -1, 1)
      const rx = 0.474 * Math.sqrt(1 - where ** 2)
      const alpha = ramp(1.154, 0.61, abs(dy + vy))
      x = mix(x, xx + Math.sign(p[0]) * rx - p[0], alpha)
      y = vy
    }
    if (this.check(p[0] + x, p[1] + y, true)) {
      p[0] += x
      p[1] += y
      return
    }
    if (x && this.check(p[0] + x, p[1], true)) p[0] += x
    if (y && this.check(p[0], p[1] + y, true)) p[1] += y
  }
  move(dx, dy, dt, override = null) {
    const distance = hypot(dx, dy),
      parts = max(1, Math.ceil(distance / 0.027), Math.ceil(dt / 0.033))
    if (distance > 0 && !this.moved) {
      this.freeStart()
      this.moved = true
    }
    for (let k = 0; k < parts; k++) {
      this.stage(dt / parts, [dx, dy], override)
      const [x, y] = this.openStep(dt / parts, dx / parts, dy / parts)
      if (x || y) {
        const u = this.p[0],
          v = this.p[1]
        this.drift(x, y)
        // A latched leaf's proximity test used the position before this
        // substep. If a paused visitor was shifted out of the sweep it is
        // already stale. Re-test on the next tick only while motion lasts.
        if (hypot(this.p[0] - u, this.p[1] - v) > 0.000001)
          for (const gate of this.hinges)
            if (
              gate.waitBlocked &&
              gate.hold &&
              (gate.id === 'stateroom' || gate.id === 'paris' || gate.pair)
            )
              gate.waitBlocked = false
      }
      if (this.moved) {
        const target = this.depth(this.p[0], this.p[1]) + this.eye
        const dz = target - this.p[2]
        this.p[2] += clamp(
          dz * (1 - Math.exp((-dt / parts) * 18)),
          -(dt / parts) * 2.06,
          (dt / parts) * 2.06
        )
      }
    }
    this.area = this.region()
    return this.p
  }
}
