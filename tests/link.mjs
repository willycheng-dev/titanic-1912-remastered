import assert from 'node:assert/strict'
import {batch} from '../show/compile.js'
// Exercise contention and the failed-link path independently of whether
// this machine exposes the optional browser extension.
assert.equal(batch({getExtension:()=>null}),null)
assert.equal(batch({getExtension:()=>({})}),null)
let flushed=0,done=0,polled=0
const calls=[]
const g={
 getExtension: name=>name==='KHR_parallel_shader_compile'?{COMPLETION_STATUS_KHR:0x91b1}:null,
 flush: ()=>flushed++,
 isContextLost: ()=>false,
 getProgramParameter: (p,k)=>{
   assert.equal(k,0x91b1)
   polled++
   return p<=done
 }
}
const q=batch(g)
for(let i=1;i<=5;i++)q.enqueue(i,()=>calls.push(i))
const a=q.ready()
assert.equal(a,q.ready())
assert.equal(polled,1)
assert.deepEqual(calls,[])
done=5
await a
assert.deepEqual(calls,[1,2,3,4,5])
assert.equal(flushed,1)
assert.equal(polled,6)
assert.throws(()=>q.enqueue(6,()=>{}))
const err=batch(g)
let cleaned=0
for(let i=0;i<4;i++)err.enqueue(i,()=>{cleaned++;if(i===2)throw Error('link failure')})
await assert.rejects(err.ready(),/link failure/)
assert.equal(cleaned,4)
console.log('PASS shared shader readiness, optional synchronous fallback, deferred checks and error cleanup')
