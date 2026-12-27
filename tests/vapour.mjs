import assert from 'node:assert/strict'
import {kettle,teaDrops,foot} from '../show/kettle.mjs'

const frame=t=>kettle(new Float32Array(teaDrops*5),t)
const baseline=frame(74.43)
assert.deepEqual(foot.map(x=>Math.round(x*1e6)),[136141000,3506000,16054766])
assert.equal(teaDrops,364)
let min=Infinity,max=0,previous
for(let i=0;i<=225;i++){
  const t=73+i/48, particles=frame(t)
  let total=0, flow=0
  for(let j=0;j<particles.length;j+=5){
    const [x,y,z,w,a]=particles.subarray(j,j+5)
    const range=Math.hypot(x-foot[0],y-foot[1])
    assert(range<.09 && z>foot[2]+.05 && z<foot[2]+.19)
    if(z-foot[2]<.061)assert(range<.032)
    assert(w>.0015 && w<.0092 && a>=0 && a<.04)
    total+=a
    if(!previous)continue
    const step=Math.hypot(x-previous[j],y-previous[j+1],z-previous[j+2])
    assert(step<.0068)
    flow+=step
  }
  if(previous)assert(flow>.005)
  min=Math.min(min,total)
  max=Math.max(max,total)
  previous=particles
}
assert(totalInRange(min,max))
function totalInRange(a,b){return a>.3&&b<3.4}
assert.deepEqual(frame(74.43),baseline)
console.log('PASS 226 vapour samples, cup at rest, height, maximum motion and seek determinism',min.toFixed(3),max.toFixed(3))
