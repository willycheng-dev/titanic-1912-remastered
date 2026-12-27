import { electricArc } from '../show/signals.mjs'
import { disaster, rad } from '../show/descent.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
function frame(t,sim=26.4+(t-179.22)*6.9/7.5) {
  const [x,y,pitch]=disaster(sim).stern
  let source,n=0
  const sparks = new Map()
  electricArc(t,{x,y,z:pitch*rad},{set:(...pose)=>{source=pose}},(x,y,z,r,R,G,B,i)=>{
    n++
    assert([x,y,z,r,R,G,B].every(Number.isFinite))
    if (i!==undefined) {
      assert(z>.15 && R>G && G>B && B>0)
      sparks.set(i,[x,y,z])
    }
  })
  assert(n<768)
  return {source,n,sparks}
}
const frames=Array.from({length:126},(_,i)=>frame(181.31+i/48))
assert(!frames[0].n && !frames.at(-1).n)
assert(frame(182.085).source[3]>.995)
assert(frame(182.324).sparks.size>169)
for(let i=frames.length-1;i>=0;i--)assert.deepEqual(frame(181.31+i/48),frames[i])
console.log('PASS fracture sparks and return to blackout. Peak population', Math.max(...frames.map(f=>f.n)))
if(process.argv.includes('--compare')){
  let distance=0,brightness=0,total=0,miss=0
  for(const line of fs.readFileSync(0,'utf8').trim().split('\n')){
    const [t,sim,light,...flares]=JSON.parse(line)
    const {source,sparks}=frame(t,sim)
    const length=(a,b)=>Math.hypot(...a.slice(0,3).map((x,k)=>x-b[k]))
    distance=Math.max(distance,length(light,source))
    brightness=Math.max(brightness,Math.abs(light[3]-source[3]))
    for(const [i,...point] of flares){
      if(!sparks.has(i))miss++
      else distance=Math.max(distance,length(point,sparks.get(i)))
      total++
    }
  }
  console.log({distance,brightness,total,miss})
  assert(total>7800 && miss<3 && distance<.001 && brightness<.001)
}
