import * as T from 'three'
import snell from './snell.glsl'

// The bottom webs, the slack stays and the loose plates share the
// refraction of the rigged hull, including in a manual orbit. Do not
// offset the true transforms used by the descent integrator.
export function flotsam(U, tint, opacity=1){
  return new T.ShaderMaterial({
    uniforms: { ...U, tint: { value: new T.Color(tint) }, opacity: { value: opacity } },
    transparent: opacity < 1,
    depthWrite: opacity === 1,
    vertexShader: snell + `
      varying float depthCue;
      void main() {
        vec4 placement=vec4(position,1.);
        #ifdef USE_INSTANCING
        placement=instanceMatrix*placement;
        #endif
        vec3 p=(modelMatrix*placement).xyz;
        depthCue=max(0.,-p.z)*smoothstep(2.,12.,cameraPosition.z)*(1.-sectionPlane.y);
        gl_Position=projectionMatrix*viewMatrix*vec4(apparent(p),1.);
      }`,
    fragmentShader: `
      uniform vec3 tint;
      uniform float opacity;
      varying float depthCue;
      void main() {
        vec3 beer=exp(-vec3(.052,.026,.021)*depthCue);
        gl_FragColor=vec4(mix(vec3(.0027,.0074,.014),tint,beer),opacity);
      }`,
  })
}
