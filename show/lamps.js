import { lights } from './scuttles.mjs'
import { program, gpuArray, bind } from './gpu.js'
import vertex from './lamp.vert'
import fragment from './lamp.frag'

// Actual window coordinates are shared with the night geometry. A separate
// footprint lets a luminous pane shrink smoothly through the subpixel range.
export class RunningLights {
  constructor(g) {
    this.g = g
    const data = []
    const put = (p, a, b, k) => data.push(...p, ...a, ...b, k)
    for (const side of [-1, 1]) {
      for (const row of lights) {
        const [x,y,z,a,b,c,d,e,f] = row.map(x=>x*1e-5)
        put([x,side*y,z], [a,b*side,c], [d,e*side,f], 0)
      }
    }
    for (const [x,y,z,r,k] of [
      [40.04382,0,29.62,.123,1], [57.81,-15,22.2918,.146,2],
      [57.81,15,22.2918,.146,3], [270.1122,0,15.6878,.147,4]
    ]) put([x,y,z],[r,0,0],[0,0,r],k)
    this.draws = data.length / 10
    this.vao=g.createVertexArray()
    g.bindVertexArray(this.vao)
    this.buffer=gpuArray(g,g.ARRAY_BUFFER,new Float32Array(data))
    bind(g,this.buffer,40,[[0,3,g.FLOAT,false,0],[1,3,g.FLOAT,false,12],
      [2,3,g.FLOAT,false,24],[3,1,g.FLOAT,false,36]])
    for(let j=0;j<4;j++)g.vertexAttribDivisor(j,1)
    g.bindVertexArray(null)
    this.power = program(g, 'Navigation lamps and scuttles', vertex, fragment)
  }
  draw(c) {
    const g=this.g,s=this.power.use()
    s.v('eye', c.camera.pos)
    s.v2('size', c.size)
    s.m('vp', c.vp)
    s.f('focal', c.focusPx)
    s.f('dimmer', [.077,.252,1.34][c.light.weather])
    s.f('exposure', c.light.exposure)
    s.i('sceneLinear', +!!c.linearPlate)
    g.bindVertexArray(this.vao)
    g.enable(g.BLEND)
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA)
    g.depthMask(false)
    g.drawArraysInstanced(g.TRIANGLE_STRIP,0,4,this.draws)
    g.depthMask(true)
    g.disable(g.BLEND)
    g.bindVertexArray(null)
  }
  dispose(){
    this.g.deleteVertexArray(this.vao)
    this.g.deleteBuffer(this.buffer)
    this.power.destroy()
  }
}
