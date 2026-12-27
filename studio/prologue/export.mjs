// Unpacks the ship from the model packs already in dist/, plus the camera of
// the first film frame, into the plain binary file that draw.cpp reads.
import { build } from 'esbuild'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const out = resolve(process.argv[2])
process.chdir(fileURLToPath(new URL('../../', import.meta.url)))
const models = JSON.parse(readFileSync('src/models.json', 'utf8'))
const { outputFiles } = await build({
  stdin: {
    contents: `export { decode } from './show/yard.js'
      export { shots, shotPose } from './src/cuts.js'
      export { source } from './src/picture.js'
      export { oceanLens } from './show/meridian.js'`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
  loader: { '.glsl': 'text', '.frag': 'text', '.vert': 'text' },
  define: { __BELL_VERSIONS__: JSON.stringify(models.hashes), __PACKETS__: JSON.stringify(models.chunks) },
})
globalThis.location = { search: '' }
globalThis.fetch = async (url) => new Response(readFileSync('dist/' + url.split('?')[0]))
const kit = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
const { verts, faces, info } = await kit.decode('range')
const view = new DataView(verts.buffer, verts.byteOffset, verts.byteLength)
const count = info.vertices
const points = new Float32Array(count * 3)
for (let i = 0; i < count; i++)
  for (let k = 0; k < 3; k++) points[i * 3 + k] = view.getFloat32(i * 24 + k * 4, true)
const ropes = new Float32Array(info.ropes ?? [])
const triangles = info.groups.filter((g) => !g.glass && !g.copies).flatMap((g) => [g.offset, g.count])
const aspect = 1920 / 816, t = kit.source(0), shot = kit.shots[0]
const pose = kit.oceanLens(shot, t, aspect, kit.shotPose(shot, t, aspect))
const camera = new Float32Array([...pose.pos, ...pose.at, pose.fov])
const head = new Uint32Array([count, faces.length, ropes.length / 11, triangles.length / 2])
writeFileSync(out, Buffer.concat([head, camera, new Uint32Array(triangles), points, faces, ropes].map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength))))
console.log({ vertices: count, triangles: faces.length / 3, ropes: ropes.length / 11, groups: info.groups.length, copies: info.groups.filter(g=>g.copies).length, camera: [...camera], level: pose.level, min: info.min, max: info.max })
