import * as T from 'three'
import optics from './optics.glsl'
import transfer from './column-light.glsl'
import jet from './steamfield.frag'
import { nightStock } from './negative.mjs'
import { weatherCells } from './eddies.mjs'

const vs = 'varying vec2 film;void main(){film=uv;gl_Position=vec4(position.xy,0.,1.);}'
const value = (x) => ({ value: x })
export class Lantern {
  constructor(device, quality = false) {
    this.device = device
    const hdr = device.extensions.has('EXT_color_buffer_float') ||
      device.extensions.has('EXT_color_buffer_half_float')
    this.stock = nightStock({
      quality, hdr, memory: navigator.deviceMemory, saveData: navigator.connection?.saveData
    })
    const gl = device.getContext()
    // Keep the shadows of a 3800-m scene. An 8-bit *linear* target
    // rounds most of that radiance to one or two code values. SRGB8
    // encodes it at write time and transparently decodes on sampling.
    const format = hdr ? gl.RGBA16F : gl.SRGB8_ALPHA8
    const counts = format => [...(gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) || [])]
    const depth = counts(gl.DEPTH_COMPONENT24)
    this.supported = counts(format).filter(n => n > 1 && n <= device.capabilities.maxSamples && depth.includes(n))
    const type = hdr ? T.HalfFloatType : T.UnsignedByteType
    this.stage = new T.Scene()
    this.camera = new T.Camera()
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), null)
    this.quad.frustumCulled = false
    this.stage.add(this.quad)
    const options = { type, depthBuffer: false, generateMipmaps: false }
    if (!hdr) options.internalFormat = 'SRGB8_ALPHA8'
    const wall = new T.DepthTexture(2,2,T.UnsignedIntType)
    this.master = new T.WebGLRenderTarget(2, 2, { ...options, depthBuffer: true, depthTexture: wall })
    // No sampling from the active render target. After the multisample
    // resolve, march just the air between the camera and the nearest plate.
    this.fog = new T.WebGLRenderTarget(2,2,{depthBuffer:false,generateMipmaps:false})
    this.air = new T.ShaderMaterial({
      uniforms: {
        eddies: value(null), surfaceZ:value(wall), eye:value(new T.Vector3()),
        axes:value(new T.Matrix3()), gate:value(new T.Vector4()),
        elapsed:value(0), energy:value(0)
      },
      vertexShader:vs, defines:{CELLS:quality?28:17}, fragmentShader:jet,
      depthTest:false,depthWrite:false
    })
    this.glow = Array.from({ length: 4 }, () => new T.WebGLRenderTarget(2, 2, options))
    const g = this.glow
    const U = (this.U = {
      steamField:value(null), linearZ:value(wall), limits:value(new T.Vector3(1,10,0)),
      stepUV: value(new T.Vector2()),
      negativeTex: value(null),
      compressed: value(0),
      stock: value(0.34),
      knee: value(0.238),
      exposureBias: value(new T.Vector3(1.02, 1, 0.987)),
      interior: value(0),
      printTime: value(0),
      edgePass: value(0),
      halo0: value(g[1].texture),
      halo1: value(g[2].texture),
      halo2: value(g[3].texture),
    })
    const effect = (defines, entry) =>
      new T.ShaderMaterial({
        vertexShader: vs,
        defines: defines.DIFFUSE ? defines : { ...defines, COLUMN:1 },
        uniforms: U,
        depthWrite: false,
        depthTest: false,
        fragmentShader:
          'varying vec2 film;\n' + (defines.DIFFUSE ? '' : transfer) + '\n' + optics + '\nvoid main(){gl_FragColor=vec4(' + entry + '(film),1.);}',
      })
    this.extract = effect({ EXTRACT: 1 }, 'lightbox')
    this.blur = effect({ DIFFUSE: 1 }, 'scatter')
    this.finish = effect({}, 'develop')
    this.hdr = hdr
    // Issue the volume shader link while the hull packets are in flight.
    // The first draw at the break must not have to compile the ray marcher.
    if (device.extensions.has('KHR_parallel_shader_compile')) {
      const target = device.getRenderTarget()
      this.quad.material = this.air
      try {
        device.setRenderTarget(this.fog)
        device.compile(this.stage, this.camera)
      } finally {
        device.setRenderTarget(target)
      }
    }
  }
  primeSteam() {
    const a = this.air.uniforms
    if (a.eddies.value) return
    const field = new T.Data3DTexture(weatherCells(), 48, 48, 48)
    field.format = T.RGBAFormat
    field.minFilter = field.magFilter = T.LinearFilter
    field.wrapR = field.wrapS = field.wrapT = T.RepeatWrapping
    field.needsUpdate = true
    a.eddies.value = field
    this.device.initTexture(field)
  }
  dispose() {
    for (const o of [
      this.master, this.fog, this.air,
      ...this.glow,
      this.extract,
      this.blur,
      this.finish,
      this.quad.geometry,
    ])
      o.dispose()
    this.air.uniforms.eddies.value?.dispose()
  }
  steam(camera, t, slow) {
    const {device:gpu,master:m,U,air,fog,quad}=this
    const {near,far}=camera
    U.limits.value.set(near,far,0)
    if (t > 170 && t < 186.72) this.primeSteam()
    if (t <= 182.017 || t >= 186.72 || camera.position.z < 0.05) return
    const a = air.uniforms
    const r = slow ? 1 / 3 : this.stock.steam
    fog.setSize(Math.max(2,Math.round(m.width*r)),Math.max(2,Math.round(m.height*r)))
    a.eye.value.copy(camera.position)
    a.axes.value.setFromMatrix4(camera.matrixWorld)
    const p=camera.projectionMatrix.elements
    a.gate.value.set(1/p[0],1/p[5],near,far)
    const elapsed=t-182.017
    a.elapsed.value=elapsed
    const ease = x => {
      const u = Math.min(1, Math.max(0, x))
      return u * u * (3 - 2 * u)
    }
    a.energy.value=ease(elapsed/.27)*(1-.68*ease((elapsed-.56)/2.9))*ease((186.72-t)/1.6)
    gpu.setRenderTarget(fog)
    quad.material=air
    gpu.render(this.stage,this.camera)
    U.steamField.value=fog.texture
    U.limits.value.z=1
  }
  expose(world, camera, time, depth, slow = false, filmTime=0) {
    const { device: gpu, master: m, quad, U } = this
    const { width: w, height: h } = gpu.domElement
    if (m.width !== w || m.height !== h || this.slow !== slow) {
      this.slow = slow
      const { samples } = this.stock.plan(w, h, this.supported, slow)
      // The renderbuffer must also be rebuilt when scale changes happen
      // to round to the same drawing-buffer dimensions.
      if (m.samples !== samples && m.width === w && m.height === h) m.dispose()
      m.samples = samples
      m.setSize(w, h)
      for (const [i, b] of this.glow.entries())
        b.setSize(Math.max(w >> (1 + i), 2), Math.max(h >> (1 + i), 2))
    }
    U.printTime.value = time
    U.stock.value = 0.44 - 0.15 * depth
    U.edgePass.value = m.samples ? 0 : 1
    U.exposureBias.value.setScalar(1.14 + 0.24 * depth)
    U.knee.value = 0.195 - 0.152 * depth
    gpu.setRenderTarget(m)
    gpu.render(world, camera)
    this.steam(camera,filmTime,slow)
    let last = m
    const stage = (next, filter, radius) => {
      gpu.setRenderTarget(next)
      quad.material = filter
      U.negativeTex.value = last.texture
      U.stepUV.value.set(radius / last.width, radius / last.height)
      filter.uniformsNeedUpdate = true
      gpu.render(this.stage, this.camera)
      last = next
    }
    for (const [i, b] of this.glow.entries())
      stage(b, i === 0 ? this.extract : this.blur, i === 0 ? 1 : 1.14)
    last = m
    stage(null, this.finish, 1)
  }
}
