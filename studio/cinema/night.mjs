// The night: broken hull, ice and every rigid motion of the sinking, from the ship's own simulation.
import { build } from 'esbuild'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
const out = process.argv[2] + '/geo/'
const models = JSON.parse(readFileSync('src/models.json', 'utf8'))
globalThis.location ??= { href: 'http://localhost/', pathname: '/' }
globalThis.fetch = async u => new Response(readFileSync('dist/' + String(u).split('?')[0].replace(/^.*?dist\//, '')))
const { outputFiles } = await build({ stdin: { contents: `export * as T from 'three'; export {framework} from './show/subframe.js'; export {lights} from './show/scuttles.mjs'; export {survey,berg,inbound,leadIn} from './show/contact.mjs'; export {disaster,midship} from './show/descent.mjs'; export {stacks,stackAt,deckAt} from './show/uptakes.mjs'; export {uptakeFaces} from './show/uptake-geometry.mjs'; export {clearances} from './show/embarked.mjs'; export {sim} from './src/cuts.js'; export {binary,path} from './show/io.js'`, resolveDir: process.cwd() }, bundle: true, define: { __PACKETS__: JSON.stringify(models.chunks), __BELL_VERSIONS__: JSON.stringify(models.hashes) }, write: false, format: 'esm', loader: { '.glsl': 'text', '.frag': 'text', '.vert': 'text' } })
const N = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))
const save = (name, a) => writeFileSync(out + name, Buffer.from(a.buffer, a.byteOffset, a.byteLength))
for (const [i, s] of [[0, -1], [1, 1]]) {
  const g = N.framework({}, s).geometry.attributes
  save(`rib${i}.p`, g.position.array); save(`rib${i}.c`, g.tint.array); save(`rib${i}.k`, g.steel.array)
}
const ice = N.survey(await N.binary(N.path('ice.bin.gz'), true), 1)
save('ice.p', ice.pos); save('ice.f', ice.triangles)
const ports = []
for (const row of N.lights) for (const s of [-1, 1]) { const [x, y, z, u, v, w, r, t, b] = row.map(q => q * 1e-5); ports.push(x, y * s, z, u, v * s, w, r, t * s, b) }
save('ports.p', new Float32Array(ports))
const faces = JSON.parse(readFileSync(out + 'range.json')).groups.reduce((n, g) => Math.max(n, g.offset + g.count), 0) / 3
writeFileSync(out + 'night.json', JSON.stringify({ midship: N.midship, uptakes: N.uptakeFaces[faces], clear: N.clearances[faces] || [], faces, bergs: 0, w: ice.w, h: ice.h }))
// 60 poses a second from 146.22: bow, stern, four funnels, ice.
const from = 146.22, to = 256, rate = 60, n = Math.round((to - from) * rate) + 1, m = new Float32Array(n * 7 * 16), info = new Float32Array(n * 6)
for (let i = 0; i < n; i++) {
  const t = Math.min(255.999, from + i / rate), q = N.sim(t), pre = q < 0, at = q + N.leadIn, o = pre ? N.inbound(at) : N.disaster(q), rad = Math.PI / 180
  const deck = [o.bow, o.stern].map(([x, z, a]) => new N.T.Matrix4().makeRotationY(-a * rad).multiply(new N.T.Matrix4().makeRotationX((o.bank || 0) * rad)).setPosition(x, 0, z))
  const berg = new N.T.Matrix4(); if (pre) berg.setPosition(...N.berg(at)); else berg.setPosition(-600, 60, 0)
  const all = [...deck, ...N.stacks.map(s => N.stackAt(s, t, deck[s.part], N.sim)), berg]
  all.forEach((x, j) => m.set(x.elements, (i * 7 + j) * 16)); info.set([q, o.depth, o.release, ...o.look], i * 6)
}
save('night.m', m); save('night.i', info); console.log('faces', faces, 'poses', n, 'ports', ports.length / 9, 'ice', ice.triangles.length / 3)
