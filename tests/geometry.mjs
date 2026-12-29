import { createHash } from 'node:crypto'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import * as zlib from 'node:zlib'
import { decompress } from '../show/vendor/fzstd.mjs'
import { build } from 'esbuild'
import { fairing, gridWidth, gridHeight } from '../show/plating.mjs'
import { disaster, fracture, joint, opening, touchdown } from '../show/descent.mjs'

// Both meshes share one material-space hinge between uptakes 3 and 4.
// Inspect every native sample from first loading to contact with the bed.
assert.equal(fracture, 28)
for (let i = 0; i <= 60 * touchdown; i++) {
  const t = i / 60
  const { bow, stern } = disaster(t)
  const [x, z] = joint(bow)
  const [u, v] = joint(stern)
  assert(Math.hypot(x - u, z - v) < 1e-6, 'keel disconnected at ' + t)
  if (t < opening) assert.deepEqual(bow, stern)
}
assert(Math.abs(disaster(36).bow[2] - disaster(36).stern[2]) > 30)
assert(disaster(touchdown + 5).release > 0)
const shells = new Set()
function surveyHull(name, verts, faces) {
  const patch = fairing({ verts, faces })
  const count = patch.verts.byteLength / 24
  assert(count > verts.byteLength / 24 && Number.isInteger(count))
  assert.equal(patch.survey.length, gridWidth * gridHeight)
  // Every sample along the actual rubbing strake can be addressed on
  // both mobile and full LODs, without a zero-width gap at the seams.
  for (let z = -8; z <= 2; z += .25) {
    for (let x = -125; x <= -37; x += .25) {
      const d = patch.survey[4 * ((z + 10) * gridWidth + x + 129)]
      assert(d > .03 && d < 15, name + ' missing shell ' + [x, z, d])
    }
  }
  let triangles = 0
  for (const [source, patchFaces] of patch.refined) {
    assert(source % 3 === 0 && source + 2 < faces.length)
    assert(patchFaces.length % 3 === 0)
    assert(patchFaces.every((id) => Number.isInteger(id) && id >= 0 && id < count))
    triangles += patchFaces.length / 3
  }
  assert(triangles > 30000 && triangles < 120000)
  shells.add(name)
  console.log(name, triangles, 'contact triangles at the starboard bow')
}
const { chunks, hashes, zstd } = JSON.parse(fs.readFileSync('src/models.json'))
const meta = await build({
  stdin: {
    contents: "export {decode} from './show/yard.js';export {binary,decoded} from './show/io.js'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
  loader: { '.glsl': 'text', '.frag': 'text', '.vert': 'text' },
  define: { __BELL_VERSIONS__: JSON.stringify(hashes), __PACKETS__: JSON.stringify(chunks) },
})
const { binary, decoded, decode } = await import(
  'data:text/javascript;base64,' + Buffer.from(meta.outputFiles[0].contents).toString('base64')
)
const DS = global.DecompressionStream
new Response('a')
// Node's own fetch compiles its HTTP parser on first use. Let that finish
// before hiding WebAssembly from the player.
await new Promise((done) => setTimeout(done, 60))
global.WebAssembly = undefined
const root = process.argv[2] || 'dist'
let retry = 0,
  attempts = 0,
  vertices = 0,
  triangles = 0
global.fetch = async (url, opts) => {
  url = url.split('?')[0]
  assert.match(url, /^mesh\/[\da-f]+\.bin$/)
  if (opts.cache === 'reload') retry++
  const b = fs.readFileSync(root + '/' + url)
  assert(b.length <= 1800004)
  if (!attempts++) return new Response(b.subarray(0, 11))
  if (attempts === 3) {
    b[b.length - 1] ^= 1
    return new Response(b)
  }
  return new Response(b)
}
for (const ds of [undefined, DS]) {
  global.DecompressionStream = ds
  for (const key of Object.keys(chunks)) {
    const data = await binary(key + '?v=' + hashes[key], true)
    const packed = Buffer.concat(
      chunks[key].map(([name, size]) => {
        const bytes = fs.readFileSync(root + '/' + name)
        assert.equal(bytes.length, size)
        assert.equal(
          'mesh/' + createHash('sha256').update(bytes).digest('hex').slice(0, 24) + '.bin',
          name
        )
        return bytes.subarray(4)
      })
    )
    assert.equal(createHash('sha256').update(packed).digest('hex').slice(0, 12), hashes[key])
    // zstdDecompressSync was added after the minimum supported Node 22.14.
    const original = zstd[key]
      ? zlib.zstdDecompressSync?.(packed) ?? decompress(new Uint8Array(packed))
      : zlib.gunzipSync(packed)
    assert.equal(Buffer.compare(Buffer.from(data), original), 0, key)
    if (zstd[key]) assert.equal(original.length, zstd[key])
    if (!ds && key.endsWith('.geo.gz')) {
      const { info, verts, faces } = await decode(key.split('/').pop().split('.')[0])
      assert.equal(verts.length, 24 * info.vertices)
      assert.equal(faces.length, info.indices)
      if (/\/(range|offing)\.geo\.gz$/.test(key)) surveyHull(key, verts, faces)
      vertices += info.vertices
      triangles += info.indices / 3
      assert(!faces.some((v) => v >= info.vertices), key + ' out-of-range face')
      const floats = new Float32Array(verts.buffer)
      for (let v = 0; v < info.vertices; v++) {
        const idx = v * 6
        assert(
          Number.isFinite(floats[idx] + floats[idx + 1] + floats[idx + 2]),
          key + ' invalid position'
        )
      }
    }
  }
  console.log('matches', Object.keys(chunks).length, ds ? 'native' : 'JS')
}
assert.equal(shells.size, 2)
assert.equal(retry, 2)
console.log('Decoded', vertices, 'vertices and', triangles, 'triangles across all geometry packs')
let loaded = 0
global.Image = class {
  set src(s) {
    this.width = 120
    this.height = 80
    queueMicrotask(() => (loaded++ ? this.onload() : this.onerror()))
  }
}
assert.equal((await decoded('test.webp')).height, 80)
assert.equal(loaded, 2)
console.log(
  'requests',
  attempts,
  'truncated and same-size corrupt packets recovered and image retry passed'
)
