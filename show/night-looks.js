import * as T from 'three'
import { screen } from './gpu.js'
import { fragment, needsDepth } from './looks.js'

// Everything solid at night also lives on this layer, so its depth can be
// drawn without the sky, the sea and the particles.
export const solidLayer = 5

// The three.js counterpart of Print, for the iceberg and everything after it.
export class NightPrint {
  constructor(renderer) {
    this.renderer = renderer
    this.size = new T.Vector2()
    this.origin = new T.Vector2()
    this.clear = new T.Color()
    this.camera = new T.Camera()
    this.stage = new T.Scene()
    const U = (this.U = Object.fromEntries(
      ['picture', 'depthMap', 'unproject', 'eyeAt', 'viewSize', 'reel', 'dark', 'style'].map((key) => [
        key,
        { value: null },
      ])
    ))
    U.unproject.value = new T.Matrix4()
    U.eyeAt.value = new T.Vector3()
    U.viewSize.value = this.size
    U.dark.value = 1
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(9), 3))
    const quad = new T.Mesh(
      geometry,
      new T.RawShaderMaterial({
        glslVersion: T.GLSL3,
        uniforms: U,
        vertexShader: screen,
        fragmentShader: 'precision highp float;\nprecision highp int;\nprecision highp sampler2D;\n' + fragment,
        depthTest: false,
        depthWrite: false,
      })
    )
    quad.frustumCulled = false
    this.stage.add(quad)
  }
  layout() {
    const { width, height } = this.size
    if (this.survey?.width === width && this.survey.height === height) return
    this.survey?.dispose()
    this.picture?.dispose()
    this.picture = new T.FramebufferTexture(width, height)
    this.picture.minFilter = this.picture.magFilter = T.LinearFilter
    this.survey = new T.WebGLRenderTarget(width, height, {
      depthTexture: new T.DepthTexture(width, height, T.UnsignedIntType),
    })
    this.U.picture.value = this.picture
    this.U.depthMap.value = this.survey.depthTexture
  }
  draw(scene, camera, style, time) {
    const { renderer, U } = this
    renderer.getDrawingBufferSize(this.size)
    this.layout()
    renderer.setRenderTarget(null)
    renderer.copyFramebufferToTexture(this.picture, this.origin)
    if (needsDepth(style)) {
      const layers = camera.layers.mask
      camera.layers.set(solidLayer)
      renderer.setRenderTarget(this.survey)
      renderer.clear()
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      camera.layers.mask = layers
    }
    U.unproject.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert()
    U.eyeAt.value.setFromMatrixPosition(camera.matrixWorld)
    U.reel.value = time
    U.style.value = style
    renderer.render(this.stage, this.camera)
  }
}
