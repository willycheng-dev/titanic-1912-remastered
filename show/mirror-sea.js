import * as T from 'three'

// Port and starboard windows, not a fixed pattern painted on a water texture.
// Reflect the actual camera about mean sea level, then refract the lookup by
// the long-wave gradient and two capillary bands in surface.frag.
export class SilverWater {
  constructor(U) {
    this.pool = new T.WebGLRenderTarget(4, 4, { minFilter: T.LinearFilter, magFilter: T.LinearFilter })
    this.cam = new T.PerspectiveCamera()
    this.cam.layers.set(2)
    this.U = U
    Object.assign(U, {
      mirrorPass: { value: false },
      reflection: { value: this.pool.texture },
      reflectionClip: { value: new T.Matrix4() },
      hasReflection: { value: false },
    })
  }
  update(renderer, scene, cam, target, active) {
    const U = this.U
    U.hasReflection.value = active
    if (!active) return
    const eye = cam.position,
      ref = this.cam
    ref.position.set(eye.x, eye.y, -eye.z)
    // Reflect the sensor's up vector too, including the roll of the
    // transom shot. A fixed vertical loses the edges near the zenith.
    ref.up.set(0, 1, 0).applyQuaternion(cam.quaternion)
    ref.up.z *= -1
    ref.lookAt(target[0], target[1], -target[2])
    ref.projectionMatrix.copy(cam.projectionMatrix)
    ref.updateMatrixWorld()
    U.reflectionClip.value.multiplyMatrices(ref.projectionMatrix, ref.matrixWorldInverse)
    const width = Math.min(renderer.domElement.width >> 1, 1000)
    this.pool.setSize(Math.max(4, width), Math.max(4, (width / cam.aspect) | 0))
    U.mirrorPass.value = true
    renderer.setRenderTarget(this.pool)
    renderer.setClearColor(0, 0)
    try {
      renderer.render(scene, ref)
    } finally {
      U.mirrorPass.value = false
      renderer.setRenderTarget(null)
    }
  }
  dispose() {
    this.pool.dispose()
  }
}
