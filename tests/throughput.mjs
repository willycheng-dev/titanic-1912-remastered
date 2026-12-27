// Deterministic delivery test. The clock advances with the simulation, including
// fetch deadlines, retries, append operations and demand hints. The independent
// release test verifies the real payloads. Here the wire cost comes from their
// exact byte counts and the size of each frame group in the actual manifests.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { resolve } from 'node:path'
import vm from 'node:vm'
import { build } from 'esbuild'
const root = resolve(process.argv[2] || 'dist')
const tape = (name) => JSON.parse(fs.readFileSync(resolve(root, name)))
const app = (await build({
  entryPoints: ['src/reel.js'], format: 'iife', globalName: 'reel',
  write: false, bundle: true, target: 'es2020',
})).outputFiles[0].text
const profiles = [
  { m: 'ordinary', q: 'sd', mbps: 3.5, rtt: 140, at: 58.22, drop: true },
  { m: 'managed', q: 'hd', mbps: 7.5, rtt: 135, at: 58.22, drop: true },
  { m: 'managed', q: 'sd', mbps: 3.6, rtt: 155, at: 0, drop: true },
  { m: 'managed', q: 'hd', mbps: 7.5, rtt: 135, at: 0, drop: true },
  { m: 'ordinary', q: 'hd', mbps: 6.7, rtt: 160, at: 0, drop: true },
  { m: 'ordinary', q: 'sd', mbps: 3.5, rtt: 180, at: 0, drop: true },
  { m: 'managed', q: 'hd', mbps: 7.5, rtt: 135, at: 66.77, drop: true },
  { m: 'quiet', q: 'hd', mbps: 7.8, rtt: 120, at: 109.10, drop: true },
  { m: 'quiet', q: 'sd', mbps: 4.0, rtt: 125, at: 159.95, drop: false },
  { m: 'managed', q: 'hd', mbps: 2, rtt: 110, at: 0, fallback: true },
]
async function exercise(p) {
  const spec = tape(p.q === 'hd' ? 'finale.json' : 'film.json')
  if (p.fallback) {
    // A cold group takes at least its playback duration to arrive. Scale
    // this one test to the sample rate of low-resolution development reels.
    const units = spec.parts.slice(0,8).reduce((s,x)=>s+x[2]+4,0)
    p = { ...p, mbps:Math.min(p.mbps,units*8/1e6/7.5) }
  }
  const outages = new Set([37,143,203].filter(t=>t>=p.at))
  const index = new Map(spec.parts.map((entry,i) => [entry[1],i]))
  const timers = new Map()
  const jobs = new Set()
  const failures = []
  let now = 0, ready = -1, pending = 0, minAhead = 168, misses = 0
  let src, begin = -1, end = -1, first = null, last = null, done = false
  let attempted = false, startBytes = 0, fetched = 0, maxJobs = 0, blackout = 0
  const schedule = (fn,ms) => {
    const key = ++pending
    timers.set(key,{time:now+ms, fn})
    return key
  }
  const wire = (url,{signal}) => new Promise((resolve,reject) => {
    const key = url.split('?')[0]
    const i = index.get(key)
    assert.notEqual(i, undefined, key)
    const len = spec.parts[i][2] + 4
    const job = { i, len, left:len, sent:0, start:now+p.rtt+(i*19)%67 }
    jobs.add(job)
    maxJobs = Math.max(maxJobs,jobs.size)
    const headers = schedule(() => {
      const reader = { read() {
        if (signal.aborted) return Promise.reject(new Error('timeout'))
        if (job.finished) return Promise.resolve({done:true})
        return new Promise((ok,fail)=>{job.read=ok;job.fail=fail})
      } }
      resolve({ ok:true, body:{getReader:()=>reader} })
    }, job.start-now)
    signal.addEventListener('abort', () => {
      if (jobs.delete(job)) {
        timers.delete(headers)
        const error = new Error('timeout')
        reject(error)
        job.fail?.(error)
      }
    },{once:true})
  })
  class Chunk {
    constructor([data]) { this.number = new DataView(data.buffer,data.byteOffset).getUint32(0) }
    async arrayBuffer() { return this.number }
  }
  class Source extends EventTarget {
    static isTypeSupported() { return true }
    readyState = 'open'
    streaming = false
    addSourceBuffer() {
      const sb = new EventTarget()
      const updated = () => sb.dispatchEvent(new Event('updateend'))
      sb.remove = (_,t) => schedule(() => { begin=t; updated() },10)
      sb.appendBuffer = (id) => schedule(() => {
        if (id>0) {
          assert(last === null || id===last+1)
          first ??= id
          last = id
          if (begin < 0) begin = spec.parts[id][0]
          end = spec.parts[id+1]?.[0] ?? 168
        }
        updated()
      },20)
      return sb
    }
    endOfStream() { this.readyState='ended'; done=true }
  }
  const el = Object.assign(new EventTarget(),{
    paused:true, currentTime:0, style:{}, buffered:{ length:1, start:()=>begin, end:()=>end },
    setAttribute(){}, removeAttribute(n){if(n==='src')this.src=null}, hasAttribute:()=>false,
    pause(){this.paused=true}, play(){this.paused=false;return Promise.resolve()},
    load(){if(this.src)schedule(()=>src.dispatchEvent(new Event('sourceopen')),40)},
  })
  const events = {
    ready() {
      assert.equal(ready,-1)
      assert(begin <= p.at && end>p.at && el.currentTime===p.at)
      ready = now
      startBytes = fetched
    },
    error(e){ failures.push(e) }, progress(){}, blocked(){assert.fail('blocked')},
    recover(){failures.push({recovery:true})},
  }
  const act = vm.runInNewContext(app + '\nreel.projector',{
    window: p.m==='ordinary' ? {MediaSource:Source} : {ManagedMediaSource:Source},
    document:{documentElement:{lang:'en'},hidden:false},
    URL: {createObjectURL(ms){src=ms;return 'blob:sim'},revokeObjectURL(){}},
    performance:{now:()=>now}, Blob:Chunk, fetch:wire, AbortController,
    setTimeout:schedule, clearTimeout:id=>timers.delete(id),
  })(el, events, spec)
  const dt = 20
  const opening = act.open(p.at,true,1)
  for (now=0; now<300000; now+=dt) {
    // Let promises from the last virtual tick settle. No wall-clock sleeps.
    await new Promise(resolve=>setImmediate(resolve))
    if (failures.length) break
    for (const [id,timer] of timers) if(timer.time<=now && timers.delete(id)) timer.fn()
    const active = [...jobs].filter(j=>j.start<=now && j.read)
    const time = el.currentTime
    // A short zero-throughput interval during descent plus two earlier ones.
    if (ready>=0) for (const at of outages) if (time>=at) {
      outages.delete(at)
      blackout=now+1900
    }
    if (now>=blackout) for (const job of active) {
      job.left -= (p.mbps*125*dt)/active.length
      const amount = Math.min(job.len, Math.floor(job.len-job.left)) - job.sent
      if (amount<8 && !job.sent) continue
      const broken = !job.sent && p.drop && !attempted && job.i>=(first??1)+12
      if (broken) attempted=true
      const value = new Uint8Array(broken ? 8 : amount)
      // The first word after the four-byte transfer marker lets the simulated
      // media source trace append order without decoding 4,032 frames again.
      if (!job.sent) {
        const d = new DataView(value.buffer)
        d.setUint32(0,0x524d5338)
        d.setUint32(4,job.i)
      }
      job.sent += value.length
      fetched += value.length
      if (broken || job.sent===job.len) {
        job.finished=true
        jobs.delete(job)
      }
      job.read({done:false,value})
      job.read=null
    }
    if (ready<0) continue
    if (p.m==='managed' && !done) {
      const next = src.streaming ? end-time<15 : end-time<5
      if (next!==src.streaming) {
        src.streaming=next
        src.dispatchEvent(new Event(next?'startstreaming':'endstreaming'))
      }
    }
    if (time>=168-1e-6) break
    if (end+1e-7 < Math.min(time+dt/1000,168)) misses++
    if (!done) minAhead=Math.min(minAhead,end-time)
    el.currentTime = Math.min(168,end,time+dt/1000)
    act.read(now)
  }
  if (p.fallback) {
    assert.equal(failures.length,1)
    assert.equal(failures[0].bandwidth,true)
    assert.equal(ready,-1)
  } else {
    assert.deepEqual(failures,[])
    assert.equal(misses,0,JSON.stringify({p,misses,minAhead,now,first,last,ready}))
    assert(el.currentTime>spec.duration-1e-4 && done && last===spec.parts.length-1)
    if(p.drop)assert(attempted)
  }
  await opening
  act.stop()
  return {...p, startMs:ready,startBytes, minAhead:minAhead===168?null:+minAhead.toFixed(3),
          misses,maxJobs,first,last}
}
for (const p of profiles) console.log(JSON.stringify(await exercise(p)))
