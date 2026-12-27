import { negative } from './negative.mjs'
import { program, screen } from './gpu.js'
import optics from './optics.glsl'
import { apertureSet } from './transmission.js'
import panes from './fanlight.glsl'
import dust from './volume.frag'
const volume = panes + '\n' + dust
import { foot as tea } from './kettle.mjs'
import { Consomme } from './consomme.js'
// Raw WebGL 2 path for the walk, boarding film and rotating model. Sky and
// interior mirrors are lit before the camera pass, with no recursive grading.
const flags = new URLSearchParams(location.search)
export const previewGrade = flags.has('check') ? flags.get('grade') : null
const noPlate = previewGrade === 'off'
export class Grade {
  constructor(g) {
    this.g = g
    this.storage = []
    this.bytes = 0
    this.disabled = noPlate
    if (noPlate) return
    const pass = (key, entry) =>
      program(
        g,
        entry,
        screen,
        (key ? '#define ' + key + ' 1\n' : '') +
          '#define DAYLIGHT\nin vec2 uv; out vec4 printColor;\n' +
          optics +
          '\nvoid main(){printColor=vec4(' +
          entry +
          '(uv),1.);}'
      )
    this.get = pass('EXTRACT', 'lightbox')
    this.scatter = pass('DIFFUSE', 'scatter')
    this.finish = pass('', 'develop')
    // Match multisample counts across colour and depth. Some mobile GPUs
    // can render into a half float texture yet provide no multisample mode.
    this.floatAvailable = previewGrade !== 'ldr' &&
      !!(g.getExtension('EXT_color_buffer_float') || g.getExtension('EXT_color_buffer_half_float'))
    const samples = (format) => [
      ...(g.getInternalformatParameter(g.RENDERBUFFER, format, g.SAMPLES) || []),
    ]
    const depthModes = samples(g.DEPTH_COMPONENT24)
    const common = (format) =>
      samples(format).filter((n) => n <= 4 && n > 1 && depthModes.includes(n))
    this.aa = common(g.RGBA8)
    this.aa16 = this.floatAvailable ? common(g.RGBA16F) : []
  }
  free() {
    const g = this.g
    for (const plate of this.storage) {
      if (plate.disc) g.deleteFramebuffer(plate.disc)
      if (plate.depth) g.deleteTexture(plate.depth)
      if (plate.tex) g.deleteTexture(plate.tex)
      if (plate.dColor) g.deleteRenderbuffer(plate.dColor)
      if (plate.dDepth) g.deleteRenderbuffer(plate.dDepth)
    }
    this.storage.length = 0
    this.bytes = 0
    this.main = this.haze = this.active = null
    this.glow = []
  }
  dispose() {
    this.free()
    this.steam?.dispose(this.g)
    for (const s of [this.get, this.scatter, this.finish, this.air]) s?.destroy()
  }
  plate(w, h, depth = false, copy = false, aa = 0, hdr = false) {
    const g = this.g,
      T = g.TEXTURE_2D,
      F = g.FRAMEBUFFER,
      R = g.RENDERBUFFER
    const item = { w: Math.max(2, w), h: Math.max(2, h) }
    this.storage.push(item)
    const texture = (key, format, target, mode) => {
      const id = (item[key] = g.createTexture())
      g.bindTexture(T, id)
      g.texStorage2D(T, 1, format, item.w, item.h)
      for (const p of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(T, p, mode)
      for (const p of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(T, p, g.CLAMP_TO_EDGE)
      if (!copy) g.framebufferTexture2D(F, target, T, id, 0)
    }
    const ms = (key, format, target) => {
      const id = (item[key] = g.createRenderbuffer())
      g.bindRenderbuffer(R, id)
      g.renderbufferStorageMultisample(R, aa, format, item.w, item.h)
      g.framebufferRenderbuffer(F, target, R, id)
    }
    if (!copy) {
      item.disc = g.createFramebuffer()
      g.bindFramebuffer(F, item.disc)
    }
    if (aa) {
      ms('dColor', hdr ? g.RGBA16F : g.RGBA8, g.COLOR_ATTACHMENT0)
      ms('dDepth', g.DEPTH_COMPONENT24, g.DEPTH_ATTACHMENT)
    } else {
      texture('tex', copy ? g.RGB8 : hdr ? g.RGBA16F : g.RGBA8, g.COLOR_ATTACHMENT0, g.LINEAR)
      if (depth) texture('depth', g.DEPTH_COMPONENT24, g.DEPTH_ATTACHMENT, g.NEAREST)
    }
    if (!copy && g.checkFramebufferStatus(F) !== g.FRAMEBUFFER_COMPLETE)
      throw Error('Camera buffer incomplete')
    this.bytes += item.w * item.h * ((depth ? 8 : 4) + (hdr ? 4 : 0)) * Math.max(1, aa)
    return item
  }
  layout(w, h, deep, lite, budget) {
    if (this.main?.w === w && this.main.h === h && this.requested === deep && this.lite === lite && this.budget === budget) return
    this.free()
    this.requested = deep
    this.budget = budget
    const profile = deep ? negative(w, h, budget, this.floatAvailable, this.aa, this.aa16) : null
    this.deep = !!profile
    this.lite = lite
    this.hdr = !!profile?.hdr
    this.samples = 0
    const g = this.g
    g.activeTexture(g.TEXTURE0)
    try {
      if (profile) {
        this.air ??= program(g, 'Window shafts', screen, volume)
        const aa = profile.samples
        this.samples = aa
        this.main = this.plate(w, h, true, false, 0, this.hdr)
        this.active = aa ? this.plate(w, h, true, false, aa, this.hdr) : this.main
        this.haze = this.plate(Math.floor(w / profile.stride), Math.floor(h / profile.stride))
      } else this.main = this.plate(w, h, false, true)
      for (let i = 0; i < 4; i++) {
        const scale = i + (lite ? 2 : 1)
        this.glow.push(this.plate(w >> scale, h >> scale, false, false, 0, this.hdr && i < 3))
      }
    } catch (e) {
      console.warn('Film optics', String(e))
      this.free()
      if (this.hdr) {
        this.floatAvailable = false
        this.hdr = false
        return this.layout(w, h, deep, lite, budget)
      }
      if (deep) this.reduced = true
      else this.disabled = true
    }
    g.bindFramebuffer(g.FRAMEBUFFER, null)
    g.bindRenderbuffer(g.RENDERBUFFER, null)
  }
  setup(court, w, h, world) {
    this.output = false
    if (this.disabled || w < 16 || h < 16) return null
    const lite = court.lite
    const deep =
      !!world?.cached?.level &&
      !this.reduced &&
      !lite &&
      (court.shadowMode >= 2 || court.plateBudget > 0) &&
      w * h <= 8600000 &&
      previewGrade !== 'fast'
    this.layout(w, h, deep, lite, court.plateBudget)
    if (!this.main) return null
    this.output = true
    return this.active?.disc || null
  }
  resolve(both) {
    const g = this.g,
      { main: m, active: a } = this
    if (a === m) return
    g.bindFramebuffer(g.READ_FRAMEBUFFER, a.disc)
    g.bindFramebuffer(g.DRAW_FRAMEBUFFER, m.disc)
    g.blitFramebuffer(
      0,
      0,
      m.w,
      m.h,
      0,
      0,
      m.w,
      m.h,
      g.COLOR_BUFFER_BIT | (both ? g.DEPTH_BUFFER_BIT : 0),
      g.NEAREST
    )
  }
  // Read the opaque surface under a spray volume. A single-sample camera
  // already has a depth texture: detach it while sampling that same target.
  // With MSAA resolve only depth, leaving the colour buffer for the glass pass.
  exposeDepth() {
    const { g, active: a, main: m } = this
    if (!a || !m?.depth) return null
    if (a === m) {
      g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, null, 0)
    } else {
      g.bindFramebuffer(g.READ_FRAMEBUFFER, a.disc)
      g.bindFramebuffer(g.DRAW_FRAMEBUFFER, m.disc)
      g.blitFramebuffer(0, 0, m.w, m.h, 0, 0, m.w, m.h, g.DEPTH_BUFFER_BIT, g.NEAREST)
      g.bindFramebuffer(g.FRAMEBUFFER, a.disc)
    }
    return m.depth
  }
  restoreDepth() {
    const { g, active: a, main: m } = this
    if (a === m)
      g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, m.depth, 0)
  }
  readGlass() {
    if (!this.output || !this.active || this.active === this.main) return false
    this.resolve(false)
    this.g.bindFramebuffer(this.g.FRAMEBUFFER, this.main.disc)
    return true
  }
  returnGlass() {
    this.g.bindFramebuffer(this.g.FRAMEBUFFER, this.active.disc)
  }
  draw(mat, out) {
    const g = this.g
    g.bindFramebuffer(g.FRAMEBUFFER, out?.disc || null)
    g.viewport(0, 0, out?.w || this.main.w, out?.h || this.main.h)
    g.drawArrays(g.TRIANGLES, 0, 3)
  }
  develop(court, world) {
    if (!this.output) return
    const { g, main, glow } = this
    const { light, camera } = court
    const inside = world?.field ? 1 : 0,
      dusk = light.id === 5
    const salon =
      !!inside &&
      Math.abs(camera.pos[0] - 136.295) < 10.83 &&
      Math.abs(camera.pos[1]) < 9.8 &&
      camera.pos[2] > 15.1
    g.disable(g.DEPTH_TEST)
    g.disable(g.BLEND)
    g.disable(g.CULL_FACE)
    g.depthMask(false)
    g.bindVertexArray(null)
    for (let i = 0; i < 6; i++) g.bindSampler(i, null)
    g.activeTexture(g.TEXTURE0)
    if(salon && this.deep && world.live?.has('lounge')){
      const p=camera.pos
      const d=Math.hypot(p[0]-tea[0],p[1]-tea[1],p[2]-tea[2])
      if(d<2.14){
        this.steam ??= new Consomme(g)
        this.steam.draw(this,world,court,d,true)
      }
    }
    if (world?.dinnerDish && court.e?.steam && court.e.mistSize && this.deep) {
      const p = world.dinnerDish,
        q = camera.pos
      const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
      if (d < 3.72) {
        this.steam ??= new Consomme(g)
        this.steam.draw(this, world, court, d)
      }
    }
    if (this.deep) {
      this.resolve(true)
      const s = this.air.use(),
        sh = world.cached
      const a = sh.whole,
        b = sh.level > 1 ? sh.bay : a
      s.f('afternoon', light.afternoon || 0)
      s.i('fanlight', apertureSet(world))
      s.m('invCamera', court.vp.clone().invert())
      s.v('cameraPos', camera.pos)
      s.v('sunDir', light.keyLight)
      s.v2('px', [1 / main.w, 1 / main.h])
      s.f('focal', court.focusPx)
      s.f('inside', inside)
      s.i('shadows', sh.level)
      s.m('wide', a.proj)
      s.m('tight', b.proj)
      s.sampler('town', 1, a.map)
      s.sampler('salon', 2, b.map)
      s.sampler('plateDepth', 0, main.depth)
      this.draw(s, this.haze)
    } else {
      g.bindTexture(g.TEXTURE_2D, main.tex)
      g.copyTexSubImage2D(g.TEXTURE_2D, 0, 0, 0, 0, 0, main.w, main.h)
    }
    let from = main
    for (let i = 0; i < glow.length; i++) {
      const s = (i ? this.scatter : this.get).use()
      s.sampler('negativeTex', 0, from.tex)
      const r = i === 0 ? (this.lite ? 1.86 : 1) : 1.138
      s.v2('stepUV', [r / from.w, r / from.h])
      if (i === 0) {
        s.f('compressed', this.hdr ? 2 : 1)
        s.f(
          'knee',
          this.hdr ? (inside ? 0.698 : dusk ? 0.952 : 1.12) : inside ? 0.493 : dusk ? 0.51 : 0.702
        )
      }
      from = glow[i]
      this.draw(s, from)
    }
    const dev = this.finish.use()
    dev.f('compressed', this.hdr ? 2 : 1)
    dev.i('edgePass', this.samples ? 0 : 1)
    dev.f('printTime', court.t)
    dev.f('interior', inside)
    dev.v2('stepUV', [1 / main.w, 1 / main.h])
    dev.v2('shadeStep', this.haze ? [1 / this.haze.w, 1 / this.haze.h] : [2 / main.w, 2 / main.h])
    const lens = this.deep && previewGrade !== 'pinhole' && camera.lens
    const pupil = lens ? Math.min(6.4, 0.00156 * lens.stop * Math.min(main.w, (main.h * 1920) / 816)) : 0
    dev.v(
      'aperture',
      lens ? [lens.distance / camera.near, lens.distance / camera.far, pupil] : [0, 0, 0]
    )
    dev.sampler('horizonDepth', 5, lens ? main.depth : glow[3].tex)
    dev.f('hasDepth', this.deep ? 1 : 0)
    dev.sampler('hazeTex', 4, this.haze?.tex || glow[3].tex)
    dev.f(
      'stock',
      this.hdr ? (inside ? 0.197 : dusk ? 0.166 : 0.128) : inside ? 0.323 : dusk ? 0.367 : 0.247
    )
    dev.v(
      'beamColour',
      inside ? [0.223, 0.171, 0.103] : dusk ? [0.43, 0.221, 0.103] : [0.18, 0.246, 0.341]
    )
    const stageLight = inside
      ? salon
        ? [1.242, 1.219, 1.218]
        : [1.199, 1.213, 1.261]
      : dusk
        ? [0.881, 0.938, 1.004]
        : [1.052, 1.067, 1.099]
    dev.v(
      'exposureBias',
      this.hdr
        ? stageLight
        : inside
          ? salon
            ? [1.174, 1.193, 1.207]
            : [1.217, 1.215, 1.212]
          : dusk
            ? [1.126, 1.082, 1.063]
            : [1.077, 1.092, 1.118]
    )
    dev.sampler('negativeTex', 0, main.tex)
    for (let i = 0; i < 3; i++) dev.sampler('halo' + i, i + 1, glow[i + 1].tex)
    this.draw(dev, null)
    for (let i = 5; i >= 0; i--) {
      g.activeTexture(g.TEXTURE0 + i)
      g.bindTexture(g.TEXTURE_2D, null)
    }
    g.depthMask(true)
    g.enable(g.DEPTH_TEST)
    this.output = false
  }
}
