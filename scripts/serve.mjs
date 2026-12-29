// Zero-install loopback server for the built player. Only files inside dist
// can be served, including when the project is started from another cwd.
import { createServer } from 'node:http'
import { createReadStream, realpathSync, statSync } from 'node:fs'
import { resolve, extname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pipeline } from 'node:stream'

const here = fileURLToPath(import.meta.url)
const dir = realpathSync(fileURLToPath(new URL('../dist/', import.meta.url)))
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.m4a': 'audio/mp4',
  '.m3u8': 'application/vnd.apple.mpegurl',
  '.mp4': 'video/mp4',
  '.glb': 'model/gltf-binary',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.bin': 'application/octet-stream',
}
function rangeFor(value, size) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value.trim())
  if (!match || (!match[1] && !match[2])) return null
  const from = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const to = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1
  if (!Number.isSafeInteger(from) || from >= size || to < from) return null
  return { start: from, end: to }
}
export function serve(req, res) {
  const end = (status, headers = {}) => {
    res.writeHead(status, headers)
    res.end()
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return end(405, { Allow: 'GET, HEAD' })
  let key, path, size
  try {
    key = decodeURIComponent(req.url.split('?')[0])
    if (key.endsWith('/')) key += 'index.html'
    if (!key.startsWith('/') || key.includes('\\') || key.split('/').some((s) => s.startsWith('.')))
      return end(404)
    path = realpathSync(resolve(dir, '.' + key))
    if (!path.startsWith(dir + sep)) return end(404)
    const info = statSync(path)
    if (!info.isFile()) return end(404)
    size = info.size
  } catch {
    return end(404)
  }
  const content = types[extname(path)]
  if (!content) return end(404)
  const requested = req.headers.range
  const slice = requested ? rangeFor(requested, size) : { start: 0, end: size - 1 }
  if (!slice) return end(416, { 'Content-Range': 'bytes */' + size })
  const { start, end: last } = slice
  const headers = {
    'Accept-Ranges': 'bytes',
    'Content-Type': content,
    'Content-Length': last - start + 1,
    'Cache-Control': /^\/(?:mesh|stream)\/[a-f0-9]{24}\.bin$/.test(key)
      ? 'public, max-age=31536000, immutable'
      : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  }
  if (requested) headers['Content-Range'] = 'bytes ' + start + '-' + last + '/' + size
  res.writeHead(requested ? 206 : 200, headers)
  if (req.method === 'HEAD') return res.end()
  pipeline(createReadStream(path, slice), res, (e) => {
    if (e && !res.destroyed) res.destroy()
  })
}
if (process.argv[1] && resolve(process.argv[1]) === here) {
  const port = Number(process.env.PORT || 4173)
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw Error('Set PORT to a number from 1 to 65535.')
  const server = createServer(serve)
  server.on('error', (e) => {
    console.error(
      e.code === 'EADDRINUSE' ? 'Port ' + port + ' is busy. Set PORT to use another one.' : e.message
    )
    process.exitCode = 1
  })
  server.listen(port, '127.0.0.1', () => {
    console.log('鐵達尼號 1912    http://127.0.0.1:' + port + '/')
    console.log('Titanic 1912     http://127.0.0.1:' + port + '/en.html')
  })
}
