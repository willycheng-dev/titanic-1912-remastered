import { kettle,teaDrops } from './kettle.mjs'
import { program } from './gpu.js'
// The offline renderer integrates these same Gaussian droplets. Here
// their depth is clipped against the current multisampled spoon and dish,
// before bloom. There is no time accumulator, so scrubbing never trails.
const vertex = [
  'uniform mat4 vp;',
  'uniform vec2 scale;',
  'layout(location=0) in vec4 p;',
  'layout(location=1) in float strength;',
  'out vec2 r;',
  'out float extinction;',
  'void main(){',
  ' r=vec2((gl_VertexID&1)*2-1,(gl_VertexID&2)-1)*3.;',
  ' extinction=strength;',
  ' vec4 q=vp*vec4(p.xyz,1.);',
  ' q.xy+=r*scale*p.w;',
  ' gl_Position=q.w>.043&&strength>.00017?q:vec4(0.,0.,-2.,1.);',
  '}',
].join('\n')
const fragment = [
  'in vec2 r;',
  'in float extinction;',
  'uniform vec3 vapour;',
  'uniform float power;',
  'out vec4 frag;',
  'void main(){',
  ' float amount=power*extinction*exp(-.5*dot(r,r));',
  ' frag=vec4(vapour,1.-exp(-amount));',
  '}',
].join('\n')
export class Consomme {
  constructor(g) {
    this.pass = program(g, 'Steam', vertex, fragment)
    this.vao = g.createVertexArray()
    this.buffer = g.createBuffer()
    g.bindVertexArray(this.vao)
    g.bindBuffer(g.ARRAY_BUFFER, this.buffer)
    for (let i = 0; i < 2; i++) {
      g.enableVertexAttribArray(i)
      g.vertexAttribPointer(i, i === 0 ? 4 : 1, g.FLOAT, false, 20, 16 * i)
      g.vertexAttribDivisor(i, 1)
    }
    g.bindVertexArray(null)
    g.bindBuffer(g.ARRAY_BUFFER, null)
  }
  draw(grade, world, court, d, tea=false) {
    const { g, active, hdr } = grade,
      { e, focusPx } = court
    const n = tea ? teaDrops : e.mistSize()
    const data = tea
      ? kettle(this.plume ??= new Float32Array(n*5),court.t)
      : new Float32Array(e.memory.buffer, e.steam(world.courseTime), n * 5)
    g.bindFramebuffer(g.FRAMEBUFFER, active.disc)
    g.viewport(0, 0, active.w, active.h)
    g.bindVertexArray(this.vao)
    g.bindBuffer(g.ARRAY_BUFFER, this.buffer)
    g.bufferData(g.ARRAY_BUFFER, data, g.STREAM_DRAW)
    const s = this.pass.use()
    s.m('vp', court.vp)
    s.v2('scale', [(2 * focusPx) / active.w, (2 * focusPx) / active.h])
    if(tea){
      const w=Math.min(1,Math.max(0,(2.14-d)/1.312))
      s.f('power',w*w*(3-2*w)*(hdr?.852:1.23))
      s.v('vapour',hdr?[.623,.594,.551]:[.817,.792,.763])
    }else{
    const a = Math.max(0, Math.min(1, (3.72 - d) / 1.75))
    const z = Math.max(
      0,
      Math.min(1, ((court.camera.pos[2] - world.dinnerDish[2]) / Math.max(0.021, d) - 0.294) / 0.524)
    )
    s.f('power', a * a * (3 - 2 * a) * (1 - 0.643 * z * z * (3 - 2 * z)) * (hdr ? 0.668 : 0.852))
    s.v('vapour', hdr ? [0.612, 0.601, 0.568] : [0.826, 0.812, 0.8])
    }
    g.enable(g.DEPTH_TEST)
    g.enable(g.BLEND)
    g.blendFuncSeparate(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA, g.ZERO, g.ONE)
    g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, n)
    g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA)
    g.disable(g.BLEND)
    g.disable(g.DEPTH_TEST)
    g.bindBuffer(g.ARRAY_BUFFER, null)
    g.bindVertexArray(null)
  }
  dispose(g) {
    this.pass.destroy()
    g.deleteBuffer(this.buffer)
    g.deleteVertexArray(this.vao)
  }
}
