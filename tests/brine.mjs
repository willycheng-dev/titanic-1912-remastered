import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Vector3 } from 'three'
// Compare the camera's apparent point in snell.glsl with the root of
// Snell's law obtained by bisection, including limiting vertical views.
const src=fs.readFileSync(new URL('../show/snell.glsl',import.meta.url),'utf8')
const n2=Number(src.match(/float a=([.0-9]+)\*h\*h/)[1])
const b=Number(src.match(/inversesqrt\(([0-9.]+)\)/)[1])
const steps=Number(src.match(/i<(\d+);/)[1])
assert(Math.abs(n2-b-1)<1e-10 && Math.abs(Math.sqrt(n2)-1.338)<.001)
assert(src.includes('sectionPlane.y') && src.includes('mirrorPass||h<'))
function lower(x){return Math.max(0,Math.min(1,x))}
function sat(lo,hi,x){x=lower((x-lo)/(hi-lo));return x*x*(3-2*x)}
export function rise(h,R,d){
  const a=n2*h*h
  let u=Math.max(R-d/Math.sqrt(b),R/(1+d/Math.sqrt(a)))
  for(let i=0;i<steps;i++){
    const inv=1/Math.sqrt(a+b*u*u)
    u-=(u*(1+d*inv)-R)/(1+d*a*inv*inv*inv)
  }
  return h/Math.sqrt(a+b*u*u)
}
export function apparent(p,eye,t){
  const [x,y,z]=p
  if(z>=0||t<175||t>193||eye.z<9)return new Vector3(x,y,z)
  const scale=rise(eye.z,Math.hypot(eye.x-x,eye.y-y),-z)
  const fade=sat(9,48,eye.z)*sat(175,179.2,t)*(1-sat(186.72,193,t))
  return new Vector3(x,y,z*(1+(scale-1)*fade))
}
let worst=0,rays=0
for(let h=9;h<1100;h*=1.13)for(let d=.03;d<245;d*=1.231){
 for(let R of [0, ...Array.from({length:77},(_,i)=>.01*1.19**i)]){
  let l=0,u=R
  for(let i=0;i<36;i++){
    const q=.5*(l+u),s=q/Math.hypot(q,h)-Math.sqrt(n2)*(R-q)/Math.hypot(R-q,d)
    if(s<0)l=q
    else u=q
  }
  const factor=rise(h,R,d)
  assert(factor>0 && factor<=1)
  const entry=h*R/(h+d*factor)
  worst=Math.max(worst,Math.abs(entry-u))
  rays++
 }
}
assert(worst<.001,[worst])
console.log('PASS',rays,'air to sea ray pairs, worst entry error in millimetres',(1000*worst).toFixed(5))
