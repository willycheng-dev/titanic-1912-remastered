import assert from 'node:assert/strict'
import { buildSync } from 'esbuild'
import { oceanLens } from '../show/meridian.js'
import { orbitEye, nightRadius } from '../show/clearance.mjs'
import { shell } from '../show/clearance-data.mjs'
import { inbound,berg,lens } from '../show/contact.mjs'
import { disaster } from '../show/descent.mjs'
import { seaLenses } from '../show/sea-lenses.js'
const b=buildSync({entryPoints:[new URL('../src/cuts.js',import.meta.url).pathname],
 bundle:true,format:'esm',write:false,loader:{'.frag':'text','.glsl':'text','.vert':'text'}})
const {shots,sim,shotPose}=await import('data:text/javascript;base64,'+Buffer.from(b.outputFiles[0].contents).toString('base64'))
const {cos,sin,hypot,min,max,abs,PI}=Math
const diff=(a,b)=>a.map((x,i)=>x-b[i])
function separating(eye,part,side,bank=0) {
  const [x,z,p]=part
  const c=cos(p*PI/180),s=sin(p*PI/180),f=cos(bank*PI/180),g=sin(bank*PI/180)
  let best=-Infinity
  // Project the support OUT to the world eye in independent order.
  for(const row of shell){
    const y=row[1]*f-row[2]*g,w=row[1]*g+row[2]*f
    const nx=row[0]*c-w*s,nz=row[0]*s+w*c
    best=max(best,(eye[0]-x)*nx+eye[1]*y+(eye[2]-z)*nz-row[side])
  }
  return best
}
const ratio=[.37,.46,.63,1,1.35,1.71,40/17,2.58]
let weak=Infinity,shift=0,count=0,zooms=0,deck=0
let key
for(const s of shots.filter(s=>s.key==='ship')) {
  for(const ar of ratio) {
    for(let i=0;i<=60;i++){
      const t=s.start+(s.end-s.start)*i/60
      const {pos,at}=oceanLens(s,t,ar,shotPose(s,t,ar))
      const v=diff(pos,at), l=hypot(...v)
      const {eye}=orbitEye(s.id,at,v.map(x=>x/l),l)
      if(s.id!==3)shift=max(shift,hypot(...diff(eye,pos)))
      count++
      if(i%15)continue
      for(let j=0;j<86;j++){
        const pitch=1.47*sin(j*13.47),az=j*2.3999632
        const ray=[cos(pitch)*cos(az),cos(pitch)*sin(az),sin(pitch)]
        const {eye,ratio}=orbitEye(s.id,at,ray,l*[.36,.59,1,1.37,2][j%5])
        assert(eye.every(Number.isFinite)&&ratio>.5&&ratio<1.7)
        assert(eye[2]>=.66999)
        if(s.id===3){
          assert(eye[2]>15.08)
          deck++
        }else{
          weak=min(weak,max(...shell.map(row=>(eye[0]-134.55)*row[0]+eye[1]*row[1]+eye[2]*row[2]-max(row[3],row[4]))))
          zooms++
        }
      }
    }
  }
}
console.log('Day',count,'poses',shift,'max automatic correction (m),',zooms,'orbits',weak,'minimum shell distance (m),',deck,'foredeck')
assert(weak>=1.7&&shift<1e-8)
let correction=0
let guard=Infinity,total=0
for(const time of [146.39,150.85,151.22,153.98,154.46,160.11,161.82,163.26,166,168.3,172.3,174.5,178.03,181.1,183.36,188.16,191.61,197.9,200.55,208.14,237.6,255.6]){
  const t=sim(time),early=t<0
  const {bow,stern,bank=0,look,range}=early?inbound(t+17):disaster(t)
  const ice=early?berg(t+17):null
  for(const ar of ratio){
    const stage=seaLenses(time,ar,0,0,1,stern,bow,bank)
    const take=early&&time>151.22-.00001?lens(t+17,ar):null
    const target=stage?.at||take?.target||look
    const d=stage?.d||take?.d||range
    const a=stage?.yaw||take?.yaw||0,p=stage?.pitch||take?.pitch||0
    for(let step=0;step<=53;step++){
      const h=step?a+2.39996*step:a,f=step?1.29*sin(step*13.47):p
      const v=[sin(h)*cos(f),cos(h)*cos(f),sin(f)]
      const initial=d*[1,.36,1.97,.66][step%4]
      const reach=nightRadius(target,v,bow,stern,bank,ice,initial)
      assert(reach>=initial&&isFinite(reach))
      if(!step&&(stage||take)&&reach-initial>correction){
        correction=reach-initial
        key=[time,ar]
      }
      const eye=target.map((x,i)=>x+reach*v[i])
      guard=min(guard,separating(eye,bow,3,bank),separating(eye,stern,4,bank))
      if(ice) guard=min(guard,separating(diff(eye,ice),[0,0,0],5))
      total++
    }
  }
}
console.log('Night',total,'orbits',guard,'minimum plane gap (m). Max lens correction',correction,key??'')
assert(guard>=.919&&correction<1e-8)
