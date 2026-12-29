import {portraitGate} from './portrait.js'
// Film-matched focal points for interactive viewing. Deltas in yaw,
// elevation and zoom remain independent of the playhead and survive seeks.
const shots = [
  [146.22,151.22,[-179,213,24],[-215,86,6],[-98,0,11],[-139,6,13],40,32,-1,1],
  [163.22,167.62,[-196,50,8],[-111,121,2.14],[-96,0,16],[-22,0,19],35,31,-.8,.7],
  [167.62,171.22,[22,130,2.46],[-36,152,6.4],[-16,0,21],[0,0,23],33,30,0,0],
  [171.22,174.86,[-99,44,6.48],[-50,42,3.18],[-60,2,12],[-70,17,5],42,54,1.2,-3.1],
  [174.86,179.22,[174,80,3.75],[116,124,6.85],[102,0,30.25],[73,0,36.19],40,41,-1,.67],
  [179.22,186.72,[66,228,75],[-66,193,154],[7,0,18],[-3,0,-20],37.18,38.1,-1.68,-4.81],
  [197.1,201,[-68,116,3.72],[31,78,2.54],[0,0,25.6],[0,0,15.2],36.6,37,-1.3,.21],
]
const rad = Math.PI / 180
export function seaLenses(t, aspect, orbit, tilt, zoom, stern, bow=stern, bank=0) {
  const take = shots.find(([a,b])=>a<=t && t<b)
  if(!take) return null
  const [a,b,p,q,r,s,f,g,ra,rb] = take
  const u = (t-a)/(b-a), v = .7*u+.3*u*u*(3-2*u)
  const arc = Math.sin(Math.PI*v)
  const eye = p.map((x,i)=>x+(q[i]-x)*v)
  const at = r.map((x,i)=>x+(s[i]-x)*v)
  let fov = f+(g-f)*v
  let roll = ra+(rb-ra)*v
  if(a===146.22){
    eye[0]-=18*arc
    eye[1]+=10*arc
    eye[2]+=3*arc
  } else if(a===167.62)roll=.4*Math.sin(t*1.2)
  else if(a===174.86)at[2]+=1.33*arc
  else if(a===179.22){
    eye[1]+=18*arc
    eye[2]+=7*arc
    // The keel opens 28 m aft of the centre. Track the exposed plating
    // as it submerges, with an offset towards the lanterns on the aft lip.
    const c=Math.cos(stern[2]*rad),h=Math.sin(stern[2]*rad)
    at[0]=stern[0]+28*c-8*h+3.6*arc
    at[2]=stern[1]+28*h+8*c+1.55*arc
    roll-=.65*arc
  } else if(a===197.1){
    at[0]=stern[0]+132.45*Math.cos(stern[2]*rad)-7*Math.sin(stern[2]*rad)-4
    at[2]+=4.75*arc
    fov+=1.56*arc
  }
  const ratio = Math.max(1, (40/17)/aspect)
  const hero = a===174.86 || a===197.1
  // Pull horizontally, preserving the eye height above the waves on an
  // upright phone. Never move the camera below the water just to fit.
  const back = Math.pow(ratio, hero ? .12 : .44)
  const dx=(eye[0]-at[0])*back,dy=(eye[1]-at[1])*back,dz=eye[2]-at[2]
  const flat=Math.hypot(dx,dy)
  const yaw=Math.atan2(dx,dy)
  const full=Math.hypot(flat,dz)
  const pitch=Math.asin(Math.max(-.92,Math.min(.92,dz/full)))
  const lens=Math.min(81,Math.atan(Math.tan(.5*fov*rad)*Math.pow(ratio,hero ? .27 : .45))*2/rad)
  const m=portraitGate(a,t,aspect,{at,yaw,pitch,d:full,lens,roll:roll*rad},[bow,stern],bank)
  const range=zoom*m.d
  const elevation=Math.asin(Math.max(-.92,Math.min(.92,Math.sin(m.pitch)/Math.max(1,zoom))))
  return {...m,yaw:m.yaw+orbit,pitch:elevation+tilt,d:range}
}
