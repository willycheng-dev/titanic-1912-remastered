import assert from 'node:assert/strict'
import fs from 'node:fs'
import { sendSignal } from '../show/signals.mjs'
const sample = t => {
  const points = [], heads = new Map()
  let origin
  sendSignal(t,{set: (...values) => (origin=values)},(x,y,z,r,R,G,B,index) => {
    const point=[x,y,z,r,R,G,B]
    assert(point.every(Number.isFinite))
    assert(r>0 && R>=0 && G>=0 && B>=0)
    points.push(point)
    if (index>=0) heads.set(index,point.slice(0,3))
  })
  assert(points.length<=768)
  return {origin,points,heads}
}
const frames = Array.from({length:265},(_,i)=>sample(163.22+i/24))
assert(!frames[0].points.length && !frames.at(-1).points.length)
assert(sample(167.70).origin[3] > 1.8)
assert(sample(168.17).heads.size === 106)
assert(sample(170.83).heads.size === 0)
for (let i=264;i>=0;i--) assert.deepEqual(sample(163.22+i/24),frames[i])
console.log('White signal, forwards and backwards. Peak batch', Math.max(...frames.map(f=>f.points.length)))
if (process.argv[2]?.endsWith('.jsonl')) {
  let distance=0, brightness=0, count=0
  for (const line of fs.readFileSync(process.argv[2],'utf8').trim().split('\n')) {
    const [time,reference,...stars] = JSON.parse(line)
    const {origin, heads}=sample(time)
    const xyz=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
    distance=Math.max(distance,xyz(origin,reference))
    brightness=Math.max(brightness,Math.abs(origin[3]-reference[3]))
    for(const [id,...p] of stars) {
      assert(heads.has(id))
      distance=Math.max(distance,xyz(heads.get(id),p))
      count++
    }
    assert.equal(stars.length,heads.size)
  }
  console.log('White star positions verified',count,'max error',distance,'m, intensity',brightness)
  assert(count>5500 && distance<.001 && brightness<.0005)
}
