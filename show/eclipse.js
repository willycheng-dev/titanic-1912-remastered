import * as T from 'three'
import plate from './torn.vert'
import press from './pressure.glsl'
const vertexShader=press+plate
import tear from './tear.glsl'

// A backlit rim above water, a tracing key below it. The depth pass uses
// the exact indexed hull and the same torn edge mask as the beauty pass.
// Local coordinates follow the keel to preserve precision at depth.
const fragmentShader = [
  'uniform float tm,part;uniform bool ribs;varying vec3 raw;',
  tear,
  'void main(){ if(!ribs && (raw.x-seam(raw))*part<0.)discard;gl_FragColor=vec4(0.); }',
].join('\n')

export class Eclipse {
  constructor(device, U, film) {
    this.U = U
    this.device = device
    this.side = film ? 2560 : Math.min(innerWidth, innerHeight) < 550 ? 1024 : 1792
    this.side = Math.min(device.capabilities.maxTextureSize, this.side)
    this.cam = new T.OrthographicCamera(-163, 163, 163, -163, 0.1, 370.1)
    this.cam.up.set(0, 0, 1)
    this.scene = new T.Scene()
    this.casters = []
    this.table = null
    Object.assign(U, {
      keyClip: { value: new T.Matrix4() },
      poolMap: { value: null },
      keyStep: { value: 0 },
      keyVector: { value: new T.Vector3(0, 0, 1) },
      hasDepth: { value: false },
    })
  }
  register(objects) {
    for (const piece of objects) {
      const { defines, uniforms } = piece.material
      const { tm, part, ribs, span, bearingLoad } = uniforms
      const proxy = new T.Mesh(
        piece.geometry,
        new T.ShaderMaterial({
          defines,
          vertexShader,
          fragmentShader,
          uniforms: { tm, part, ribs, span, bearingLoad },
          colorWrite: false,
          side: T.DoubleSide,
        })
      )
      proxy.matrixAutoUpdate = false
      proxy.frustumCulled = false
      this.scene.add(proxy)
      this.casters.push([piece, proxy])
    }
  }
  update(black, active) {
    const { cam, U, device, side } = this
    // Keep a valid comparison sampler in all branches, including the
    // reduced-resolution path after a thermal downgrade on a phone.
    const dir = U.keyVector.value
      .set(0.58 - 1.09 * black, 0.43 + 0.174 * black, 0.69 - 0.081 * black)
      .normalize()
    U.hasDepth.value = active
    if (!active && this.table) return
    const width = active ? side : 4
    if (!this.table || this.table.width !== width) {
      this.table?.dispose()
      const depth = new T.DepthTexture(width, width, T.UnsignedIntType)
      depth.compareFunction = T.LessEqualCompare
      depth.minFilter = depth.magFilter = T.LinearFilter
      this.table = new T.WebGLRenderTarget(width, width, { depthTexture: depth, generateMipmaps: false })
      U.poolMap.value = depth
      U.keyStep.value = 1 / width
    }
    const centre = U.watch.value
    cam.position.copy(centre).addScaledVector(dir, 185)
    cam.lookAt(centre)
    cam.updateMatrixWorld()
    U.keyClip.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    for (const [part, proxy] of this.casters) {
      proxy.visible = active && part.visible
      if (proxy.visible) {
        part.updateWorldMatrix(true, false)
        proxy.matrix.copy(part.matrixWorld)
        proxy.matrixWorldNeedsUpdate = true
      }
    }
    device.setRenderTarget(this.table)
    try {
      device.render(this.scene, cam)
    } finally {
      device.setRenderTarget(null)
    }
  }
  dispose() {
    for (const [_, o] of this.casters) o.material.dispose()
    this.table?.dispose()
  }
}
