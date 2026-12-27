import { Matrix4, program, screen } from './gpu.js'
import source from './looks.glsl'

// Index in this list is the shader's style number. The first is the film itself.
export const looks = ['film', 'blueprint', 'engraving', 'silent', 'autochrome']
export const needsDepth = (style) => style === 1 || style === 2
export const fragment = source + '\nin vec2 uv; out vec4 plate; void main(){plate=vec4(develop(uv),1.);}'

// Prints the finished picture of a raw WebGL 2 court in another style.
export class Print {
  constructor(g) {
    this.g = g
    this.mat = program(g, 'Looks', screen, fragment)
    this.disc = g.createFramebuffer()
  }
  layout(w, h) {
    if (this.w === w && this.h === h) return
    const g = this.g
    this.free()
    Object.assign(this, { w, h })
    const plate = (format) => {
      const id = g.createTexture()
      g.bindTexture(g.TEXTURE_2D, id)
      g.texStorage2D(g.TEXTURE_2D, 1, format, w, h)
      const filter = format === g.RGB8 ? g.LINEAR : g.NEAREST
      for (const p of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, p, filter)
      for (const p of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T])
        g.texParameteri(g.TEXTURE_2D, p, g.CLAMP_TO_EDGE)
      return id
    }
    g.activeTexture(g.TEXTURE0)
    this.picture = plate(g.RGB8)
    this.depth = plate(g.DEPTH_COMPONENT24)
    g.bindFramebuffer(g.FRAMEBUFFER, this.disc)
    g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, this.depth, 0)
    g.drawBuffers([g.NONE])
    g.readBuffer(g.NONE)
    g.bindFramebuffer(g.FRAMEBUFFER, null)
  }
  draw(court, world, style, time) {
    const g = this.g
    const [w, h] = court.size
    this.layout(w, h)
    g.activeTexture(g.TEXTURE0)
    g.bindFramebuffer(g.FRAMEBUFFER, null)
    g.bindTexture(g.TEXTURE_2D, this.picture)
    g.copyTexSubImage2D(g.TEXTURE_2D, 0, 0, 0, 0, 0, w, h)
    if (needsDepth(style)) {
      g.bindFramebuffer(g.FRAMEBUFFER, this.disc)
      g.viewport(0, 0, w, h)
      g.enable(g.DEPTH_TEST)
      g.depthMask(true)
      g.clear(g.DEPTH_BUFFER_BIT)
      court.z.use().m('vp', court.vp)
      world.pass(court.vp, false)
      g.bindFramebuffer(g.FRAMEBUFFER, null)
    }
    g.viewport(0, 0, w, h)
    g.disable(g.DEPTH_TEST)
    g.disable(g.BLEND)
    g.bindVertexArray(null)
    for (let i = 0; i < 2; i++) g.bindSampler(i, null)
    const s = this.mat.use()
    s.sampler('picture', 0, this.picture)
    s.sampler('depthMap', 1, this.depth)
    s.m('unproject', new Matrix4().copy(court.vp).invert())
    s.v('eyeAt', court.camera.pos)
    s.v2('viewSize', [w, h])
    s.f('reel', time)
    s.f('dark', 0)
    s.i('style', style)
    g.drawArrays(g.TRIANGLES, 0, 3)
    for (const unit of [1, 0]) {
      g.activeTexture(g.TEXTURE0 + unit)
      g.bindTexture(g.TEXTURE_2D, null)
    }
    g.enable(g.DEPTH_TEST)
  }
  free() {
    for (const id of [this.picture, this.depth]) if (id) this.g.deleteTexture(id)
  }
}
