import { Matrix4, cameraMatrix, v3, view } from './gpu.js'
import { decoded, known, path } from './io.js'
import { Vector3 } from 'three/src/math/Vector3.js'
import { Sphere } from 'three/src/math/Sphere.js'
import { Frustum } from 'three/src/math/Frustum.js'
// For a rectangular mirror the edges of the reflector, not the taking
// lens, define the second camera. The near plane cuts before the bevel.
export class Mirrors {
  constructor(g) {
    this.g = g
    this.frame = new Frustum()
    this.origin = new Vector3()
    this.normal = new Vector3()
    this.wall = []
  }
  load() {
    const file = 'maps/looking-glass.webp'
    if (!known(file) || this.closed) return
    if (!this.request)
      this.request = decoded(path(file))
        .then((img) => {
          if (this.closed) return
          if (img.width !== 1920 || img.height !== 1920) throw Error(file)
          const g = this.g,
            d = g.TEXTURE_2D
          this.architecture = g.createTexture()
          g.bindTexture(d, this.architecture)
          g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE)
          g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false)
          g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
          g.texImage2D(d, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, img)
          g.texParameteri(d, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR)
          g.texParameteri(d, g.TEXTURE_MAG_FILTER, g.LINEAR)
          g.texParameteri(d, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE)
          g.texParameteri(d, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE)
          g.texParameteri(d, g.TEXTURE_MAX_LEVEL, 3)
          g.generateMipmap(d)
          g.bindTexture(d, null)
        })
        .catch((e) => {
          this.request = null
          console.warn('鏡面反射', e)
        })
    return this.request
  }
  screen(size) {
    if (size === this.size) return
    const g = this.g
    this.releasePlane()
    this.size = size
    this.fbo = g.createFramebuffer()
    g.bindFramebuffer(g.FRAMEBUFFER, this.fbo)
    this.tex = g.createTexture()
    g.bindTexture(g.TEXTURE_2D, this.tex)
    g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, size, size)
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR)
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR)
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE)
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE)
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, this.tex, 0)
    this.z = g.createRenderbuffer()
    g.bindRenderbuffer(g.RENDERBUFFER, this.z)
    g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH_COMPONENT24, size, size)
    g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, this.z)
    this.ready = g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE
    g.bindFramebuffer(g.FRAMEBUFFER, null)
  }
  brightest(c, world) {
    const eye = v3(c.camera.pos),
      origin = this.origin,
      n = this.normal
    const frame = this.frame.setFromProjectionMatrix(c.vp)
    let best = null,
      second = 0.007
    const seen = []
    const gaze = v3(c.camera.at).sub(eye).normalize()
    for (const id of world.limit || world.live) {
      const info = world.section(id)?.info
      if (!info?.mirrors) continue
      const offset = id === 'suite' ? 20 : id === 'lounge' ? 0 : -1
      for (const [local, m] of info.mirrors.entries()) {
        const [x, y, z, i, j, width, height, k = 0] = m
        origin.set(x, y, z)
        n.set(i, j, k)
        const ray = origin.clone().sub(eye),
          distance = ray.length(),
          d = -ray.dot(n)
        if (d <= 0.002 || distance > 38) continue
        const extent = Math.hypot(width, height)
        if (!frame.intersectsSphere(new Sphere(origin, extent))) continue
        const coverage = (d * width * height) / (distance * distance * distance)
        if (offset >= 0 && this.architecture)
          seen.push({ coverage, values: [x, y, z, offset + local, i, j, k, extent * extent] })
        if (d < 0.132 || distance > 8.526) continue
        if (coverage < (c.lite ? 0.039 : 0.011)) continue
        const central = Math.max(0.008, ray.dot(gaze) / distance)
        const score = coverage * central * central
        if (score > 0.007) {
          if (!best || score > best.score) {
            if (best) second = best.score
            best = { m, d, score, coverage }
          } else second = Math.max(second, score)
        }
      }
    }
    // The atlas covers each head-on view and grazes. The live plane, with
    // a full geometric second camera, wins over it at reading distance.
    this.wall = seen
      .sort((a, b) => b.coverage - a.coverage)
      .slice(0, 9)
      .flatMap((e) => e.values)
    if (best) {
      const threshold = c.lite ? 0.077 : 0.022
      const k = Math.min(
        1,
        Math.max(0, Math.min(((best.score - second) * 4) / best.score, (best.score - 0.007) / threshold))
      )
      const start = c.lite ? 0.039 : 0.011
      const u = Math.min(1, (best.coverage - start) / (threshold - start))
      best.weight = k * k * (3 - 2 * k) * u * u * (3 - 2 * u)
    }
    return best
  }
  // Compute the virtual camera before deciding which passengers to keep.
  // Otherwise the passenger behind the viewer vanishes from the mirror.
  plan(c, world) {
    this.wall = []
    if (!world?.field || world.wire) return
    const choice = this.brightest(c, world)
    if (!choice || !choice.weight) return
    const { camera } = c
    const {
      m: [x, y, z, i, j, hw, hh, k = 0],
      d,
    } = choice
    const n = new Vector3(i, j, k)
    const mapped = v3(camera.pos).addScaledVector(n, -2 * d)
    const aim = mapped.clone().add(n)
    const local = cameraMatrix(mapped, aim, new Vector3(0, 0, 1))
    const q = new Vector3(x, y, z).applyMatrix4(local)
    const near = d + 0.003,
      far = 66
    const matrix = new Matrix4()
      .makePerspective(q.x - hw, q.x + hw, q.y + hh, q.y - hh, near, far)
      .multiply(local)
    const dim = c.lite ? 256 : c.detail > 1 ? 1024 : 640
    return { choice, i, j, k, x, y, z, mapped, aim, matrix, near, far, d, hh, dim }
  }
  audience(shot, cfg, world, lite, detail) {
    const vp = view(
      shot.pos,
      shot.at,
      shot.fov,
      cfg.width / cfg.height,
      shot.near,
      shot.far,
      shot.roll || 0,
      shot.level
    )
    const plan = this.plan({ camera: shot, vp, lite, detail }, world)
    if (!plan) return
    const { matrix, mapped, d, hh, dim } = plan
    const frame = new Frustum().setFromProjectionMatrix(matrix)
    const f = (dim * 0.5 * d) / hh
    return (centre, radius) => {
      if (!frame.intersectsSphere(new Sphere(centre, radius))) return 0
      return f / Math.max(0.341, mapped.distanceTo(centre) - radius * 0.39)
    }
  }
  update(c, world) {
    this.active = null
    const plan = this.plan(c, world)
    if (!plan) return
    const { camera, vp, focusPx, size, lit } = c
    const { choice, i, j, k, x, y, z, mapped, aim, matrix, near, far, d, hh, dim } = plan
    this.screen(dim)
    if (!this.ready) return
    // One bounce. The mirror is unbound and uses distant scene probes in
    // its own draw pass. It can never sample from the active framebuffer.
    try {
      c.vp = matrix
      c.camera = {
        pos: mapped.toArray(),
        at: aim.toArray(),
        fov: (360 / Math.PI) * Math.atan(hh / d),
        near,
        far,
      }
      c.size = [dim, dim]
      c.focusPx = (dim * 0.5 * d) / hh
      world.reflected = true
      c.picture(this.fbo, dim, dim, world, 0, false)
      this.active = { matrix, weight: choice.weight, plane: [i, j, k, -i * x - j * y - k * z] }
    } finally {
      world.reflected = false
      Object.assign(c, { camera, vp, focusPx, size, lit })
    }
  }
  bind(s) {
    const a = this.active
    const n = this.wall.length >> 3
    s.i('wallCount', n)
    // The empty framebuffer slot is used here only in opaque rendering.
    // Dinner stemware rebinds unit 7 after the opaque pass.
    s.sampler('opaqueFrame', 7, n ? this.architecture : null)
    if (n) s.v4('silverWall[0]', this.wall)
    s.sampler('reflectedFrame', 6, a ? this.tex : null)
    s.v4('silverPane', a?.plane || [0, 0, 0, 0])
    if (a) {
      s.f('returnLight', a.weight)
      s.m('reflectedSpace', a.matrix)
    }
  }
  dispose() {
    this.closed = true
    this.releasePlane()
    if (this.architecture) this.g.deleteTexture(this.architecture)
    this.architecture = null
    this.wall = []
  }
  releasePlane() {
    const g = this.g
    if (this.fbo) g.deleteFramebuffer(this.fbo)
    if (this.tex) g.deleteTexture(this.tex)
    if (this.z) g.deleteRenderbuffer(this.z)
    this.fbo = this.tex = this.z = null
    this.size = 0
  }
}
