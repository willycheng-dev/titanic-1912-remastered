import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { build } from 'esbuild'
import {Matrix4,Vector3} from 'three'
const { outputFiles }=await build({
  bundle:true,write:false,minify:true,platform:'browser',format:'esm',
  loader:{'.glsl':'text','.frag':'text','.vert':'text'},
  entryPoints:['show/grade.js'],
  define:{__BELL_VERSIONS__:'{}',__PACKETS__:'{}'}
})
globalThis.location={search:''}
const { Grade }=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
const calls=[]
const g={
  FRAMEBUFFER:'combined',READ_FRAMEBUFFER:'read',DRAW_FRAMEBUFFER:'draw',
  DEPTH_ATTACHMENT:'D',TEXTURE_2D:'2D',DEPTH_BUFFER_BIT:256,NEAREST:97,
  bindFramebuffer(...args){calls.push(['bind',...args])},
  framebufferTexture2D(...args){calls.push(['attach',...args])},
  blitFramebuffer(...args){calls.push(['blit',...args])}
}
const m={depth:71,disc:72,w:912,h:411}
const view=Object.assign(Object.create(Grade.prototype),{g,main:m,active:null})
assert.equal(view.exposeDepth(),null)
assert.equal(calls.length,0)
view.active=m
assert.equal(view.exposeDepth(),71)
view.restoreDepth()
assert.deepEqual(calls.splice(0),[
  ['attach','combined','D','2D',null,0],
  ['attach','combined','D','2D',71,0]
])
view.active={disc:81}
assert.equal(view.exposeDepth(),71)
view.restoreDepth()
assert.deepEqual(calls.splice(0),[
  ['bind','read',81],['bind','draw',72],
  ['blit',0,0,912,411,0,0,912,411,256,97],
  ['bind','combined',81]
])
// The projection is the same in a shifted lens. Check the near hemisphere
// against a full perspective matrix and integrate the kernel independently.
const source=readFileSync('show/chine.frag','utf8')
assert(source.includes('oceanStop') && source.includes('.5+x*(.75-.25*x*x)'))
let n=0
for(const near of [.009,.014,.083,.319,.48]){
 const far=4240, m=new Matrix4().makePerspective(-.4,.4,.14,-.18,near,far)
 for(let j=0;j<200;j++){
  const center=near*(far/near)**(j/200)
  const front=Math.max(near,center-(.01+j%81*.133))
  const p=new Vector3(0,0,-front).applyMatrix4(m)
  const d=(1-near/front)/(1-near/far)
  assert(Math.abs((p.z+1)/2-d)<1e-11)
  const distance=near/((1-d)+near*d/far)
  assert(Math.abs(distance-front)<2e-6)
  n++
 }
}
for(let i=0;i<=120;i++){
 const x=i/60-1,h=(x+1)/128
 let area=0
 for(let j=0;j<128;j++)area+=h*(1-(-1+h*(j+.5))**2)*.75
 assert(Math.abs(area-(.5+x*(.75-.25*x*x)))<.000034)
}
console.log('PASS 1x and MSAA depth bindings,',n,'spray projections and 121 optical chord integrals')
