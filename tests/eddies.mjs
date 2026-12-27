import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { PerspectiveCamera } from 'three'
import { weatherCells } from '../show/eddies.mjs'

const cells = weatherCells()
assert.deepEqual(cells, weatherCells())
assert.equal(cells.length, 48**3 * 4)
for (let band = 0; band < 4; band++) {
  for (const step of [4, 48*4, 48*48*4]) {
    // A wrong slice pitch makes the edge of each repeated cube read as a grid.
    let seam = 0, interior = 0, n = 0
    for (let i=band; i<cells.length; i+=4) {
      const end = Math.floor(i / step) % 48 === 47
      const d = cells[i] - cells[i + (end ? -47 : 1) * step]
      if (end) seam += d*d
      else interior += d*d
      n++
    }
    assert(seam>0 && seam*47/interior < 2.3)
    assert(n === 48**3 && interior > 1000)
  }
}

const { outputFiles } = await build({
  bundle:true,write:false,minify:true,platform:'browser',format:'esm',
  loader:{'.glsl':'text','.frag':'text','.vert':'text'},
  entryPoints:['show/lantern.js']
})
const { Lantern } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
for (const quality of [true, false]) {
  const log = [], drawn = []
  let target = null, uploads = 0
  const device = {
    domElement:{width:786,height:1394},
    extensions:{has:key=>quality || key.startsWith('KHR')},
    getContext:()=>({getInternalformatParameter:()=>[4,2]}),
    capabilities:{maxSamples:4},
    compile(scene) {assert(scene.children[0].material.defines.CELLS === (quality ? 28 : 17))},
    initTexture(t) {assert.deepEqual(t.image.data, cells);uploads++},
    getRenderTarget:()=>target,
    setRenderTarget:t=>target=t,
    render(scene) {drawn.push([target,scene])},
  }
  const lamp = new Lantern(device, quality)
  const world = {}
  const cam = new PerspectiveCamera(50,786/1394,.22,12500)
  cam.position.set(34,-110,16)
  cam.lookAt(0,0,0)
  cam.updateMatrixWorld()
  assert.equal(target, null)
  for (const t of [152,171,182.017,182.4,184.52,185.61,186.72,220,182.4]) {
    drawn.length = 0
    lamp.expose(world,cam,0,0,false,t)
    assert.equal(target,null)
    const active = t>182.017 && t<186.72
    assert.equal(lamp.U.limits.value.z, Number(active))
    const expected = [lamp.master, ...(active?[lamp.fog]:[]), ...lamp.glow, null]
    assert.equal(expected.length,drawn.length)
    expected.forEach((o,i)=>assert.equal(o,drawn[i][0]))
    assert.deepEqual(lamp.master.depthTexture, lamp.air.uniforms.surfaceZ.value)
    if (active) {
      const u=lamp.air.uniforms
      assert(u.energy.value>0 && u.energy.value<=1)
      assert.equal(u.gate.value.z,cam.near)
      assert.equal(u.gate.value.w,cam.far)
      assert.deepEqual(u.eye.value.toArray(),cam.position.toArray())
      assert.equal(lamp.U.steamField.value,lamp.fog.texture)
      log.push(u.energy.value)
    }
  }
  assert.equal(uploads,1)
  assert.equal(log[0],log.at(-1))
  assert(log[0]>log[1] && log[1]>log[2])
  // Rewinding below the surface must not reintroduce a stale transfer.
  cam.position.z=-1
  lamp.expose(world,cam,0,0,true,182.4)
  assert.equal(lamp.U.limits.value.z,0)
  assert.equal(lamp.master.samples,0)
  assert.equal(lamp.U.edgePass.value,1)
  lamp.dispose()
}
console.log('PASS steam cube seams, post-resolve depth, steam gate, HDR/LDR, submersion and seek replay')
