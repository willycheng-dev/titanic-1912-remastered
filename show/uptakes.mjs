// Positions, yaw of the outer foot, tearing time, drop arc and water drag
// are shared with the offline camera negative. All positions use metres.
// Poses are functions of film time. A seek needs no physics warm-up.
import * as T from 'three'
import { disaster, midship, rad } from './descent.mjs'
import { shrouds } from './uptake-geometry.mjs'
const V = T.Vector3, M = T.Matrix4
const { sin, cos, exp, min, max, sqrt } = Math
const rx = a => new M().makeRotationX(a)
const ry = a => new M().makeRotationY(a)
const rz = a => new M().makeRotationZ(a)
const source = [
  [76, 21.8, 171.03, 2.63, 1, .514, 1.5, 4.55],
  [112, 20.5, 178.76, 2.37, -1, -.387, 1.24, 5.77],
  [147.5, 20.17, 188.46, 2.71, -1, -.667, 1.51, 6.39],
  [182.5, 20.3, 193.51, 2.92, 1, .252, 1.45, 6.89]
]
export const stacks = source.map(([station, foot, fire, length, side, yaw, arc, sink], i) => {
  const dir = new V(-sin(yaw) * side, cos(yaw) * side, 0)
  const heel = new V(station - midship, 0, foot)
  return {
    station, fire, length, side, yaw, arc, sink, dir, heel,
    cap: new V(station + 4.48 - midship, 0, 42.57),
    pivot: heel.clone().addScaledVector(dir, 2.82),
    end: fire + length, part: i < 2 ? 0 : 1,
  }
})
export function deckAt(t, ship, sim) {
  const { bank = 0, bow, stern } = disaster(sim(t))
  const [x,z,a] = ship ? stern : bow
  return ry(-a*rad).multiply(rx(bank*rad)).setPosition(x,0,z)
}
export function stackAt(s, t, deck, sim) {
  const {fire, end, length, arc, yaw, side, part, dir, pivot} = s
  if (t <= fire) return deck
  const u = min(1,(t-fire)/length), age = max(0,t-end)
  const pitch = age === 0 ? arc*(.128*u+.257*u*u+.615*u*u*u) :
    arc + arc*2.487/length*.338*(1-exp(-age/.338)) + .23*(1-exp(-age*.15))*sin(.85*age)
  const d = age ? deckAt(end, part, sim) : deck
  const anchor = pivot.clone().addScaledVector(dir, 2.69*u*u*u).applyMatrix4(d)
  const pose = d.clone().setPosition(0,0,0)
    .multiply(rz(yaw)).multiply(rx(-side*pitch)).multiply(rz(-yaw))
  if (age) {
    const past = pivot.clone().addScaledVector(dir,2.69).applyMatrix4(deckAt(end-.025, part, sim))
    const projected = dir.clone().transformDirection(d)
    const velocity = anchor.clone().sub(past).multiplyScalar(40).addScaledVector(projected, 2.69*3/length)
    const drag = (1-exp(-age*.64))/.64, coast = (1-exp(-age*.30))/.30
    anchor.addScaledVector(velocity, drag)
      .addScaledVector(new V(-.42, 1.81*side, -s.sink),age-drag)
      .addScaledVector(projected,4.33*(coast-drag))
    pose.premultiply(ry(.08*(age-drag))).premultiply(rz(.14*side*(age-coast)))
  }
  return pose.setPosition(anchor.sub(pivot.clone().applyMatrix4(pose)))
}
const up = new V(0,0,-1)
function makeLines(material) {
  const geometry = new T.BufferGeometry()
  const point = new T.BufferAttribute(new Float32Array(48*12*2*3),3)
  point.setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position', point)
  const mat = material || new T.LineBasicMaterial({
    color: 0x292e33, transparent: true, opacity: .51, depthWrite: false
  })
  const wire = new T.LineSegments(geometry, mat)
  wire.frustumCulled = false
  return wire
}
// Track the descending edge along the exposed barrel. The foot can
// be underwater before the lip, particularly on the second funnel.
// Keep the contact curve relative to its original editorial timestamp.
export function waterEntry(s,contact,sim){
  return Array.from({length:5},(_,i)=>{
    const axis=s.cap.clone().lerp(s.heel,i*(s === stacks[0] ? .176 : .131))
    const position=t=>axis.clone().applyMatrix4(stackAt(s,t,deckAt(t,s.part,sim),sim))
    let a=contact-.65,b=contact+.83
    for(let j=0;j<11;j++){
      const u=(a+b)*.5
      if(position(u).z>2.09)a=u
      else b=u
    }
    const t=(a+b)*.5,p=position(t)
    const speed=max(0,min(30,(position(t-.021).z-position(t+.021).z)/.042))
    return new T.Vector4(p.x,p.y,t-contact,speed)
  })
}
export function rigUptakes(pieces, decks, scene, sim, uniforms, material) {
  const wire = makeLines(material)
  const pos = wire.geometry.attributes.position
  scene.add(wire)
  pieces.forEach(part => {
    part.matrixAutoUpdate = false
    part.layers.enable(2)
    scene.add(part)
  })
  const paths = shrouds.map((row, k) => {
    const a = new V().fromArray(row), b = new V().fromArray(row,3)
    const i = Math.floor(k/12), s = stacks[i], j = k%12
    const snap = s.fire + s.length*((a.y*s.side>0?.59:.033)+.19*((j*239+i*167)%101)/101)
    const base = deckAt(snap, s.part, sim)
    const shift = a.clone().applyMatrix4(base).sub(b.clone().applyMatrix4(stackAt(s,snap,base,sim)))
    return {a,b,i,rest:a.distanceTo(b),snap,shift}
  })
  // A single point system is recycled for the four separate impacts.
  const breaks = stacks.map((s,i) => {
    const contact = s.end + [.034,-.19,-.24,-.29][i]
    const transform = stackAt(s,contact,deckAt(contact,s.part,sim),sim)
    return {contact, lip:s.cap.clone().applyMatrix4(transform), side:s.side, line:waterEntry(s,contact,sim)}
  })
  const a=new V(), b=new V(), delta=new V(), head=new V(), tip=new V(), trail=new V()
  function set(t) {
    const deck = decks.map(o => {o.updateMatrix();return o.matrix})
    for (let i=0; i<4; i++) {
      const q = pieces[i], s = stacks[i]
      const x = stackAt(s,t,deck[s.part],sim)
      q.matrix.copy(x)
      q.matrixWorldNeedsUpdate = true
      q.visible = t < 217
      const p = a.copy(s.cap).applyMatrix4(x)
      uniforms.stackTops.value[i].copy(p)
    }
    const hit = breaks.find(k=>t>=k.contact-.65 && t<k.contact+4.7)
    if(uniforms.sprayLine)for(let i=0;i<5;i++){
      const v=uniforms.sprayLine.value[i]
      if(hit)v.copy(hit.line[i])
      else v.set(0,0,0,0)
    }
    uniforms.splash.value.set(hit?.lip.x||0,hit?.lip.y||0,hit?t-hit.contact:-2,hit?.side||0)
    uniforms.take.value = t
    wire.visible = t < 204
    if (!wire.visible) return
    let n = 0
    for (let k = 0; k < paths.length; k++) {
      const {a: anchor,b:lug,i,rest,snap,shift} = paths[k]
      const s = stacks[i], age = t-snap
      if (t > s.end+7.4) continue
      a.copy(lug).applyMatrix4(pieces[i].matrix)
      if (age>0) {
        const rebound = exp(-age*.74)*sin((2.51+.26*(k%5))*age)
        const fall = trail.set(cos(2.71*k)*rebound,sin(2.71*k)*rebound,-1)
        fall.normalize().multiplyScalar(rest*(.89+.077*exp(-age*2)))
        b.copy(shift).lerp(fall,1-exp(-age*2.61)).add(a)
      } else b.copy(anchor).applyMatrix4(deck[s.part])
      delta.subVectors(b,a)
      const sag = .408*sqrt(max(0,rest*rest-delta.lengthSq()))
      const spring = age>0?exp(-age*.94)*sin(7*age):0
      const steps = t<=s.fire?1:12
      head.copy(a)
      for (let j=1;j<=steps;j++) {
        const u = j/steps
        tip.copy(a).addScaledVector(delta,u).addScaledVector(up,4*u*(1-u)*sag)
        tip.x += sin(Math.PI*u*2)*spring*.38
        pos.setXYZ(n++,head.x,head.y,head.z)
        pos.setXYZ(n++,tip.x,tip.y,tip.z)
        head.copy(tip)
      }
    }
    wire.geometry.setDrawRange(0,n)
    pos.needsUpdate=true
  }
  return set
}
