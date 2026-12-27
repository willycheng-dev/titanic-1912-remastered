// Prints a finished picture, still or moving, in one of the looks. The live 3D
// scenes use show/looks.js instead, where lines can follow real depth.
import { program, screen } from '../show/gpu.js'
import looks from '../show/looks.glsl'
import flat from '../show/flat.glsl'

export function printer(canvas) {
  const g = canvas.getContext('webgl2', { alpha: false, antialias: false })
  if (!g) return null
  const mat = program(g, 'Print', screen, looks + flat)
  const picture = g.createTexture()
  g.bindVertexArray(g.createVertexArray())
  g.bindTexture(g.TEXTURE_2D, picture)
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true)
  for (const p of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, p, g.LINEAR)
  for (const p of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, p, g.CLAMP_TO_EDGE)
  // `style` is what was showing, `next` arrives from the left up to `seam`.
  return (source, { style = 0, next = style, seam = 0, time = 0, dark = 0, still = 0, longest = 1920 }) => {
    const width = source.videoWidth || source.naturalWidth
    const height = source.videoHeight || source.naturalHeight
    if (!width || g.isContextLost()) return false
    // Sized for the screen, so the pen stays fine when a small rendition is enlarged.
    const k = Math.min(1920, longest) / Math.max(width, height)
    const w = Math.round(width * k), h = Math.round(height * k)
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h })
    g.viewport(0, 0, w, h)
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, source)
    const s = mat.use()
    s.i('picture', 0)
    s.v2('viewSize', [w, h])
    s.f('reel', time)
    s.f('dark', dark)
    s.f('seam', seam)
    s.f('still', still)
    s.i('style', style)
    s.i('next', next)
    g.drawArrays(g.TRIANGLES, 0, 3)
    return true
  }
}
