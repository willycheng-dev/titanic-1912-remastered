import { readFileSync } from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import * as T from 'three'
import { deckAt, stackAt, stacks, rigUptakes } from '../show/uptakes.mjs'
import { uptakeFaces, shrouds } from '../show/uptake-geometry.mjs'
import { clearances } from '../show/embarked.mjs'
const read=(s)=>readFileSync(new URL(s,import.meta.url))
const cuts=read('../src/cuts.js').toString()
const sim=Function('mix','clamp',cuts.slice(cuts.indexOf('export const timeline ='),cuts.indexOf('for (const [t, s, v]',cuts.indexOf('export const timeline ='))).replaceAll('export ','')+';return sim')(
 (a,b,x)=>a+(b-a)*x, x=>Math.max(0,Math.min(1,x)))
assert.equal(shrouds.length,48)
for(const [faces, intervals] of Object.entries(uptakeFaces)) {
  const boats=clearances[faces]
  const active=new Uint8Array(Number(faces))
  for(let k=0;k<boats.length;k+=2)active.fill(1,boats[k],boats[k+1])
  const sums=new Array(13).fill(0)
  for(const [a,b,id] of intervals) {
    assert(b>a && a>=0 && b<=active.length)
    assert(!active.subarray(a,b).some(Boolean),'duplicate triangle interval '+a+'-'+b)
    active.fill(1,a,b)
    sums[id]+=b-a
  }
  console.log('mesh',faces,'shells',sums.slice(1,5),'shrouds',sums.slice(9))
  for(let i=1;i<=4;i++)assert(sums[i]>1000&&sums[i+8]>100)
}
const body=()=>new T.Object3D()
const scene=new T.Scene(), hull=[body(),body()], funnels=stacks.map(body)
const uniforms={stackTops:{value:stacks.map(()=>new T.Vector3())},splash:{value:new T.Vector4()},sprayLine:{value:Array.from({length:5},()=>new T.Vector4())},take:{}}
const pose=rigUptakes(funnels,hull,scene,sim,uniforms)
const shot=t=>{
 for(let i=0;i<2;i++){
  const mesh=hull[i]
  deckAt(t,i,sim).decompose(mesh.position,mesh.quaternion,mesh.scale)
 }
 pose(t)
 const cables=scene.children.find(c=>c.isLineSegments)
 assert(!cables.visible || cables.geometry.attributes.position.array.slice(0,3*cables.geometry.drawRange.count).every(Number.isFinite))
 const sample=[...uniforms.splash.value.toArray(), ...uniforms.sprayLine.value.flatMap(v=>v.toArray()), ...funnels.flatMap(q=>q.matrix.toArray())]
 assert(sample.every(Number.isFinite))
 return sample
}
const events=[165.23,171.02,172.03,173.4,173.68,174.33,180,181.28,182.05,186.2,191.26,194,196.3,197.45,200.3,207,214.25,219,256]
const samples=events.map(shot)
for(let i=0;i<events.length;++i)assert.deepEqual(samples[events.length-i-1],shot(events[events.length-i-1]))
console.log('Cables, spray and funnels reversible on random access')
if(process.argv[2]){
  const a=readFileSync(path.resolve(process.argv[2]))
  const bytes=new Float32Array(a.buffer,a.byteOffset,a.length/4)
  let max=0,peak=0,k=0,which,at
  for(let n=164*60;n<=217*60;n++){
    const t=Math.fround(n/60)
    for(const [i,s] of stacks.entries()){
      const m=stackAt(s,t,deckAt(t,s.part,sim),sim)
      const f=new T.Matrix4()
      for(let x=0;x<4;x++)for(let y=0;y<3;y++)f.elements[x*4+y]=bytes[k++]
      const error=Math.max(...[s.cap,s.heel].map(p=>p.clone().applyMatrix4(m).distanceTo(p.clone().applyMatrix4(f))))
      if (error>max) {max=error;at=t;which=i}
      if (error>peak && t<=s.end+1.5)peak=error
      assert(Math.abs(m.determinant()-1)<.00004)
    }
  }
  assert.equal(k,bytes.length)
  console.log('Verified against',k/12,'native poses. Max endpoint deviation (m)', max,'during drop',peak, 'peak funnel',which,'at',at)
  assert(peak<.035 && max<.20)
}
