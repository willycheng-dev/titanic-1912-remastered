import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'
import {vents,stations} from '../show/entrained.mjs'
import {disaster,rad,bed,touchdown,support,joint} from '../show/descent.mjs'
// Instantiate the actual GPU attributes without a GL context. Validate
// each recorded origin and the continuous edit mapping at jump points.
const out=buildSync({stdin:{
  contents:"export {aeration} from './show/froth.js';export {settlement} from './show/settlement.js';export {sim} from './src/cuts.js'",
  resolveDir:new URL('../',import.meta.url).pathname
},format:'esm',bundle:true,write:false,loader:{'.frag':'text','.glsl':'text','.vert':'text'}})
const {aeration,settlement,sim}=await import('data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].contents).toString('base64'))
const holes=vents()
assert.equal(holes.length,86)
assert.equal(new Set(holes.map(x=>x.join(' '))).size,86)
assert.equal(holes.slice(0,52).filter(x=>x[1]<0).length,26)
const pose=disaster(touchdown),[d,along]=support(pose.bow[2])
assert(Math.abs(bed+joint(pose.bow)[1]-d)<1e-4)
assert(Math.abs(joint(pose.bow)[0]+along+243.7)<.2)
const marks=[201,201.1,217,225.1,243,241.1,255.96,249.7,223.87,206.45,239.01,215.32,238.90,232,231.23,165,0]
function exact(q,a) {
  assert.deepEqual([q.x,q.y,q.z],[a[0],a[1],a[2]*rad])
}
for(const hi of [true,false]){
 const plume=aeration({},sim,hi),mud=settlement({},sim,hi)
 const drift=plume.geometry.getAttribute('phase')
 const pts=plume.geometry.getAttribute('position')
 const puff=plume.material.uniforms,wet=mud.material.uniforms
 assert.equal(drift.count,pts.count)
 assert.equal(drift.count,(hi?173:98)*86)
 assert.equal(puff.pastFwd.value.length,stations)
 assert(Math.abs(wet.rootX.value-joint(pose.bow)[0]-along)<1e-6)
 const g=mud.geometry.getAttribute('position')
 for(let i=0;i<pts.count;i++) {
  assert(drift.getX(i)>=0 && drift.getX(i)<1)
  assert(Math.abs(pts.getX(i))<134.55 && Math.abs(pts.getY(i))<15)
 }
 for(const t of [...marks,...marks.slice().reverse()]) {
  plume.pose(t); mud.pose(t)
  const live=t>=201&&t<242.6
  assert.equal(plume.visible,live)
  assert.equal(mud.visible,t>238.936)
  if(live) for(let i=0;i<stations;i++){
    const state=disaster(sim(t-i*.4))
    exact(puff.pastFwd.value[i],state.bow)
    exact(puff.pastAft.value[i],state.stern)
  }
  if(mud.visible){
    const state=disaster(sim(t-.52))
    exact(wet.prevBow.value,state.bow)
    exact(wet.prevStern.value,state.stern)
  }
 }
 console.log('PASS',hi?'full':'light',drift.count,'bubbles',g.count,'silt samples, release history and touchdown reversible')
}
