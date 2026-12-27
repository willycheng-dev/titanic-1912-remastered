import {strict as assert} from 'node:assert'
import {Seas} from '../show/spectral.js'
// Reconstruct the six channels of each time-slice as on the GPU.
// Check for clock discontinuities and avoid recomputing on orbit.
const ocean = new Seas()
const cache = []
function capture(t, count){
  let uploads = 0
  const {dirty,tween} = ocean.refresh(t,(i,b)=>{
    cache[i]=b.slice()
    uploads++
  })
  assert.equal(dirty,count>0)
  assert.equal(uploads,count)
  assert(tween>=0&&tween<=1 && cache[0].length===49152 && cache[1].length===49152)
  const data = new Float32Array(cache[0].length)
  for(let k=0;k<data.length;k++)data[k]=cache[0][k]+tween*(cache[1][k]-cache[0][k])
  return data
}
function delta(a,b){
  let d=0
  for(let i=0;i<a.length;i++)d+=Math.abs(a[i]-b[i])
  return d/a.length
}
const first=capture(8.36,2)
assert.equal(delta(first,capture(8.36,0)),0)
const before=capture(8.375-1e-6,0)
const after=capture(8.375+1e-6,1)
assert(delta(before,after)<.001)
assert(delta(first,capture(8.62,2))>4)
assert(delta(first,capture(-16.85,2))>6)
assert.equal(delta(first,capture(8.36,2)),0)
const desired=[.448,.178,.031]
for(let j=0;j<3;j++){
  let mean=0,energy=0,clip=0
  for(let i=0;i<4096;i++){
    const k=j*16384+4*i
    const z=(first[k+2]-128)*4.5*desired[j]/127
    mean+=z;energy+=z*z
    if(first[k]<2||first[k]>254||first[k+1]<2||first[k+1]>254)clip++
  }
  assert(Math.abs(mean/4096)<.003)
  const ratio=Math.sqrt(energy/4096)/desired[j]
  assert(ratio>.78&&ratio<1.2)
  assert(clip<172)
}
console.log('PASS • spectrum, amplitude, bidirectional time, orbit reuse, wrap continuity')
