import { uptakeFaces } from './uptake-geometry.mjs'
import { clearances } from './embarked.mjs'
import { peeledShell } from './strakes.mjs'
import shadow from './key-shadow.glsl'
import tear from './tear.glsl'
import * as T from 'three'
import { midship, keel, fracture } from './descent.mjs'
import water from './water.js'
import plates from './saltplate.glsl'
import torn from './torn.frag'
import plate from './torn.vert'
import press from './pressure.glsl'
import { fairing, gridWidth, gridHeight } from './plating.mjs'
import snell from './snell.glsl'
const vertexShader = snell + '\n' + press + plate
const hull = (shared, side, ribs = false) =>
  new T.ShaderMaterial({
    vertexShader,
    defines: ribs ? { JOINERY: 1 } : {},
    fragmentShader: water + tear + shadow + plates + torn,
    side: T.DoubleSide,
    uniforms: { ...shared, span: { value: midship }, ribs: { value: ribs }, part: { value: side } },
  })
// Split the index list only. Both sides use the same mask in the tear band.
export function sections(data, shared, stacks) {
  const {faces}=data
  const {verts,refined,survey}=fairing(data)
  const chart=new T.DataTexture(survey,gridWidth,gridHeight,T.RedFormat,T.FloatType)
  chart.needsUpdate=true
  shared.beamTable.value=chart
  let extra=0
  for (const row of refined.values()) extra+=row.length-3
  const p = new T.InterleavedBuffer(
    new Float32Array(verts.buffer, verts.byteOffset, verts.length / 4),
    6
  )
  const n = new T.InterleavedBuffer(new Int16Array(verts.buffer, verts.byteOffset, verts.length / 2), 12)
  const rgba = new T.InterleavedBuffer(verts, 24)
  const pos = new T.InterleavedBufferAttribute(p, 3, 0),
    attr = new T.InterleavedBufferAttribute(n, 2, 6, true)
  const pigment = new T.InterleavedBufferAttribute(rgba, 4, 16, true),
    steel = new T.InterleavedBufferAttribute(rgba, 4, 20)
  const parts = [new Uint32Array(faces.length+extra), new Uint32Array(faces.length)],
    t = [0, 0]
  const vs = p.array
  function send(i, x, y, z) {
    parts[i][t[i]++] = x
    parts[i][t[i]++] = y
    parts[i][t[i]++] = z
  }
  const ranges = clearances[faces.length / 3] || []
  const exits = uptakeFaces[faces.length / 3] || []
  const tubes = [[],[],[],[]]
  let outlet = 0
  let slot = 0
  for (let j = 0; j < faces.length; j += 3) {
    if (slot < ranges.length && j === 3 * ranges[slot]) {
      j = 3 * ranges[slot + 1] - 3
      slot += 2
      continue
    }
    if (outlet < exits.length && j === 3 * exits[outlet][0]) {
      const [,stop,tag] = exits[outlet++]
      // Each rope is reconstructed from its two anchors. The actual funnel
      // faces still reference the original interleaved GPU buffers.
      if(tag < 5) {
        const target = tubes[tag-1]
        for(let n=j; n<3*stop; n++) target.push(faces[n])
      }
      j = 3*stop-3
      continue
    }
    const a = faces[j],
      b = faces[j + 1],
      c = faces[j + 2]
    const x = vs[a * 6],
      y = vs[b * 6],
      z = vs[c * 6]
    if (Math.min(x, y, z) <= midship + fracture + 1.26) {
      const row = refined.get(j)
      if (row) {
        parts[0].set(row,t[0])
        t[0]+=row.length
      } else send(0,a,b,c)
    }
    if (Math.max(x, y, z) >= midship + fracture - 1.26) send(1, a, b, c)
  }
  const mesh = (index, side) => {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', pos)
    geo.setAttribute('code', attr)
    geo.setAttribute('tint', pigment)
    geo.setAttribute('steel', steel)
    geo.setIndex(new T.BufferAttribute(index, 1))
    const piece = new T.Mesh(geo, hull(shared, side))
    piece.frustumCulled = false
    return piece
  }
  if(!exits.length || outlet !== exits.length || tubes.some(v=>!v.length))
    throw Error('Unexpected hull face layout')
  tubes.forEach((v,i)=>stacks.push(mesh(new Uint32Array(v), i<3 ? -1 : 1)))
  return parts.map((indices,i)=>mesh(indices.slice(0,t[i]),i ? 1 : -1))
}
// Backing behind exposed decks, bent stanchions and torn structural frames.
export function framework(shared, sign) {
  const positions = [],
    normals = [],
    colours = [],
    steel = []
  const up = new T.Vector3(0, 1, 0)
  const rand = (i, k = 0) => {
    const v = Math.sin(12.9898 * i + k * 78.233 + sign * 0.714) * 43758.5453
    return v - Math.floor(v)
  }
  const box = new T.BoxGeometry(),
    strut = new T.CylinderGeometry(1, 1, 1, 9)
  const scale = new T.Vector3(),
    matrix = new T.Matrix4(),
    identity = new T.Quaternion(),
    normal = new T.Matrix3()
  function put(g, pos, rot, size, tone, metal) {
    matrix.compose(pos, rot, size)
    normal.getNormalMatrix(matrix)
    const { position: P, normal: N } = g.attributes
    const v = new T.Vector3(),
      w = new T.Vector3()
    for (const index of g.index.array) {
      v.fromBufferAttribute(P, index).applyMatrix4(matrix)
      w.fromBufferAttribute(N, index).applyNormalMatrix(normal)
      positions.push(v.x, v.y, v.z)
      normals.push(w.x, w.y, w.z)
      colours.push(...tone)
      steel.push(metal, 120, 98, 0)
    }
  }
  function beam(from, to, r, colour) {
    const p = new T.Vector3(...from),
      q = new T.Vector3(...to),
      delta = q.clone().sub(p)
    const len = delta.length(),
      rot = new T.Quaternion().setFromUnitVectors(up, delta.normalize())
    put(strut, p.lerp(q, 0.5), rot, scale.set(r, len, r), colour, 11)
  }
  const plate = (x, y, z, a, b, c, col, tag = 10) =>
    put(box, new T.Vector3(sign * x, y, z), identity, scale.set(a, b, c), col, tag)
  const dull = [51, 57, 61, 149],
    edge = [146, 141, 128, 211],
    core = [44, 45, 46, 110]
  for (let level = -3; level <= 6; level++) {
    const z = level * 2.76 - 0.48
    const half = level >= 6 ? 9.48 : level >= 5 ? 12.53 : level <= -3 ? 12.07 : 13.86
    plate(2.6, 0, z - 0.53, 0.5, 2 * half, 2.92, core)
    plate(1.83, 0, z, 3.7, 2 * half, 0.22, edge)
    for (let col = -6; col <= 6; col++) {
      const y = (col * half) / 6,
        k = level * 14 + col,
        b = rand(k)
      plate(0.83 + 0.2 * b, y, z + 1.29, 0.27, 0.15, 2.48, dull)
      plate(0.68 + 0.12 * b, y, z - 0.167, 2.18 + 1.23 * b, 0.125, 0.216, edge)
      if (b > 0.72)
        beam([sign * 1.12, y, z + 0.14], [sign * (b - 0.54), y + 0.54, z + 2.69], 0.083, edge)
      if (level <= -2 || b > 0.82)
        plate(1.34, y * 0.958, z - 1.13, 1.31, 1.8, 1.91, b > 0.71 ? dull : core)
    }
  }
  for (let i = 0; i < 32; i++) {
    const x = sign * 1.21,
      y = rand(i, 3) * 25 - 12.5,
      z = -7 + rand(i, 8) * 21
    const p = [x, y, z],
      q = [x - sign * (1.1 + rand(i, 4) * 1.5), y - 0.38, z - 0.83]
    beam(p, q, 0.081 + rand(i) * 0.059, edge)
    beam(q, [q[0] + sign * 0.18, y + 0.23, z - 1.62], 0.083, dull)
  }
  for (const y of [-10, -6, -2, 2, 6, 10]) {
    plate(2, y, -keel + 0.51, 4.8, 0.51, 0.89, dull)
    plate(2, y, -keel + 0.95, 4.74, 0.88, 0.14, edge)
  }
  const e1 = new T.Vector3(), e2 = new T.Vector3()
  const face = (a, b, c, colour, tag) => {
    e1.set(b[0]-a[0], b[1]-a[1], b[2]-a[2])
    e2.set(c[0]-a[0], c[1]-a[1], c[2]-a[2])
    e1.cross(e2).normalize()
    for (const point of [a, b, c]) {
      positions.push(...point)
      normals.push(e1.x, e1.y, e1.z)
      colours.push(...colour)
      steel.push(tag, 120, 98, 0)
    }
  }
  peeledShell(sign, (a, b, c, d, tone, rim) => {
    face(a, b, c, tone, rim ? 11 : 10)
    face(a, c, d, tone, rim ? 11 : 10)
  })
  box.dispose()
  strut.dispose()
  const g = new T.BufferGeometry()
  for (let i = 0; i < positions.length; i += 3) positions[i] += fracture
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setAttribute('tint', new T.Uint8BufferAttribute(colours, 4, true))
  g.setAttribute('steel', new T.Uint8BufferAttribute(steel, 4))
  const ribs = new T.Mesh(g, hull(shared, sign, true))
  return ribs
}
