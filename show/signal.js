import * as T from 'three'
import { sendSignal, electricArc } from './signals.mjs'

export function whiteStars(uniforms) {
  const g = new T.BufferGeometry()
  const point = new T.BufferAttribute(new Float32Array(768 * 3), 3)
  const ink = new T.BufferAttribute(new Float32Array(768 * 4), 4)
  g.setAttribute('position', point)
  g.setAttribute('flame', ink)
  const mat = new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `
      attribute vec4 flame;
      uniform float lens;
      varying vec3 radiant;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*v;
        float d=2.*flame.a*lens/max(.05,-v.z);
        gl_PointSize=clamp(d,2.1,240.);
        float f=min(1.,d/2.1);
        radiant=flame.rgb*f*f*smoothstep(-3.,1.,cameraPosition.z);
      }`,
    fragmentShader: `
      varying vec3 radiant;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        gl_FragColor=vec4(radiant*exp(-7.8*dot(p,p)),1.);
      }`,
  })
  const points = new T.Points(g,mat)
  points.frustumCulled = false
  points.renderOrder = 4
  let count = 0
  function emit(x,y,z,r,R,G,B) {
    point.setXYZ(count,x,y,z)
    ink.setXYZW(count,R,G,B,r)
    count++
  }
  points.pose = t => {
    count = 0
    sendSignal(t,uniforms.distress.value,emit)
    electricArc(t,uniforms.aft.value,uniforms.fault.value,emit)
    points.visible = count !== 0
    if (count) {
      g.setDrawRange(0,count)
      point.needsUpdate = ink.needsUpdate = true
    }
  }
  return points
}
