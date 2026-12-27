import { breadth, envelope } from './contact.mjs'
import { midship, fade } from './descent.mjs'
const {min,max,exp,sin}=Math
// Born at the surveyed station, never on the camera plane. The slow plume
// and the broken sheet have different drag; the large drops fall ballistically.
// Stable birth times let reverse seeking traverse the exact same spray.
export function launch(quality,emit) {
  let state=328615
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  let id=0
  for(const [type,count] of [[0,quality?1868:1058],[1,quality?4181:2608],[2,quality?13097:7649]]) {
    for(let i=0;i<count;i++){
      const t=5.505+(i+random())*7.615/count
      const [ice,station,gap]=envelope(t)
      const energy=fade(t,5.49,5.76)*(1-fade(t,12.36,13.18))*(1-fade(gap,.02,.71))
      const r=random(),s=random(),k=random(),v=random(),colour=random()
      const pulse=.82+.21*sin(8.21*t)+.147*sin(19.37*t)+.082*sin(37.4*t)
      const aft=i%6<2
      const spout=!aft && i%4===0
      // Intermittent releases as a wave crosses the pressure ridge. Each
      // detachment keeps the impulse and direction at the instant of birth.
      const lift=sin((t-7.416)*4.684+.31*sin(t*2.41))
      const push=.48+.361*lift+.156*sin(8.18*t+2.114)
      const fan=sin((t-7.87)*6.71+.75*sin(3.47*t))
      const x=station+(aft?3.37+20.16*r*r:spout?5.74*r+.96+1.46*fan:7.35*r-1.01)
      const at= min(100,max(.02,x))
      const y=breadth(at)
      const gapSize=min(.74+max(.0,x-station)*.19,max(.46,ice-16.31-y))
      const floor=.37+(1.39-.813*Number(aft))*energy*random()+(spout?1.74*min(1,pulse)*s:.0)
      const force=(.63+random()*.45)*max(.51,min(1.26,pulse))
      const power=force*energy
      const jets=aft?.54:1.
      const speed=(type===0?2.2+4.37*k:type===1?2.1+6.42*k:3.61+9.32*k)*jets*force
      const vertical=spout?(.616+.398*push)*(type===0?10.37+3.61*k:type===1?11.18+3.8*k:11.61+4.1*k):speed
      const velocity=spout?8.63+5.86*v+2.14*fan:5.51+7.54*v
      const sideways=(spout?1.18+.98*fan:.12)+2.82*(random()-.36)+max(.0,breadth(at+.941)-y)*velocity
      const drift=sideways<=4?sideways:4+2.1*Math.tanh((sideways-4)/2.1)
      const span=type===0?.63+.839*s:type===1?.111+.367*s*s:.007+.043*s**4
      emit(id++,[x-midship,y+gapSize*(.089+.97*s),floor,t],
           [velocity,drift,vertical,type],[span,random(),power*(spout?.71+.53*push:1),colour])
    }
  }
  return id
}
export function trajectory(p,vel,grain,at) {
  const dt=at-p[3], fog=vel[3]===0, loose=vel[3]===1
  const drag=fog?1.71:loose?.46:.112
  const tau=(1-exp(-drag*dt))/drag
  const x=p[0]+11.2*dt+(vel[0]-11.2)*tau
  const y=p[1]+vel[1]*tau+(fog?.29:.09)*dt*sin(4*dt+grain[1]*6.283)
  const z=p[2]+vel[2]*tau-(fog?1.39:4.905)*dt*dt
  return [x,y,z]
}
