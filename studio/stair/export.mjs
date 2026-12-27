// Writes the staircase mesh, lamps and the shot's camera, frame by frame:
//   node studio/stair/export.mjs <work folder>
import { build } from 'esbuild'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const out = process.argv[2] + '/'
const models = JSON.parse(readFileSync('src/models.json', 'utf8'))
const { outputFiles } = await build({
  stdin: {
    contents: `export { decode } from './show/yard.js'
      export { shots, shotPose } from './src/cuts.js'
      export { source } from './src/picture.js'`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
  loader: { '.glsl': 'text', '.frag': 'text', '.vert': 'text' },
  define: { __PACKETS__: JSON.stringify(models.chunks), __BELL_VERSIONS__: JSON.stringify(models.hashes) },
})
globalThis.fetch = async (url) => new Response(readFileSync('dist/' + String(url).split('?')[0].replace(/^.*?dist\//, '')))
globalThis.location ??= { href: 'http://localhost/' }
const film = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'))

mkdirSync(out, { recursive: true })
const meta = {}
for (const part of ['stair', 'prom']) {
  const { info, verts, faces } = await film.decode(part)
  writeFileSync(out + part + '.v', verts)
  writeFileSync(out + part + '.f', faces)
  meta[part] = info
}
// Film frames 466 to 577: shot 7, just inside each frame so rounding cannot fall into its neighbour.
meta.camera = Array.from({ length: 112 }, (_, f) => film.shotPose(film.shots[7], film.source((466 + f) / 24 + 0.002), 1920 / 816))
writeFileSync(out + 'meta.json', JSON.stringify(meta))
