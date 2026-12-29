import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const sourceCode = (await build({
  entryPoints:['src/picture.js'],bundle:true,write:false,format:'esm',
})).outputFiles[0].contents
const { feature, length, ocean, roll, runtime, cut, source, moment, toFilm, neighbor } =
  await import('data:text/javascript;base64,' + Buffer.from(sourceCode).toString('base64'))
const close = (a,b,tolerance=.000001) => assert(Math.abs(a-b)<tolerance, [a,b])
const legacyWorld = JSON.parse(readFileSync('tests/timeline.json'))
const expected = JSON.parse(readFileSync('tests/feature.json'))
assert.equal(length,168)
assert.equal(ocean,58.22)
assert.equal(roll(true).length,44)
assert.equal(roll(false).length,30)
assert.equal(runtime(true),256)
assert.equal(runtime(false),168)
assert.equal(source(ocean),146.22)
assert.equal(source(168),256)
for (let i=0;i<expected.length;i++) {
 const [id,a,b,name] = expected[i], entry = feature[i]
 assert.equal(entry.name,name)
 assert.equal(entry.id,id)
 assert.equal(cut(a).id,id)
 assert.equal(cut(b-.0001).id,id)
 assert.equal(neighbor(a,false,1),expected[Math.min(expected.length-1,i+1)][1])
 assert.equal(neighbor(a,false,-1),expected[Math.max(0,i-1)][1])
 if (i) close(a,feature[i-1].end)
 for (let t=a;t<b-.00001;t+=1/48) {
   const u=source(t)
   assert.equal(cut(u,true).id,id)
   close(toFilm(u),t,1/22000)
   if(t>=ocean) {
      const [from,to]=legacyWorld[id]
      close(u,from+(to-from)*(t-a)/(b-a))
   }
 }
}
for (const s of roll(true)) {
 for (const point of [s.start,s.end-.01]) {
    const jump=toFilm(point)
    assert(jump>=0 && jump<=length)
    if(feature.find(k=>k.id===s.id))assert.equal(cut(jump).id,s.id)
 }
}
for (const [at,world] of [[1583/24,151.22],[2243/24,163.22],[128,179.22],[142.73460145,197.1],[3858/24,239]]) {
  close(source(at),world)
  close(toFilm(world),at)
  assert(Number.isFinite(moment(at)))
}
console.log('30 edited chapters, 44 separate live viewpoints, 48 Hz round trips and encounter cues pass.')
