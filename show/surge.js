import * as T from 'three'
import { launch } from './blowback.mjs'
import vertexShader from './blowback.vert'
import fragmentShader from './blowback.frag'
export function pressureJet(U,quality){
  const quad=new T.InstancedBufferGeometry()
  quad.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
  quad.setIndex([0,1,2,0,2,3])
  const points=[],velocity=[],grain=[]
  quad.instanceCount=launch(quality,(n,a,v,g)=>{
    points.push(...a)
    velocity.push(...v)
    grain.push(...g)
  })
  for(const [key,data] of [['launchPoint',points],['initialFlow',velocity],['grit',grain]]){
    quad.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(data),4))
  }
  const material=new T.ShaderMaterial({
    uniforms:U,vertexShader,fragmentShader,depthWrite:false,transparent:true
  })
  const spray=new T.Mesh(quad,material)
  spray.renderOrder=3.1
  spray.frustumCulled=false
  spray.visible=false
  return spray
}
