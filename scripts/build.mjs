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
// VOD movies are a separate download. Keep the homepage independent of HLS.
const present = (name) => existsSync(join(dest, name))
const enable = (film) => ['.m3u8', '-fx.m3u8', '.jpg'].every((suffix) => present('films/' + film + suffix))
const trailer = enable('promo'), toured = enable('tour')
const baseURL = 'https://willycheng-dev.github.io/titanic-1912-remastered/'
const share = present('films/share.jpg') ? 'films/share.jpg' : 'cover.jpg'
const hashed = (name) => present(name) ? name + '?v=' + version(name) : ''
save('hls.js', read('node_modules/hls.js/dist/hls.min.mjs').replace(/\/\/# sourceMappingURL=.*$/, ''))
save('hls-license.txt', read('node_modules/hls.js/LICENSE'))
const cinema = {
  __CINEMA_PLATES__: JSON.stringify(Object.fromEntries(JSON.parse(read('src/tour.json'))
    .flatMap(([, , key]) => key ? [[key, hashed('films/' + key + '.jpg')]] : []))),
  __HLS_BUNDLE__: JSON.stringify('./' + hashed('hls.js')),
  __CINEMA_POSTERS__: JSON.stringify({ tour: hashed('films/tour.jpg'), promo: hashed('films/promo.jpg') }),
  __CINEMA_URLS__: JSON.stringify(Object.fromEntries(['tour', 'promo'].map(k => [k, {
    score: hashed('films/' + k + '.m3u8'), fx: hashed('films/' + k + '-fx.m3u8'),
  }]))),
}
const reel = await build({ ...common, entryPoints: ['src/trailer.js'], define: cinema })
save('trailer.js', reel.outputFiles[0].contents)
const app = await build({
  ...common,
  entryPoints: ['src/app.js'],
  define: {
    ...cinema,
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
const screen = (html) => html.replace('{{screenOptions}}', read('src/screen-options.html'))
  .replace('{{screenStatus}}', read('src/screen-status.html'))
save('review/night-sky.txt', read('src/night-sky.txt'))
for (const [lang, page] of [
  ['zh-Hant', 'index.html'],
  ['en', 'en.html'],
]) {
  const text = JSON.parse(read('src/copy/' + lang + '.json'))
  const { english, ...base } = edition
  const { about: musicNotes, ...album } = lang === 'en' ? { ...base, ...english } : base
  const fields = {
    ...text, ...album, musicNotes,
    site: baseURL + (lang === 'en' ? 'en.html' : ''),
    previewURL: baseURL + hashed(share),
  }
  if (!toured) Object.assign(fields, { theatre: fields.promoFilm, theatreTime: '01:20' })
  const html = screen(read('src/index.html'))
    .replace('{{imageSize}}', share === 'cover.jpg' ? '' :
      '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">')
    .replace('id="screenings"', (x) => (toured || trailer ? x : x + ' hidden'))
    .replace('id="theatreStart"', (x) => (toured || trailer ? x : x + ' hidden'))
    .replace('id="trailerStart"', (x) => (toured && trailer ? x : x + ' hidden'))
    .replace(/<button data-film="promo"[^]*?<\/button>/, (x) => (trailer ? x : ''))
    .replace(/<button data-film="tour"[^]*?<\/button>/, (x) => (toured ? x : ''))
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
const tc = JSON.parse(read('src/copy/zh-Hant.json'))
const trailerPage = screen(read('src/trailer.html'))
  .replaceAll('{{site}}', baseURL)
  .replaceAll('{{previewURL}}', baseURL + hashed(share))
  .replace(/{{(\w+)}}/g, (_, key) => {
    if (!(key in tc)) throw Error('Unfilled trailer field ' + key)
    return esc(tc[key])
  })
  .replace(/"(trailer\.js|icon\.svg|style\.css|films\/promo\.jpg)"/g, (_, name) => '"' + hashed(name) + '"')
save('trailer.html', trailer ? trailerPage :
  '<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><title>TITANIC 1912</title><a href="./">新版宣傳片製作中 · 返回首頁</a></html>\n')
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
