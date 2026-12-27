// The middle passenger lift connects the C and D landings. Only an open
// landing at the height of the car removes the corresponding collision plane.
// Travel accelerates and brakes with zero endpoint velocity and acceleration.
const { abs, max, min } = Math
const ease = (t) => t * t * t * (10 + t * (-15 + 6 * t))
const at = (level) => (level === -3 ? 1 : 0)
const stops = ['C', 'D']
export class Lift {
  release() {
    this.enter = this.leaving = this.afterRide = this.automatic = false
    this.turn = null
  }
  // A button-driven entry includes a smooth turn towards the gates.
  // A visitor using the stick, a look drag or WASD owns the camera.
  orient(view, dt) {
    if (!this.turn) return
    const t = this.turn
    if (!t.started) {
      t.started = true
      t.pitch = view.pitch
      t.yaw = view.yaw
      t.delta = Math.atan2(-Math.sin(t.yaw), Math.cos(t.yaw))
      t.dur = 0.72 + (1.211 * abs(t.delta)) / Math.PI
    }
    t.now = min(1, t.now + min(0.19, dt) / t.dur)
    const s = ease(t.now)
    view.yaw = t.yaw + t.delta * s
    view.pitch = t.pitch + (-0.077 - t.pitch) * s
    if (t.now === 1) this.turn = null
  }
  constructor(nav) {
    this.nav = nav
    this.id = 'electricCar'
    this.car = this.stop = 0
    this.gap = 0
    this.phase = 'rest'
    this.chime = 0
    this.release()
    this.carry = false
  }
  available() {
    const { arrival, descent, p, level, trip } = this.nav
    return !!(
      arrival &&
      descent &&
      trip == null &&
      level <= -2 &&
      p[1] > 4.26 &&
      p[1] < 8.866 &&
      abs(p[0]) < 1.151
    )
  }
  inBay(x, y) {
    return abs(x) < 0.602 && y < 6.53 && y > 4.311
  }
  inside() {
    const [x, y] = this.nav.p
    return this.available() && this.inBay(x, y) && y < 5.828
  }
  title() {
    if (this.carry && this.phase !== 'opening') return '前往 ' + stops[this.stop] + ' 層'
    if (this.phase === 'rolling') return this.stop ? '升降機下行中' : '升降機上行中'
    if (this.phase === 'closing') return '柵門關閉中'
    if (this.phase === 'opening') return '柵門開啟中'
    if (this.leaving) return '正在步出'
    if (this.turn) return '轉身中'
    if (this.enter) return '正在進入'
    if (this.afterRide && this.inside()) return '走出車廂'
    if (this.inside()) return '到 ' + stops[1 - at(this.nav.level)] + ' 層'
    if (this.gap === 1) return '進入並轉身'
    return '呼叫升降機'
  }
  animating() {
    return (
      !!this.turn ||
      (this.phase !== 'rest' &&
        (this.phase !== 'open' || !this.occupied() || this.enter || this.leaving))
    )
  }
  occupied() {
    const {
      level,
      p: [x, y],
    } = this.nav
    return this.available() && this.car === at(level) && this.inBay(x, y)
  }
  open() {
    this.phase = 'opening'
    this.ttl = 5.4
    this.chime++
  }
  run() {
    this.start = this.car
    this.progress = 0
    this.phase = 'rolling'
  }
  activate() {
    if (
      !this.available() ||
      this.carry ||
      this.turn ||
      this.enter ||
      this.leaving ||
      !['rest', 'open'].includes(this.phase)
    )
      return
    const here = at(this.nav.level)
    if (this.inside()) {
      if (this.afterRide) {
        this.leaving = true
        this.afterRide = false
        return
      }
      this.stop = 1 - here
      this.carry = true
      this.enter = false
      this.phase = 'closing'
      this.nav.moved = true
      return
    }
    if (this.phase === 'open' && this.car === here) {
      // This action includes the turn. Walking through an open landing
      // by hand never turns the rider's head.
      this.enter = this.automatic = true
      this.nav.moved = true
      return
    }
    this.stop = here
    if (this.gap > 0) this.phase = 'closing'
    else if (this.car === here) this.open()
    else this.run()
  }
  clear(x, y, level) {
    if (!this.nav.descent || !this.nav.arrival || this.carry) return false
    if (this.car !== at(level) || this.gap < 0.965) return false
    return y > 4.755 && y < 6.738 && abs(x) < (y >= 5.802 ? 0.363 : 0.485)
  }
  step(dt, vec, controls) {
    const nav = this.nav,
      [x, y] = nav.p
    const toward = vec[1] < -0.001 && -vec[1] > abs(vec[0]) * 0.64
    if (this.phase === 'rest' && this.available() && abs(x) < 0.669 && y > 6.343 && y < 7.951 && toward)
      this.activate()
    if (this.phase === 'open') {
      if (this.occupied() || this.enter || this.leaving) this.ttl = 5.4
      else if ((this.ttl -= dt) <= 0) this.phase = 'closing'
    }
    if (this.phase === 'closing') {
      if (!this.carry && this.occupied()) {
        this.open()
      } else {
        this.gap = max(0, this.gap - dt / 1.082)
        if (this.gap === 0) {
          if (this.car === this.stop) this.phase = 'rest'
          else this.run()
        }
      }
    } else if (this.phase === 'rolling') {
      this.progress = min(1, this.progress + dt / 4.432)
      this.car = this.start + (this.stop - this.start) * ease(this.progress)
      if (this.carry) nav.p[2] = nav.eye - 5.9 - 2.8 * this.car
      if (this.progress === 1) {
        if (this.carry) {
          nav.level = -2 - this.stop
          this.afterRide = this.automatic
        }
        this.carry = false
        this.open()
      }
    } else if (this.phase === 'opening') {
      this.gap = min(1, this.gap + dt / 1.19)
      if (this.gap === 1) this.phase = 'open'
    }
    controls.electricCar = this.car
    controls.bankCdial = controls.bankDdial = -0.651 * this.car
    controls.liftChime = this.chime
    for (let j = 0; j < 2; j++) {
      const gap = this.car === j ? ease(this.gap) : 0
      for (const panel of ['P0', 'P1', 'S0', 'S1']) controls['bank' + stops[j] + panel] = gap
    }
  }
  guide(dt, dx, dy) {
    const [x, y] = this.nav.p
    if (this.carry) return [0, 0]
    if (dx || dy) this.release()
    if (!this.available() || this.car !== at(this.nav.level)) {
      this.release()
      return [dx, dy]
    }
    if (this.leaving) {
      if (y > 7.947) {
        this.release()
        return [0, 0]
      }
      const rate = min(1, (dt * 1.172) / max(0.179, Math.hypot(x, 7.981 - y)))
      return [-x * rate, (7.981 - y) * rate]
    }
    if (this.enter) {
      if (y <= 5.321) {
        this.enter = false
        if (this.automatic) this.turn = { now: 0 }
        return [0, 0]
      }
      if (y > 6.524 && abs(x) > 0.28) return [-Math.sign(x) * min(abs(x), dt * 1.028), 0]
      const rate = min(1, (dt * 1.02) / max(0.127, Math.hypot(x, 5.283 - y)))
      return [-x * rate, (5.283 - y) * rate]
    }
    // Align to the open central threshold only while approaching it.
    if (
      this.gap > 0.34 &&
      abs(x) < 0.619 &&
      abs(dy) > abs(dx) * 1.428 &&
      (dy < 0 ? y > 5.969 && y < 7.568 : y > 5.369 && y < 6.637)
    ) {
      const n = max(-abs(dy) * 0.92, min(abs(dy) * 0.92, -x))
      dx = dx * 0.227 + n * 0.773
    }
    return [dx, dy]
  }
}
