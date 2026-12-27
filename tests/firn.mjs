import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {layers} from '../show/firn.mjs'
import {berg, lens, envelope} from '../show/contact.mjs'
import {launch,trajectory} from '../show/blowback.mjs'

const manifest=JSON.parse(readFileSync(new URL('../src/models.json',import.meta.url)))
const packed=Buffer.concat(manifest.chunks['bell/firn.gz'].map(([name,size])=>{
  const f=readFileSync(resolve(process.argv[2]||'dist',name))
  assert.equal(f.length,size)
  assert.equal(f.subarray(0,4).toString('ascii'),'RMS5')
  return f.subarray(4)
}))
const bytes=Uint8Array.from(gunzipSync(packed))
const {width,rows,stride,rgba}=layers(bytes.buffer)
assert(stride>0&&width*stride===1088)
assert.equal(rgba.byteLength,8*rows*width)
for(const bad of [null,new ArrayBuffer(0),new ArrayBuffer(12),bytes.buffer.slice(0,-1),bytes.slice(1).buffer]){
  const x=layers(bad)
  assert(x.stride===0&&x.rgba.length===8)
}
const round=n=>Math.round(n*1e8)/1e8
function address(vertex,step){
  const sp=1088/step
  const x=vertex%sp*step
  const y=(Math.floor(vertex/sp)-32)*step+32
  return [round((x/stride+.5)/width),round((y/stride+.5)/(rows*2))]
}
for(let y=32;y<403;y+=2)for(let x=0;x<1088;x+=2){
  const [s,t]=address(y*1088+x,1)
  const [i,j]=address((32+(y-32)/2)*544+x/2,2)
  assert(s===i&&t===j&&t>0&&t<.5)
}
let e=0
for(let f=0;f<2.72*120;f++){
  const t=8.28+f/120,u=(t-8.28)/2.72,a=.7*u+.3*u*u*(3-2*u)
  const pos=[berg(t)[0]+34-3*a,16.23+.56*a,3.12+3.62*a]
  for(const ar of [.37,.492,1,1.33,16/9,40/17]){
    for(const [turn,tilt,mult] of [[0,0,1],[-2.1,1.35,1.9],[2.9,-1.37,.36]]){
      const {target,d,yaw,pitch,field}=lens(t,ar,turn,tilt,mult)
      const q=d*Math.cos(pitch)
      const view=[target[0]+q*Math.sin(yaw),target[1]+q*Math.cos(yaw),target[2]+d*Math.sin(pitch)]
      assert(field>11&&field<=121)
      e=Math.max(e,Math.hypot(...pos.map((x,i)=>x-view[i])))
    }
  }
}
assert(e<1e-9)
let count=0
for(const desktop of [false,true]){
  const saved=[]
  launch(desktop,(id,p,v,r)=>{
    assert.equal(id,saved.length)
    assert([...p,...v,...r].every(Number.isFinite))
    assert(p[3]>5.49&&p[3]<13.18&&p[2]>0)
    assert(Math.abs(p[0]+134.55-envelope(p[3])[1])<24)
    const position=trajectory(p,v,r,p[3])
    assert.deepEqual(position,p.slice(0,3))
    const [x,y,z]=trajectory(p,v,r,p[3]+3.14)
    assert(z<.05&&x>p[0]&&Math.abs(y-p[1])<17)
    count++
    saved.push(trajectory(p,v,r,p[3]+.27))
  })
  launch(desktop,(id,p,v,r)=>assert.deepEqual(trajectory(p,v,r,p[3]+.27),saved[id]))
}
console.log('PASS ice survey, two resolutions, fallback, waterline pivots and deterministic spray',width,rows,'samples per layer, launched',count,'eye error (m)',e)
