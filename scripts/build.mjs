import { build, transform } from 'esbuild'
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import { resolve, join, relative } from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
process.chdir(root)
const dest = resolve(process.argv[2] || 'dist')
const media = resolve(process.argv[3] || 'src')
const read = (file) => readFileSync(file, 'utf8')
const save = (name, body) => {
  const target = join(dest, name)
  if (existsSync(target) && readFileSync(target).equals(Buffer.from(body))) return
  writeFileSync(target + '.tmp', body)
  renameSync(target + '.tmp', target)
}
const version = (name) =>
  createHash('sha256')
    .update(readFileSync(join(dest, name)))
    .digest('hex')
    .slice(0, 12)
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  )
const models = JSON.parse(read('src/models.json'))
const edition = JSON.parse(read(join(media, 'edition.json')))
const film = JSON.parse(read(join(dest, 'film.json')))
for (const [name, expected] of Object.entries(models.hashes)) {
  if (name.endsWith('.webp') && version(name) !== expected) throw Error('Material mismatch: ' + name)
}
const common = {
  absWorkingDir: root,
  bundle: true,
  minify: true,
  write: false,
  metafile: true,
  legalComments: 'inline',
  target: 'es2020',
  format: 'esm',
  loader: { '.glsl': 'text', '.frag': 'text', '.vert': 'text' },
}
const engine = await build({
  ...common,
  entryPoints: ['src/camera.js'],
  define: {
    __PACKETS__: JSON.stringify(models.chunks),
    __BELL_VERSIONS__: JSON.stringify(models.hashes),
  },
})
save('camera.js', engine.outputFiles[0].contents)
const cabinet = await build({
  ...common,
  entryPoints: ['src/cabinet.js'],
  define: {
    __MODELS__: JSON.stringify(
      Object.fromEntries(
        ['telegraph', 'bell', 'key'].map((name) => [
          name,
          `instruments/${name}.glb?v=` + version(`instruments/${name}.glb`),
        ])
      )
    ),
  },
})
save('cabinet.js', cabinet.outputFiles[0].contents)
const app = await build({
  ...common,
  entryPoints: ['src/app.js'],
  define: {
    __CAMERA__: JSON.stringify('./camera.js?v=' + version('camera.js')),
    __CABINET__: JSON.stringify('./cabinet.js?v=' + version('cabinet.js')),
    __FILM__: JSON.stringify(film),
    __HD__: existsSync(join(dest, 'finale.json')) ? read(join(dest, 'finale.json')).trim() : 'null',
    __STILLS__: JSON.stringify(Array.from({ length: 44 }, (_, i) =>
      version('stills/' + String(i).padStart(2, '0') + '.jpg')
    )),
  },
})
save('app.js', app.outputFiles[0].contents)
save(
  'style.css',
  (await transform(read('src/style.css'), { loader: 'css', target: 'es2020', minify: true })).code
)
save('icon.svg', read('src/icon.svg'))
save(
  'credits.txt',
  read('src/credits.txt').replace('{SOUNDTRACK}', () => read(join(media, 'music.txt')).trim())
)
const trailer = existsSync(join(dest, 'films/promo.mp4'))
save('review/night-sky.txt', read('src/night-sky.txt'))
for (const [lang, page] of [
  ['zh-Hant', 'index.html'],
  ['en', 'en.html'],
]) {
  const text = JSON.parse(read('src/copy/' + lang + '.json'))
  const { english, ...base } = edition
  const { about: musicNotes, ...album } = lang === 'en' ? { ...base, ...english } : base
  const fields = { ...text, ...album, musicNotes }
  // The tour and trailer are optional: without films the button is hidden, without the tour the screen shows the trailer alone.
  const toured = existsSync(join(dest, 'films/tour.mp4'))
  if (!toured) Object.assign(fields, { theatre: fields.promoFilm, theatreTime: '01:21' })
  const html = read('src/index.html')
    .replace('id="theatreStart"', (x) => (toured || trailer ? x : x + ' hidden'))
    .replace(/<button data-src="films\/promo[^]*?<\/button>/, (x) => (trailer ? x : ''))
    .replace(/<button data-src="films\/tour[^]*?<\/button>|<a id="master"[^]*?<\/a>/g, (x) => (toured ? x : ''))
    .replace(/{{(\w+)}}/g, (_, key) => {
      if (!(key in fields)) throw Error('Unfilled programme field ' + key)
      return esc(fields[key]).replace('MB_SIZE', Math.ceil(film.size / 1e6))
    })
    .replace(
      /"((?:films\/\w+\.(?:mp4|jpg))|app\.js|style\.css|score\.m4a|icon\.svg|cover\.jpg|prologue\.mp4|vertical\.jpg|credits\.txt|fonts\/serif\.ttf)"/g,
      (_, name) => '"' + name + '?v=' + version(name) + '"'
    )
  save(page, html)
}
save(
  'trailer.html',
  (trailer
    ? read('src/trailer.html')
    : read('src/trailer.html')
        .replace(/<meta property="og:video[^\n]*\n/, '')
        .replace('films/share.jpg', 'cover.jpg')
        .replace(/<video [^]*?<\/video>/, '<p>新版宣傳片製作中</p>')
        .replace(/<a href="films\/promo.mp4"[^]*?<\/a>/, '')
  ).replaceAll('{{site}}', 'https://willycheng-dev.github.io/titanic-1912-remastered/')
)
console.log(
  'Built',
  relative(root, dest),
  edition.name,
  '·',
  film.parts.length - 1,
  'intervals ·',
  Object.keys(models.chunks).length,
  '3D packs'
)
