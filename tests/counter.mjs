import assert from 'node:assert/strict'
import { Vector3, PerspectiveCamera } from 'three'
import { disaster, rad } from '../show/descent.mjs'
import { counterView, onCounter } from '../show/counter.mjs'

assert(!onCounter(200.99) && onCounter(201) && onCounter(203.60) && !onCounter(203.61))
const camera = new PerspectiveCamera(46,1,0.09,8000)
const target = []
let checks = 0
function pose(i, spin=0, tilt=0, zoom=1) {
  const t = 201 + i / 24
  const { stern } = disaster(53 + i * 13 / 144)
  const range = counterView(camera, target, stern, t, spin, tilt, zoom)
  assert(Number.isFinite(range) && range > 1 && camera.position.z >= 1.7)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  const center = new Vector3(...target).project(camera)
  assert(Math.hypot(center.x, center.y) < 1e-9 && center.z < 1)
  checks++
  return stern
}
for (const aspect of [1920/816, 16/9, 4/3, 1, 390/844, 9/21]) {
  camera.aspect = aspect
  const forward = []
  for (let i=0; i<=62; i++) {
    const [sx,sz,deg] = pose(i)
    const ca=Math.cos(deg*rad), sa=Math.sin(deg*rad)
    if (i<22) {
      for(const y of [-2.42,2.42]) for(const z of [8.91,10.62]) {
        const corner = new Vector3(sx+133.92*ca-z*sa, y, sz+133.92*sa+z*ca).project(camera)
        assert(Math.abs(corner.x) < .97 && Math.abs(corner.y) < .94)
      }
    }
    if(i) assert(camera.quaternion.angleTo(forward[i-1]) < .1)
    forward.push(camera.quaternion.clone())
  }
  for(let i=62; i>=0; i--) {
    for (let x=-3; x<=3; x++) for (const y of [-1,0,1]) {
      pose(i, x, y, .42)
      pose(i, x, y, 2)
    }
    pose(i)
    assert(camera.quaternion.equals(forward[i]))
  }
}
console.log('PASS stern name, orbit, lens continuity and reverse seeks',checks)
