import assert from 'node:assert/strict'
import { hullLevel, mobilePlateBudget, negative } from '../show/negative.mjs'
const memory = mobilePlateBudget({})
assert.equal(memory, 52)
for (const limits of [{software:true}, {hi:true}, {conserve:true}, {memory:2}])
  assert.equal(mobilePlateBudget(limits),0)
let count=0
for (const budget of [memory, mobilePlateBudget({memory:8})])
  for (const float of [false,true])
    for (const a of [[],[4],[4,2],[2]])
      for (const b of [[],[2],[4,2],[4]])
        for (const [w,h] of [[584,260],[930,1755],[1160,960],[1079,1299],[1760,891],[1024,650],[1750,1000]]) {
          const p=negative(w,h,budget,float,a,b)
          assert(p && p.bytes>0 && p.bytes<=budget*1024**2)
          assert(p.samples===0 || (p.hdr?b:a).includes(p.samples))
          assert(!p.hdr || float)
          assert.deepEqual(p,negative(h,w,budget,float,a,b))
          count++
        }
assert.equal(negative(2600,3300,52,true,[4],[2]),null)
const full=negative(880,450,52,true,[4],[4])
assert(full.hdr && full.samples===4)
assert.equal(negative(1750,950,52,true,[4,2],[4]).samples,2)
assert.deepEqual(negative(1404,816,0,true,[4,2],[2]),{hdr:true,samples:2,stride:2})
assert.deepEqual(negative(2900,1432,0,false,[4],[]),{hdr:false,samples:0,stride:2})
console.log('PASS',count,'mobile viewport, sample coverage and attachment budget cases')

const profile = caps => [0,1,2,3,4,27,28].map(k => hullLevel(k, caps))
assert.deepEqual(profile({hi:true}),[2,2,2,2,2,2,2])
assert.deepEqual(profile({hi:false}),[1,2,2,2,2,1,1])
for (const c of [{memory:2},{connection:{effectiveType:'3g'}},{connection:{downlink:1.1}}])
  assert.deepEqual(profile(c),[0,1,1,1,1,0,0])
for (const c of [{software:true},{connection:{saveData:true}}])
  assert.deepEqual(profile(c),[0,0,1,1,1,0,0])
console.log('PASS hull selection on 7 exterior stages, desktop, mobile, software, memory and connection tiers')

import { nightStock } from '../show/negative.mjs'
let nightCases=0
for(const memory of [1,2,4,6,8,undefined])
  for(const quality of [true,false])
    for(const hdr of [true,false])
      for(const saveData of [true,false])
        for(const slow of [false,true])
          for(const aa of [[4],[2],[2,4],[]]) {
            const n=nightStock({quality,hdr,memory,saveData})
            for(const [w,h] of [[390,844],[1260,820],[768,1080],[2361,973],[512,1406],[2940,1702],[4032,8000]]) {
              const d=Math.min(2.2,Math.sqrt(n.pixels/(w*h))) * (slow ? .86 : 1)
              const x=Math.floor(w*d),y=Math.floor(h*d)
              const p=n.plan(x,y,aa,slow)
              assert(p.bytes<=n.budget)
              assert(p.samples===0 || (!slow && aa.includes(p.samples)))
              assert.deepEqual(p,n.plan(y,x,aa,slow))
              let touched=x*y*((hdr?12:8)*(p.samples+1)+4)
              touched+=Math.round(n.steam*x)*Math.round(n.steam*y)*4
              touched+=Math.floor(x/2)*Math.floor(y/2)*8
              for(let i=1;i<5;i++)touched+=(x>>i)*(y>>i)*(hdr?8:4)
              assert(touched<=p.bytes)
              nightCases++
            }
          }
assert.equal(nightStock({hdr:true,quality:true}).plan(1920,816,[4,2],false).samples,4)
assert.equal(nightStock({hdr:true,memory:4}).plan(852,362,[4],false).samples,4)
assert.equal(nightStock({hdr:true,memory:4}).plan(1230,2200,[4],false).samples,0)
console.log('PASS',nightCases,'night plate, depth, glow, reflection & volumetric allocation paths')
