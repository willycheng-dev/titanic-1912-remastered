// HYG-based point catalogue. Each light is projected as a direction,
// independent of camera translation and the release of the two sections.
import * as T from 'three'
import almanac from './starlog.json'
import vertexShader from './starlight.vert'
import fragmentShader from './starlight.frag'
import gauze from './gauze.glsl'

export function starfield(U) {
  const n = almanac.directions.length
  const positions = new Float32Array(3 * n)
  const photometry = new Float32Array(3 * n)
  for (let i = 0; i < n; i++) {
    const [x, y, z, magnitude, colour, id] = almanac.directions[i]
    positions.set([x / 32767, y / 32767, z / 32767], 3 * i)
    photometry.set([magnitude * 0.01, colour * 0.01, id < 0 ? -1 : (id * 0.61803398875) % 1], 3 * i)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
  geometry.setAttribute('visual', new T.BufferAttribute(photometry, 3))
  const material = new T.ShaderMaterial({
    uniforms: { ...U, polar: { value: new T.Vector3(...almanac.pole) } },
    vertexShader: gauze + vertexShader,
    fragmentShader,
    depthTest: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    transparent: true,
    toneMapped: false,
  })
  const points = new T.Points(geometry, material)
  // Draw after opaque surfaces but test against their actual depth. Place
  // behind the transparent sea, spray, illuminated windows and flares.
  points.frustumCulled = false
  points.renderOrder = -4
  return points
}
