import stud from './stud.glsl'
import { Matrix4 } from 'three/src/math/Matrix4.js'
import { Vector3 } from 'three/src/math/Vector3.js'
import { FABRIC } from './names.js'
export { Matrix4, Vector3 }
export const v3 = (a) => new Vector3(...a)
export const norm = (a) => v3(a).normalize().toArray()
export const viewRotation = (p, to, up) => new Matrix4().lookAt(p, to, up)
export const cameraMatrix = (p, to, up) => viewRotation(p, to, up).setPosition(p).invert()
export const view = (origin, target, fov, aspect, near = 0.014, far = 860, roll = 0, level = 0) => {
  const h = near * Math.tan((fov * Math.PI) / 360),
    w = h * aspect
  const p = v3(origin),
    q = v3(target)
  let offset = 0
  if (level) {
    // The aerial unit shifted the lens vertically on a level camera back.
    // Preserve both the optical centre and the verticals on an inserted shot.
    const dz = q.z - p.z
    const l = Math.max(0.0001, Math.hypot(q.x - p.x, q.y - p.y))
    const angle = Math.atan2(dz, l)
    offset = near * Math.tan(angle * level)
    q.z = p.z + l * Math.tan(angle * (1 - level))
  }
  let mat = cameraMatrix(p, q, new Vector3(0, 0, 1))
  if (roll) mat.premultiply(new Matrix4().makeRotationZ(-roll))
  return new Matrix4().makePerspective(-w, w, h + offset, -h + offset, near, far).multiply(mat)
}
export function ortho(center, key, radius, reach = 200) {
  const t = v3(center),
    sun = v3(key).normalize(),
    eye = t.clone().addScaledVector(sun, reach)
  const aim = cameraMatrix(eye, t, new Vector3(0, 0, 1))
  return new Matrix4().makeOrthographic(-radius, radius, radius, -radius, 0.02, reach * 2).multiply(aim)
}
export const prelude =
  '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp sampler2DShadow;\nprecision highp samplerCube;\n'
export const surfaces = FABRIC.map((name, i) => '#define m' + name + ' ' + i).join('\n') + '\n'
export const screen =
  'out vec2 uv; void main(){uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(uv*2.-1.,0.,1.);}'
export const position =
  stud +
  '\nlayout(location=0)in vec3 vP;uniform mat4 vp;void main(){gl_Position=vp*vec4(peened?stud(spinning(),vP):deckPosition(vP),1.);}'
