import assert from 'node:assert/strict'
import {buildSync} from 'esbuild'
import {apparent} from './brine.mjs'
import {landmarkCloud} from '../show/portrait.js'
import {seaLenses} from '../show/sea-lenses.js'
import {disaster} from '../show/descent.mjs'
import {inbound} from '../show/contact.mjs'
import {PerspectiveCamera} from 'three'
// Use the site's real time conversion. Project an independent render camera
// rather than checking a second copy of the gate's algebra.
const b=buildSync({entryPoints:[new URL('../src/cuts.js',import.meta.url).pathname],
 bundle:true,format:'esm',write:false,loader:{'.frag':'text','.glsl':'text','.vert':'text'}})
const {sim}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].contents).toString('base64'))
const aspects=[.371,.424,.461,.482,.55,.6,.648,.69,.75,.803,.869,.909,1,1.2,1.45,1.6,1.75,2,40/17]
const cam=new PerspectiveCamera()
cam.up.set(0,0,1)
let worst=0, coverage=1, maxStep=0,frames=0
for(const [lo,hi] of [[146.22,151.22],[163.22,167.62],[179.22,186.72]]){
 for(const aspect of aspects){
  let last=null
  for(let i=0;i<240;i++){
    const t=lo+(hi-lo)*(i+.5)/240
    const {bow,stern,bank}=t<163.22?inbound(t-146.22):disaster(sim(t))
    const lens=(spin,pitch,zoom)=>seaLenses(t,aspect,spin,pitch,zoom,stern,bow,bank)
    const f=lens(0,0,1)
    assert(f&&f.d>52&&f.lens>22&&f.lens<=81&&f.at.every(Number.isFinite),[t,aspect,f?.d])
    const m=lens(-.32,.11,1.23)
    assert(Math.abs(f.yaw-.32-m.yaw)<1e-6)
    assert(Math.abs(f.d*1.23-m.d)<1e-6)
    const {yaw,pitch,d,at}=f
    cam.position.set(at[0]+Math.sin(yaw)*Math.cos(pitch)*d,at[1]+Math.cos(yaw)*Math.cos(pitch)*d,at[2]+Math.sin(pitch)*d)
    assert(cam.position.z>=2)
    cam.lookAt(...at)
    cam.rotateZ(f.roll)
    cam.aspect=aspect
    cam.fov=f.lens
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    let a=2,b=-2,dy=0,y0=2,y1=-2
    for(const p of landmarkCloud(t,[bow,stern],bank)){
      const v=apparent(p,cam.position,t).project(cam)
      a=Math.min(a,v.x);b=Math.max(b,v.x);dy=Math.max(dy,Math.abs(v.y));y0=Math.min(y0,v.y);y1=Math.max(y1,v.y)
    }
    if(aspect<=.90){
      worst=Math.max(worst,b,-a,dy)
      // A foreshortened angle can be taller than it is wide. The larger
      // of the two projected spans should still fill most of the frame.
      coverage=Math.min(coverage,Math.max(b-a,y1-y0)*.5)
      if(last)maxStep=Math.max(maxStep,Math.abs(last-a))
      last=a
      assert(a>-.961&&b<.961&&dy<.93,[lo,aspect,t,a,b,dy])
    }
    frames++
  }
 }
}
assert(coverage>.682 && maxStep<.035,[coverage,maxStep])
console.log('PASS',frames,'poses, nominal orientation, portrait coverage, viewport edges and pan/zoom',worst.toFixed(3),coverage.toFixed(3),maxStep.toFixed(6))
