import { hullLevel, mobilePlateBudget } from '../show/negative.mjs'
import { Passage, aboard, local } from '../show/route.js'
import { Court } from '../show/court.js'
import { oceanLens } from '../show/meridian.js'
import { orbitEye } from '../show/clearance.mjs'
import { Yard, sectors } from '../show/yard.js'
import { daylight, sunlight } from '../show/sky.js'
import { seaStage } from '../show/ocean.js'
import { onCounter } from '../show/counter.mjs'
import { Print } from '../show/looks.js'
import { shots, shotPose, sim, clamp } from './cuts.js'
const norm = (a) => Math.hypot(...a)
const sub = (a, b) => a.map((x, i) => x - b[i])
export class Cinema {
  constructor(day, night, onUpdate = () => {}) {
    this.onUpdate = onUpdate
    this.day = day
    this.night = night
    this.hi =
      !navigator.connection?.saveData &&
      !matchMedia('(pointer: coarse)').matches &&
      matchMedia('(min-width: 820px)').matches &&
      (navigator.deviceMemory || 8) > 4
    this.loaded = new Map()
    this.detail = 1
    this.look = 0
    this.field = 0
    this.edge = 0
    this.reset()
  }
  reset() {
    this.nav = null
    this.x = this.y = 0
    this.z = 1
    this.move = [0, 0, 0]
  }
  travel(dx, dy, dz) {
    if (!this.pose || !this.world) return
    if (!this.nav) {
      const nav = (this.nav = new Passage(this.s.parts.map((name) => this.world.section(name).info)))
      this.origin = this.pose.pos
      nav.place(local(this.origin))
      nav.freeStart()
    }
    const nav = this.nav
    const count = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.025))
    for (let j = 0; j < count; j++) nav.drift(dy / count, -dx / count)
    nav.eye = clamp(nav.eye + dz, 0.74, 1.87)
    nav.p[2] = nav.depth(nav.p[0], nav.p[1]) + nav.eye
    this.move = sub(aboard(nav.p), this.origin)
  }
  init() {
    const c = (this.c = new Court(this.day, {
      msaa: false,
      parallel: true,
      preserve: location.search.includes('check'),
      shadows: this.hi ? 2 : 1,
    }))
    const ext = c.g.getExtension('WEBGL_debug_renderer_info')
    this.software =
      ext && /llvmpipe|software|swiftshader/i.test(c.g.getParameter(ext.UNMASKED_RENDERER_WEBGL))
    if (this.software) {
      this.hi = false
      c.shadows(1)
      this.detail = 0.67
    }
    const w = (this.world = c.world = new Yard(c))
    c.t = 0
    c.lite = false
    c.mobile = !this.hi
    c.plateBudget = mobilePlateBudget({
      software: this.software,
      hi: this.hi,
      conserve: navigator.connection?.saveData,
      memory: navigator.deviceMemory,
    })
    this.geometry = shots.map(s => s.key === 'ship'
      ? hullLevel(s.id, {
          hi: this.hi, software: this.software,
          memory: navigator.deviceMemory, connection: navigator.connection
        })
      : 0)
    c.detail = 1
    w.drive = {}
    w.wet = true
    const g = c.g
    this.max = g.getParameter(g.MAX_TEXTURE_SIZE)
    c.maps = []
    // Neutral micro-relief and full ambient visibility keep the material
    // shader valid while optional textures are in transit or missing.
    const base = (layered, level) => {
      const tex = g.createTexture(),
        target = layered ? g.TEXTURE_2D_ARRAY : g.TEXTURE_2D
      g.bindTexture(target, tex)
      if (layered)
        g.texImage3D(
          target,
          0,
          g.RGBA8,
          1,
          1,
          16,
          0,
          g.RGBA,
          g.UNSIGNED_BYTE,
          new Uint8Array(64).fill(level)
        )
      else
        g.texImage2D(target, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4).fill(level))
      g.texParameteri(target, g.TEXTURE_MIN_FILTER, g.LINEAR)
      return { tex, size: 1 }
    }
    w.shade = base(false, 255)
    w.mat = base(true, 128)
    c.getMap('stemShade')
      .then((shade) => {
        w.shade = shade
        this.onUpdate()
      })
      .catch(console.warn)
    this.atlas = w
      .surfaces(0)
      .then(() => this.onUpdate())
      .catch(console.warn)
  }
  pieces(s) {
    if (s.key !== 'ship') return s.parts
    // Never show a partial ship. Fit all five sections together after
    // displaying the whole hull, including on direct chapter entry.
    return [this.geometry[s.id] > 0 ? 'range' : 'offing']
  }
  hull(s) {
    if (s.key === 'ship' && this.geometry[s.id] === 2 &&
        sectors.every(k => this.world.bank.has(k))) return sectors
    return this.pieces(s)
  }
  async fitOut(s) {
    const w = this.world
    if (s.key !== 'ship' || this.geometry[s.id] !== 2 || navigator.connection?.saveData) return
    for (const k of [...new Set([...s.parts, ...sectors])]) {
      if (this.s !== s) return
      if (sectors.includes(k)) await w.load(k)
    }
    if (this.s !== s || this.world !== w) return
    w.live = new Set(this.hull(s))
    this.onUpdate()
  }
  refine(s) {
    if (s.key === 'night' || navigator.connection?.saveData) return
    this.fitOut(s).catch(console.warn)
    const c = this.c,
      w = this.world
    if (!this.upgrading && this.max >= 6144) {
      this.upgrading = true
      w.surfaceSet(this.hi && this.max >= 12288 ? 2 : 1)
        .then((mat) => {
          w.mat = mat
          this.onUpdate()
        })
        .catch((e) => {
          this.upgrading = false
          console.warn(e)
        })
    }
    this.skyUpgrades ??= new Set()
    if (!this.skyUpgrades.has(s.sky) && this.max >= 4096) {
      this.skyUpgrades.add(s.sky)
      daylight(c, s.sky, 1)
        .then(() => this.onUpdate())
        .catch((e) => {
          this.skyUpgrades.delete(s.sky)
          console.warn(e)
        })
    }
    if (!this.fabric && s.key !== 'ship') {
      this.fabric = c
        .getMap(this.hi ? 'weave512' : 'weave256')
        .then((b) => {
          c.maps = [{ ...b, key: 'weave' }]
          this.onUpdate()
        })
        .catch((e) => {
          this.fabric = null
          console.warn(e)
        })
    }
  }
  ready(s) {
    if (s.key !== 'night' && !this.c) this.init()
    const parts = this.pieces(s)
    const key = [...parts, s.sky, s.key].join('-')
    if (!this.loaded.has(key)) {
      let work
      if (s.key === 'night')
        work = seaStage(this.night, this.hi, sim).then((f) => {
          this.abyss = f
        })
      else {
        const w = this.world
        const sky = daylight(this.c, s.sky, 0)
          .then(() => this.onUpdate())
          .catch(console.warn)
        const maps = Promise.race([
          Promise.all([this.atlas, sky]),
          new Promise((ok) => setTimeout(ok, 2500)),
        ])
        work = Promise.all([
          w.volume(parts).catch((e) => {
            console.warn(e)
            return null
          }),
          maps,
          this.c.initial?.ready(),
          ...parts.map((k) => w.load(k)),
        ]).then(([field]) => field)
      }
      this.loaded.set(
        key,
        work.catch((e) => {
          this.loaded.delete(key)
          throw e
        })
      )
    }
    return this.loaded.get(key)
  }
  async enter(s) {
    const token = (this.ticket = Symbol()),
      f = await this.ready(s)
    if (token !== this.ticket) return false
    this.s = s
    this.reset()
    setTimeout(() => {
      if (this.ticket === token) this.refine(s)
    }, 250)
    if (s.key === 'night' && this.world) {
      for (const entry of this.world.bank.values()) entry.dispose()
      this.world.bank.clear()
      this.world.queue.clear()
      for (const k of this.loaded.keys()) if (!k.endsWith('-night')) this.loaded.delete(k)
    }
    if (s.key !== 'night') {
      const w = this.world
      w.field = f
      w.live = new Set(this.hull(s))
      this.lamp = sunlight(s.sky, s.key === 'ship' ? -1.996 : 1.2, 0.17, s.key)
      // Keep a rolling window of nearby mesh buffers. Their compressed originals
      // remain in the HTTP cache and can be recalled when scrubbing backwards.
      const keep = new Set(shots.slice(Math.max(0, s.id - 1), s.id + 3).flatMap((k) => this.pieces(k)))
      if (s.key === 'ship') for (const k of sectors) keep.add(k)
      for (const [k, piece] of w.bank)
        if (!keep.has(k) && w.bank.size > (this.hi ? 5 : 3)) {
          piece.dispose()
          w.bank.delete(k)
          w.queue.delete(k)
          for (const name of this.loaded.keys())
            if (name.split('-').includes(k)) this.loaded.delete(name)
        }
    }
    return true
  }
  // Draws one oversized frame and hands back a copy of it.
  still(t, edge) {
    this.edge = edge
    this.draw(t)
    const from = this.s.key === 'night' ? this.night : this.day
    const copy = document.createElement('canvas')
    copy.width = from.width
    copy.height = from.height
    copy.getContext('2d').drawImage(from, 0, 0)
    this.edge = 0
    this.draw(t)
    return copy
  }
  draw(t) {
    const { s, day, night } = this
    const deep = s.key === 'night'
    night.hidden = !deep
    day.hidden = deep
    if (deep) {
      const u = clamp((t - s.start) / (s.end - s.start))
      const sweep = onCounter(t) || t < 186.72 || (t >= 197.1 && t < 201) ? 0 : s.camera === 3 ? 0.22 * (u - 0.5) : s.camera === 0 && t > 165 ? 0.09 * (u - 0.5) : 0
      return this.abyss(sim(t), s.camera, this.x + sweep, this.y, this.z, this.detail, t, {
        style: this.look,
        fov: this.field,
        edge: this.edge,
      })
    }
    const width = day.clientWidth,
      height = day.clientHeight
    if (!width || !height) return
    const r = this.edge
      ? Math.min(this.edge, this.max) / Math.max(width, height)
      : this.detail *
      Math.min(2.25, devicePixelRatio, Math.sqrt((this.hi ? 3600000 : 1750000) / (width * height)))
    const w = Math.round(width * r),
      h = Math.round(height * r)
    if (day.width !== w || day.height !== h) {
      day.width = w
      day.height = h
    }
    const pose = oceanLens(s, t, width / height, shotPose(s, t, width / height))
    const [dx, dy, dz] = sub(pose.at, pose.pos),
      d = norm([dx, dy, dz])
    const yaw = this.x + Math.atan2(dy, dx),
      pitch = clamp(Math.atan2(dz, Math.hypot(dx, dy)) + this.y, -1.54, 1.54)
    this.yaw = yaw
    const ray = [Math.cos(yaw) * Math.cos(pitch), Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch)]
    const orbit = s.key === 'ship'
    const track = orbit ? orbitEye(s.id, pose.at, ray.map(a => -a), d*this.z) : null
    const pos = pose.pos.map((x, i) => this.move[i] + (orbit ? track.eye[i] : x))
    const at = orbit ? pose.at.map((x,i) => x+this.move[i]) : pos.map((x,i) => x + d*ray[i])
    const camera = {
      pos,
      at,
      fov: this.field
        ? clamp(this.field * (orbit ? 1 : this.z), 8, 94)
        : clamp(pose.fov * (orbit ? track.ratio : this.z), 14, 94),
      level: pose.level ? Math.max(0, 1 - 1.46 * Math.abs(this.y)) : 0,
      near: clamp(0.002 * d, 0.009, 0.48),
      far: orbit ? 4240 : 1050,
    }
    this.pose = camera
    this.c.t = t
    this.c.render(camera, {
      light: this.lamp,
      range: orbit ? (d > 88 ? Math.max(144, d * 0.67) : clamp(d * 0.83, 0.44, 82)) : 3.86,
      focus: at,
      world: this.world,
    })
    if (this.look) (this.print ??= new Print(this.c.g)).draw(this.c, this.world, this.look, t)
  }
}
