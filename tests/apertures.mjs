// Check the position of both bays and the actual WebGL upload flags, including
// when the last asset uploaded before the sky used bottom-up coordinates.
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { Vector3 } from 'three/src/math/Vector3.js'
const files = JSON.parse(readFileSync('tests/textures.json', 'utf8'))
const { outputFiles } = await build({
  bundle: true, write: false, minify: true, platform:'browser', format:'esm',
  loader: { '.glsl': 'text', '.frag': 'text', '.vert': 'text' },
  entryPoints: ['show/court.js'],
  define: { __BELL_VERSIONS__: '{}', __PACKETS__: '{}' }
})
globalThis.location = { pathname: '/', search: '?check' }
const { Court, lighting, orielMatrix } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
)
const M = orielMatrix()
const ray = new Vector3(-1.031, 1, .237)
for (const x of [132.4, 138.799]) {
  for(const dx of [-1.165,0,1.165])for(const dz of [-.794,0,.794]){
    const corner = new Vector3(x+dx,9.301,17.213+dz)
    const edge = corner.clone().addScaledVector(ray, -.664).applyMatrix4(M)
    assert(Math.max(Math.abs(edge.x),Math.abs(edge.y))<.96)
    assert(Math.abs(edge.z+1)<1e-12)
    assert(corner.clone().applyMatrix4(M).z < -1, 'clip the glazing')
    for(let i=1;i<=300;i++){
      const sample = corner.clone().addScaledVector(ray, -.664-12*i/300).applyMatrix4(M)
      assert(Math.abs(sample.x-edge.x)+Math.abs(sample.y-edge.y)<1e-10,'fragment drift')
      assert(sample.z>-1 && sample.z<1)
    }
  }
}
const log=[]
const cabinet={}, stroke=i=>({draw(fn){log.push(i);fn()}})
const scene=Object.assign(Object.create(Court.prototype),{
  shadowMode:2, shadowMaps:[stroke(0),stroke(1)], textures:new Map(),
  z:{use(){return {m(){}}}}
})
const world={field:{},live:new Set(['lounge']),section:()=>cabinet}
const view=(x=133)=>scene.shadow(lighting(),[x,2,17],4.3,world)
view()
view(137)
assert.deepEqual(log,[0,1,0])
world.live.clear()
view()
assert(!scene.oriel)
world.live.add('lounge')
view()
assert.deepEqual(log,[0,1,0,0,1,0,1])
scene.shadowMaps[1]=stroke(2)
view()
assert.deepEqual(log.slice(-2),[0,2])
globalThis.Image=class Image{
  set src(url){
    const key=url.split('/').at(-1).split('?')[0]
    ;[this.width,this.height]=files[key]
    this.onload()
  }
}
let flip = false, layers = 0
const seen=[]
scene.g=new Proxy({
  pixelStorei(k,v){if(k==='UNPACK_FLIP_Y_WEBGL')flip=!!v},
  texImage2D(){seen.push(flip)},
  texStorage3D(t,l,fmt,w,h,n){
    assert.equal(n,2)
    assert.equal(w,h)
    assert.equal(2**(l-1),w)
  },
  copyTexSubImage3D(t,l,x,y,d,u,v,w,h){
    assert.equal(u,d*w)
    assert.equal(v,0)
    assert.equal(w,h)
    layers++
  },
  checkFramebufferStatus(){return 'FRAMEBUFFER_COMPLETE'},
  getExtension(){return null}
},{get(o,k){return k in o?o[k]:/^[A-Z]/.test(k)?k:()=>({})}})
for(const key of ['weave512','day','duskM','stemShade','twilightM','dayM','weave256','dusk','twilight']){
  await scene.getMap(key)
  assert.equal(flip,false)
}
assert.deepEqual(seen,[true,false,false,true,false,false,true,false,false])
assert.equal(layers,4)
console.log('Oblique exposure across both windows, depth reuse, upload rows, textile arrays OK')
