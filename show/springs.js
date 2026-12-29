import * as T from 'three'
import press from './pressure.glsl'
import { scars, mobileShift } from './bilge-data.mjs'
import { midship } from './descent.mjs'

// Six sprung plate seams, sampled on the actual starboard hull at 6 cm intervals.
// The dark backing, rolled lip and pale edge share a moving contact front.
export function seams(uniforms, quality) {
  const metal = [], facets = [], strips = [], sources = [], currents = []
  let state = 473, index = 0
  const rand = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
  for(const [a,b,y0,steps,z,width] of scars) {
    let mm=y0
    for(let j=0;j<z.length;j++,index++){
      const s=a+(b-a)*j/steps.length
      if(j)mm+=steps[j-1]
      const x=s-midship, y=(mm+(!quality&&mobileShift?mobileShift[index]:0))*.001+.022
      const h=z[j]*.001, w=width[j]*.001, start=metal.length/3
      const reach=.94+.39*rand(), shade=.69+.41*rand()
      for(const [u,v,r] of [[0,-.69,0],[0,.44,0],[reach,.49,.04],[.32,1.06,1.2],[0,1.9,.28]]){
        metal.push(x,y,h)
        facets.push(u*w,v*w,s,r*shade)
      }
      if(j)for(let k=0;k<4;k++){
        const p=start+k
        strips.push(p-5,p,p+1,p+1,p-4,p-5)
      }
      for(let k=0;k<(quality?7:4);k++){
        sources.push(x,y+.061,h)
        currents.push(s,rand(),rand(),rand())
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(metal,3))
  geo.setAttribute('flange',new T.Float32BufferAttribute(facets,4))
  geo.setIndex(strips)
  const split=new T.Mesh(geo,new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,
    vertexShader:press+`
      attribute vec4 flange;
      uniform vec3 iceGuide;
      varying float face,rangeToEye;
      void main(){
        vec3 p=collapsePlate(position);
        p.yz+=flange.xy*smoothstep(.0,.88,iceGuide.y-flange.z);
        vec4 view=modelViewMatrix*vec4(p,1.);
        face=flange.w;
        rangeToEye=length(view.xyz);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      varying float face,rangeToEye;
      void main(){
        vec3 metal=mix(vec3(.0012,.0031,.006),vec3(.072,.165,.19),face);
        float s=1.-exp(-rangeToEye*.029);
        gl_FragColor=vec4(mix(metal,vec3(.014,.077,.112),s),1.);
      }`,
  }))
  const gas=new T.BufferGeometry()
  gas.setAttribute('position',new T.Float32BufferAttribute(sources,3))
  gas.setAttribute('current',new T.Float32BufferAttribute(currents,4))
  const air=new T.Points(gas,new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:press+`
      attribute vec4 current;
      uniform float take,lens;
      uniform vec3 iceGuide;
      varying float trans;
      void main(){
        float age=fract(current.y+take*(.38+.34*current.w));
        float width=current.z,phase=current.w;
        float spread=sqrt(age);
        vec3 p=collapsePlate(position)+vec3(3.3*age*(1.+width)+.21*spread*sin(27.*age+phase*13.),
                    .08+spread*(.19+.58*phase+.14*cos(13.*age+width*19.)),
                    age*(3.19+.7*width));
        vec4 view=modelViewMatrix*vec4(p,1.);
        vec4 world=modelMatrix*vec4(p,1.);
        float size=(.011+.046*width*width)*lens/max(.12,-view.z);
        trans=smoothstep(.0,2.,iceGuide.y-current.x)*smoothstep(.0,.058,age)
             *(1.-smoothstep(-.41,.02,world.z))*(1.-smoothstep(.89,.997,age))
             *min(size*.71,1.)*(1.-smoothstep(24.,46.,-view.z));
        gl_PointSize=clamp(size,1.,14.);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      varying float trans;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float r=dot(p,p);
        float pearl=1.-smoothstep(.0,.32,dot(p-vec2(.24,-.23),p-vec2(.24,-.23)));
        float layer=(1.-smoothstep(.38,1.,r))*(.11+.41*r+.71*pearl);
        gl_FragColor=vec4(vec3(.38,.78,.91),layer*trans);
      }`,
  }))
  split.add(air)
  split.frustumCulled=air.frustumCulled=false
  return split
}
