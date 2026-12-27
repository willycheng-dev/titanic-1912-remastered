import * as T from 'three'
import { rad, disaster, support, joint, touchdown } from './descent.mjs'
import depth from './key-shadow.glsl'
import sediment from './settlement.vert'
import fragmentShader from './settlement.frag'

// First the small zone under the stem, then stations along the two keels.
// Spatial addresses and launch delays are permanent, including after a seek.
export function settlement(U,sim,quality){
  let seed=765
  const r=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const sizes=quality?[872,3100,1500,1260]:[563,1590,970,790]
  const n=sizes.reduce((a,b)=>a+b)
  let j=0
  const origin=new Float32Array(3*n),local=new Float32Array(4*n)
  for(let type=0;type<4;type++)for(let i=0;i<sizes[type];i++){
    origin.set([(i+r())/sizes[type],r(),type],3*j)
    local.set([r(),r(),r(),r()],4*j++)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(origin,3))
  g.setAttribute('local',new T.BufferAttribute(local,4))
  const prevBow={value:new T.Vector3()}, prevStern={value:new T.Vector3()}
  const first=disaster(touchdown).bow
  const x0=joint(first)[0]+support(first[2])[1]
  const mat=new T.ShaderMaterial({
    uniforms:{...U,prevBow,prevStern,rootX:{value:x0},scaleCover:{value:quality?.73:1.13}},
    vertexShader:depth+'\n'+sediment,
    fragmentShader,transparent:true,depthWrite:false
  })
  const o=new T.Points(g,mat)
  o.frustumCulled=false
  o.renderOrder=1.17
  o.pose=t=>{
    o.visible=t>238.936
    if(!o.visible)return
    const {bow:b,stern:s}=disaster(sim(t-.52))
    prevBow.value.set(b[0],b[1],b[2]*rad)
    prevStern.value.set(s[0],s[1],s[2]*rad)
  }
  return o
}
