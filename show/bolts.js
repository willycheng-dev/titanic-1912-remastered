// The two in-use layers are luggage hide and bed linen. Each has a
// periodic domain at every mip level. Preserve roughness in alpha and
// signed slope in the first two channels. Their origins are bottom-up.
import { texture } from './gpu.js'
export function bolts(g, image) {
  const n = image.width / 2
  if (!Number.isInteger(n) || image.height !== n) throw Error('Unexpected textile layout')
  const read = g.getParameter(g.READ_FRAMEBUFFER_BINDING)
  const before = g.getParameter(g.TEXTURE_BINDING_2D)
  const array = g.getParameter(g.TEXTURE_BINDING_2D_ARRAY)
  const scratch = texture(g, image, { linear: true, aniso: 1 })
  const fb = g.createFramebuffer(),
    type = g.TEXTURE_2D_ARRAY,
    tex = g.createTexture()
  try {
    g.bindFramebuffer(g.READ_FRAMEBUFFER, fb)
    g.framebufferTexture2D(g.READ_FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, scratch, 0)
    if (g.checkFramebufferStatus(g.READ_FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE)
      throw Error('Textile image upload')
    g.bindTexture(type, tex)
    g.texStorage3D(type, 1 + Math.floor(Math.log2(n)), g.RGBA8, n, n, 2)
    for (let l = 0; l < 2; l++) g.copyTexSubImage3D(type, 0, 0, 0, l, l * n, 0, n, n)
    g.texParameteri(type, g.TEXTURE_WRAP_S, g.REPEAT)
    g.texParameteri(type, g.TEXTURE_WRAP_T, g.REPEAT)
    g.texParameteri(type, g.TEXTURE_MAG_FILTER, g.LINEAR)
    g.texParameteri(type, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR)
    g.generateMipmap(type)
    const ext = g.getExtension('EXT_texture_filter_anisotropic')
    if (ext)
      g.texParameterf(
        type,
        ext.TEXTURE_MAX_ANISOTROPY_EXT,
        Math.min(4, g.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT))
      )
    return { tex, type }
  } catch (error) {
    g.deleteTexture(tex)
    throw error
  } finally {
    g.bindTexture(g.TEXTURE_2D, before)
    g.bindTexture(type, array)
    g.bindFramebuffer(g.READ_FRAMEBUFFER, read)
    g.deleteFramebuffer(fb)
    g.deleteTexture(scratch)
  }
}