export const empty = 'void main(){}'
export function program(g, name, vs, fs, batch = null) {
  const handle = g.createProgram(),
    compiled = []
  for (const [kind, code] of [
    [g.VERTEX_SHADER, vs],
    [g.FRAGMENT_SHADER, fs],
  ]) {
    const shader = g.createShader(kind)
    g.shaderSource(shader, prelude + code)
    g.compileShader(shader)
    g.attachShader(handle, shader)
    compiled.push(shader)
  }
  g.linkProgram(handle)
  const validate = () => {
    try {
      if (!g.getProgramParameter(handle, g.LINK_STATUS)) {
        const errors = compiled.map((s) => g.getShaderInfoLog(s)).join('\n')
        throw new Error(name + ' ' + errors + '\n' + g.getProgramInfoLog(handle))
      }
    } finally {
      for (const s of compiled) g.deleteShader(s)
    }
  }
  if (batch) batch.enqueue(handle,validate)
  else validate()
  const keys = new Map()
  const slot = (key) => {
    if (!keys.has(key)) keys.set(key, g.getUniformLocation(handle, key))
    return keys.get(key)
  }
  return {
    handle,
    name,
    slot,
    use() {
      g.useProgram(handle)
      return this
    },
    m(key, m) {
      g.uniformMatrix4fv(slot(key), false, m.elements || m)
    },
    v(key, v) {
      g.uniform3fv(slot(key), v)
    },
    f(key, v) {
      g.uniform1f(slot(key), v)
    },
    i(key, v) {
      g.uniform1i(slot(key), v)
    },
    v2(key, v) {
      g.uniform2fv(slot(key), v)
    },
    v4(key, v) {
      g.uniform4fv(slot(key), v)
    },
    sampler(key, n, id, type = g.TEXTURE_2D) {
      g.activeTexture(g.TEXTURE0 + n)
      g.bindTexture(type, id)
      g.uniform1i(slot(key), n)
    },
    destroy() {
      g.deleteProgram(handle)
    },
  }
}
export function texture(
  g,
  img,
  { repeat = false, linear = false, flip = true, aniso = 4, srgb = false } = {}
) {
  const T = g.TEXTURE_2D,
    id = g.createTexture()
  g.bindTexture(T, id)
  g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE)
  g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, !!flip)
  g.texImage2D(T, 0, srgb ? g.SRGB8_ALPHA8 : g.RGBA, g.RGBA, g.UNSIGNED_BYTE, img)
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false)
  if (!linear) g.generateMipmap(T)
  g.texParameteri(T, g.TEXTURE_MIN_FILTER, linear ? g.LINEAR : g.LINEAR_MIPMAP_LINEAR)
  g.texParameteri(T, g.TEXTURE_MAG_FILTER, g.LINEAR)
  for (const mode of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T])
    g.texParameteri(T, mode, repeat ? g.REPEAT : g.CLAMP_TO_EDGE)
  const ext = aniso > 1 && g.getExtension('EXT_texture_filter_anisotropic')
  if (ext)
    g.texParameterf(
      T,
      ext.TEXTURE_MAX_ANISOTROPY_EXT,
      Math.min(g.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT), aniso)
    )
  return id
}
export function makeShadow(g, size) {
  const T = g.TEXTURE_2D,
    F = g.FRAMEBUFFER,
    fbo = g.createFramebuffer(),
    map = g.createTexture(),
    depthRead = g.createSampler()
  g.samplerParameteri(depthRead, g.TEXTURE_MIN_FILTER, g.NEAREST)
  g.samplerParameteri(depthRead, g.TEXTURE_MAG_FILTER, g.NEAREST)
  g.samplerParameteri(depthRead, g.TEXTURE_COMPARE_MODE, g.NONE)
  for (const p of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T])
    g.samplerParameteri(depthRead, p, g.CLAMP_TO_EDGE)
  g.bindTexture(T, map)
  g.texStorage2D(T, 1, g.DEPTH_COMPONENT24, size, size)
  g.texParameteri(T, g.TEXTURE_MIN_FILTER, g.LINEAR)
  g.texParameteri(T, g.TEXTURE_MAG_FILTER, g.LINEAR)
  g.texParameteri(T, g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE)
  g.texParameteri(T, g.TEXTURE_COMPARE_FUNC, g.LEQUAL)
  for (const p of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(T, p, g.CLAMP_TO_EDGE)
  g.bindFramebuffer(F, fbo)
  g.framebufferTexture2D(F, g.DEPTH_ATTACHMENT, T, map, 0)
  g.drawBuffers([g.NONE])
  g.readBuffer(g.NONE)
  if (g.checkFramebufferStatus(F) !== g.FRAMEBUFFER_COMPLETE) throw Error('Shadow ' + size)
  g.bindFramebuffer(F, null)
  return {
    size,
    fbo,
    map,
    depthRead,
    draw(action) {
      g.bindFramebuffer(F, fbo)
      g.viewport(0, 0, size, size)
      g.depthMask(true)
      g.enable(g.DEPTH_TEST)
      g.disable(g.BLEND)
      g.clear(g.DEPTH_BUFFER_BIT)
      g.enable(g.POLYGON_OFFSET_FILL)
      g.polygonOffset(1.2, 2)
      action()
      g.disable(g.POLYGON_OFFSET_FILL)
      g.bindFramebuffer(F, null)
    },
    dispose() {
      g.deleteSampler(depthRead)
      g.deleteTexture(map)
      g.deleteFramebuffer(fbo)
    },
  }
}
export function bind(g, buffer, bytes, attrs) {
  g.bindBuffer(g.ARRAY_BUFFER, buffer)
  for (const [slot, n, type, normalize, offset] of attrs) {
    g.enableVertexAttribArray(slot)
    g.vertexAttribPointer(slot, n, type, normalize, bytes, offset)
  }
}
export function gpuArray(g, target, buffer, mode = g.STATIC_DRAW) {
  const a = g.createBuffer()
  g.bindBuffer(target, a)
  g.bufferData(target, buffer, mode)
  return a
}
