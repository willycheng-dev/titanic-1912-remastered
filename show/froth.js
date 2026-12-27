import * as T from 'three'
import { vents, sampleLog, stations } from './entrained.mjs'
import { rad } from './descent.mjs'
import vertexShader from './froth.vert'
import fragmentShader from './froth.frag'

// Two scales in one buffer. A sparse, optically dense trail of fine
// entrained bubbles and a population of discrete specular globules.
export function aeration(U,sim,quality){
  const rows=vents()
  const n=quality?31:21, fine=quality?142:77, total=(fine+n)*rows.length
  const place=new Float32Array(3*total), phase=new Float32Array(4*total)
  let at=0, seed=21465
  const next=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  for(const [packet,count] of [[true,n],[false,fine]]){
    for(const pos of rows){
      for(let i=0;i<count;i++){
        place.set(pos,at*3)
        phase.set([(i+next())/count,next(),next(),(packet?-1:1)*(.002+.997*next())],at*4)
        at++
      }
    }
  }
  const history=()=>({value:Array.from({length:stations},()=>new T.Vector3())})
  const pastFwd=history(),pastAft=history()
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(place,3))
  g.setAttribute('phase',new T.BufferAttribute(phase,4))
  const mat=new T.ShaderMaterial({
    uniforms:{...U,pastFwd,pastAft,density:{value:quality?.77:1.14}},
    defines:{STOPS:stations},
    vertexShader,fragmentShader,transparent:true,depthWrite:false
  })
  const o=new T.Points(g,mat)
  o.frustumCulled=false
  o.renderOrder=1.11
  const store=(i,b,s)=>{
    pastFwd.value[i].set(b[0],b[1],b[2]*rad)
    pastAft.value[i].set(s[0],s[1],s[2]*rad)
  }
  let last=-1
  o.pose=t=>{
    o.visible=t>=201&&t<242.6
    if(o.visible && last!==t){
      sampleLog(t,sim,store)
      last=t
    }
  }
  return o
}
