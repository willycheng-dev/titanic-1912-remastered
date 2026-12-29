import * as T from 'three'
import { lights } from './scuttles.mjs'
import { midship, fracture } from './descent.mjs'
import vertexShader from './portlight.vert'
import glazing from './portlight.frag'
import water from './water.js'
import tear from './tear.glsl'

// A raised, rolled flange around a recessed luminous pane. Use each
// frame's two nonorthogonal semi-axes so it fits a curved bow and counter.
export function ports(part, U, film) {
  const p = [],
    f = [],
    count = film ? 40 : 24
  const profile = [
    [0.0, 0.011],
    [0.912, 0.011],
    [1.025, 0.026],
    [1.124, 0.031],
    [1.196, 0.012],
  ]
  p.push(0, 0, profile[0][1])
  for (const [r, z] of profile.slice(1)) {
    const a = p.length / 3
    for (let i = 0; i < count; i++) {
      const angle = (2 * Math.PI * i) / count
      p.push(Math.cos(angle) * r, Math.sin(angle) * r, z)
      const j = a + i,
        h = a + ((i + 1) % count)
      if (a === 1) f.push(0, j, h)
      else f.push(j - count, j, h, h, h - count, j - count)
    }
  }
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setIndex(f)
  const spots = [],
    major = [],
    minor = []
  for (const row of lights)
    for (const s of [-1, 1]) {
      const [x, y, z, u, v, w, r, t, b] = row.map((value) => value * 1e-5)
      if ((x - midship - fracture) * part < -1.46) continue
      spots.push(x - midship, y * s, z)
      major.push(u, v * s, w)
      minor.push(r, t * s, b)
    }
  g.instanceCount = spots.length / 3
  const attr = (key, data) =>
    g.setAttribute(key, new T.InstancedBufferAttribute(new Float32Array(data), 3))
  attr('centre', spots)
  attr('major', major)
  attr('minor', minor)
  const obj = new T.Mesh(
    g,
    new T.ShaderMaterial({
      vertexShader,
      fragmentShader: water + tear + glazing,
      uniforms: { ...U, part: { value: part } },
      side: T.DoubleSide,
      forceSinglePass: true,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetUnits: -1,
      polygonOffsetFactor: -0.19,
    })
  )
  obj.frustumCulled = false
  obj.layers.enable(2)
  return obj
}

// After power loss the aperture, recess and rolled lip are still there.
// Reuse the exact shipyard frames. A water-filtered ellipse is sufficient
// at these distances, so each light only needs two triangles on the way down.
export function deadlights(outer,U,part) {
  const g=new T.InstancedBufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
  g.setIndex([0,1,2,0,2,3])
  for (const key of ['centre','major','minor'])
    g.setAttribute(key,outer.geometry.getAttribute(key))
  g.instanceCount=outer.geometry.instanceCount
  const o=new T.Mesh(g,new T.ShaderMaterial({
    uniforms:{...U,part:{value:part}},
    vertexShader:`attribute vec3 centre,major,minor;
      uniform float lens,part;
      varying vec2 pane;
      varying float rim,scale,weight,visibility;
      void main(){
        vec3 normalAt=normalize(cross(minor,major))*sign(centre.y);
        vec3 anchor=(modelMatrix*vec4(centre,1.)).xyz;
        vec3 direction=normalize(mat3(modelMatrix)*normalAt);
        vec3 eye=cameraPosition-anchor;
        float facing=dot(eye,direction)/max(.1,length(eye));
        float pixel=length(major)*lens/max(1.,length(eye));
        scale=clamp(.83/max(.1,pixel),1.,2.51);
        pane=position.xy*(scale*1.35);
        vec3 p=centre+major*pane.x+minor*pane.y+normalAt*.028;
        vec4 clip=projectionMatrix*modelViewMatrix*vec4(p,1.);
        float front=smoothstep(.01,.32,facing);
        visibility=front*smoothstep(.085,.41,pixel)*smoothstep(.12,5.,-cameraPosition.z);
        rim=.17+.83*max(0.,direction.z*.53+.61*facing);
        weight=1./(scale*scale);
        gl_Position=visibility>.001&&(centre.x-28.)*part>0.?clip:vec4(5.,5.,5.,1.);
      }`,
    fragmentShader:`
      varying vec2 pane;
      varying float rim,scale,weight,visibility;
      void main(){
        float radius=length(pane);
        float f=clamp(.51*fwidth(radius),.03,.82);
        float wet=1.-smoothstep(.94-f,1.14+f,radius/scale);
        float lip=smoothstep(.81-f,.992+f,radius)*(1.-smoothstep(1.04-f,1.24+f,radius));
        float key=pow(max(.0,clamp(-pane.y+.29*pane.x,0.,1.)),4.);
        vec3 aperture=vec3(.00072,.0024,.0041);
        vec3 steel=vec3(.054,.103,.133)*rim*(.43+1.36*key);
        vec3 pigment=mix(aperture,steel,lip*weight);
        gl_FragColor=vec4(pigment,wet*weight*visibility);
      }`,
    polygonOffset:true, polygonOffsetUnits:-2,polygonOffsetFactor:-.07,
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true
  }))
  o.frustumCulled=false
  o.renderOrder=.81
  return o
}
