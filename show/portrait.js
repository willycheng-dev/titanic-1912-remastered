import {silhouette} from './frame-water.js'
import {berg} from './contact.mjs'
const {sin,cos,abs,max,min,tan,sqrt} = Math
const rad=Math.PI/180
// Stations are surveyed on the ship. Apply the same rotating halves and
// heel as the live model before measuring the perspective envelope.
export function landmarkCloud(t,poses,bank=0){
  const out=[], b=bank*rad
  for (let i=0;i<2;i++){
    const [x,z,a]=poses[i], c=cos(a*rad),s=sin(a*rad)
    for(const [u,w,h] of silhouette[i]){
      for(let dir=-1;dir<=1;dir+=2){
        const y=dir*w*cos(b)-h*sin(b), top=h*cos(b)+dir*w*sin(b)
        out.push([x+u*c-top*s,y,z+u*s+top*c])
      }
    }
  }
  if(t<151.22){
    const [x,y,z]=berg(t-146.22)
    // Cross-section of the visible mass of the iceberg, waterline first.
    for(const [i,j,h] of [[-31,0,1],[-23,-13,5],[-23,13,3],[0,-18,1],[0,20,2],[24,13,2],[24,-10,2],[33,0,1],[-6,-3,32]])
      out.push([x+i,y+j,z+h])
  }
  return out
}
// Solve the two half-spaces on the left and right edge of the gate.
// Translating the camera and focus laterally keeps roll and the waterline
// height. Zoom and yaw are applied *after* the framing solve so the
// visitor can always turn away, get closer and return to the master shot.
export function portraitGate(shot,t,aspect,m,poses,bank){
  if(aspect>=1.61||![146.22,163.22,179.22].includes(shot))return m
  const {at,yaw,pitch,d,roll,lens}=m
  const blend=min(1,(1.61-aspect)/.703)
  const w=blend*blend*(3-2*blend)
  const aerial=shot===179.22
  const c=cos(yaw),s=sin(yaw),r=sin(roll),b=cos(roll)
  // The breakup is a crane shot. Preserve its elevated angle instead of
  // flattening the submerged half into the horizon on upright displays.
  const tilt=aerial?Math.atan2(sin(pitch),cos(pitch)/Math.pow(Math.max(1,(40/17)/aspect),.44)):pitch
  const delta=d*sin(pitch)
  const samples=landmarkCloud(t,poses,bank).map(([x,y,z])=>{
    x-=at[0];y-=at[1]
    return [y*s-x*c,x*s+y*c,z-at[2]]
  })
  const limit=tan(lens*.5*rad)
  const gate=limit*aspect*(aerial?.877:.897)
  let dist=d, shift=0
  for(let pass=0;pass<5;pass++){
    const h=aerial?sin(tilt):delta/dist, g=sqrt(max(.01,1-h*h))
    let left=0,right=0,vertical=0
    for(const [x,y,z] of samples){
      const f=y*g+z*h,up=z*g-y*h
      const a=(x*b+up*r)/gate
      right=max(right,f+a)
      left=max(left,f-a)
      vertical=max(vertical,f+abs(up*b-(x-shift)*r)/(.812*limit))
    }
    const mid=.5*(right+left)
    // Smooth the switch between horizontal and vertical coverage.
    dist=.5*(mid+vertical+Math.hypot(mid-vertical,6.4))
    shift=gate*(right-left)*.5/b
  }
  const stop=d+(dist-d)*w
  return {...m,at:[at[0]-shift*c*w,at[1]+shift*s*w,at[2]],d:stop,pitch:aerial?pitch+(tilt-pitch)*w:Math.asin(delta/stop)}
}
