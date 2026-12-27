// A seekable orbital camera cannot depend on a previous "good" pose.
// Hold the focus and find a safe radius along this bearing, in the same
// local coordinates as the two hinged hull meshes. Units are metres.
import { shell } from './clearance-data.mjs'
import { midship } from './lines.mjs'
const { min, max, sin, cos, abs, hypot, sqrt } = Math
const rad=Math.PI/180
const blendMax = (a,b,r) => {
  const k=max(0,r-abs(a-b))
  return max(a,b)+.25*k*k/r
}
// The support planes bound all seven desktop and phone ship meshes.
// Round away from an exterior point of interest too, so a sightline
// parallel to a side never teleports between the front and rear wall.
function exit(x,y,z,dx,dy,dz,side,pad) {
  let first=Infinity, next=Infinity
  for (let i=0; i<shell.length; i++) {
    const p=shell[i], ax=p[0],ay=p[1],az=p[2]
    const angle=dx*ax+dy*ay+dz*az
    if(angle<=1e-6) continue
    const h=side===0?max(p[3],p[4]):p[side]
    const distance=max(pad,h-x*ax-y*ay-z*az+pad)/angle
    if(distance<first){next=first;first=distance}
    else if(distance<next)next=distance
  }
  // Slight extra breathing room through a corner. Both branches meet.
  const blend=1.1*pad
  return first+.25*blend*(1-max(0,1-(next-first)/blend)**2)
}
function transformed(target,v,pose,bank,side,pad){
  const a=pose[2]*rad,c=cos(a),s=sin(a)
  const b=bank*rad,g=cos(b),f=sin(b)
  const x=target[0]-pose[0],y=target[1],z=target[2]-pose[1]
  const h=z*c-x*s,dh=v[2]*c-v[0]*s
  return exit(x*c+z*s,y*g+h*f,h*g-y*f,v[0]*c+v[2]*s,v[1]*g+dh*f,dh*g-v[1]*f,side,pad)
}
export function nightRadius(target,v,bow,stern,bank,ice,range){
  // Each material is tested in its own rest frame. Empty space between the
  // two decks after seabed touchdown remains explorable.
  const pad=1.72
  const a=transformed(target,v,bow,bank,3,pad)
  const b=transformed(target,v,stern,bank,4,pad)
  let safe=blendMax(a,b,1.2)
  if(ice) {
    const q=exit(target[0]-ice[0],target[1]-ice[1],target[2]-ice[2],...v,5,.92)
    safe=blendMax(safe,q,1.15)
  }
  return blendMax(range,safe,min(2.12,range*.086))
}
// Orbit around the chain without flying through the iron blocks or deck.
// At this scale the lens can take up the rest of a pinch rather than
// dollying the camera between the links or out through a bollard.
function chain(target,v,d) {
  const r=-blendMax(-2.06,-blendMax(.58,d,.09),.17)
  const [x,y,z]=target.map((c,j)=>c+r*v[j])
  const chain=15.29-.34*max(0,abs(abs(y)-1.295)-.34)
  const post=15.941-.884*max(0,abs(abs(y)-2.63)-.56)
  const eye=[x,y,blendMax(z,max(15.093,post,chain),.063)]
  return {eye,ratio:min(1.63,max(.56,d/r))}
}
export function orbitEye(id,target,ray,d){
  if(id===3) return chain(target,ray,d)
  const x=target[0]-midship,y=target[1],z=target[2]
  const pad=1.72
  let range=blendMax(d,exit(x,y,z,...ray,0,pad),min(2.16,.074*d))
  let eye=target.map((c,j)=>c+range*ray[j])
  if(eye[2]<.67) {
    // The upper pitch stop is measured from the waterline, not from the
    // target. Keep looking at the ship even when the user's finger travels
    // farther. Holding the initial pitch and just lifting the eye loses it.
    const h=.67, length=hypot(ray[0],ray[1])||1
    const u=ray[0]/length, v=ray[1]/length
    const reach=exit(x,y,h,u,v,0,0,pad)
    const r=blendMax(sqrt(max(0,d*d-(z-h)**2)),reach,min(2.16,.074*d))
    eye=[target[0]+u*r,target[1]+v*r,h]
  }
  return {eye,ratio:1}
}
