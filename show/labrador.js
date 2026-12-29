import * as T from 'three'
import { berg, chips, survey } from './contact.mjs'
import { path, binary } from './io.js'
import water from './water.js'
import shadow from './key-shadow.glsl'
import ice from './ice.frag'
import press from './pressure.glsl'
import contact from './ice-contact.glsl'
import { layers } from './firn.mjs'

const front = press + contact + `
attribute vec4 face;
uniform highp sampler2D glacial;
uniform int detailStep;
uniform float sheetStride;
varying vec4 crust, transfer;
varying vec3 v,n,raw;
varying float occlusion;
void main(){
 vec3 N=vec3(face.xy,1.-abs(face.x)-abs(face.y));
 N.xy-=vec2(N.x>=0.?1.:-1.,N.y>=0.?1.:-1.)*max(-N.z,0.);
 n=normalize(N);occlusion=(face.z*127.+128.)/192.;
 // Both live topologies have a 32-row apron below the survey.
 int span=1088/detailStep;
 vec2 index=vec2(float((gl_VertexID%span)*detailStep),
                 float((gl_VertexID/span-32)*detailStep+32));
 vec2 size=vec2(textureSize(glacial,0));
 vec2 uv=(index/max(1.,sheetStride)+.5)/size;
 uv.y=clamp(uv.y,.5/size.y,.5-.5/size.y);
 crust=textureLod(glacial,uv,0.);
 transfer=textureLod(glacial,uv+vec2(0.,.5),0.);
 if(sheetStride<1.){
   crust=vec4(n*.5+.5,.5);
   float k=clamp(dot(n,normalize(vec3(-.319,-.907,.275))),0.,1.);
   transfer=vec4(clamp(.52*occlusion,0.,1.),k,.1+.64*k,.19+.51*k);
 }
 raw=position;
 v=bearOnShell((modelMatrix*vec4(raw,1.)).xyz);
 gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);
}`
const shardVS = `
varying vec3 point;
void main(){
 point=(instanceMatrix*vec4(position,1.)).xyz;
 gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
}`
const shardFS = `
varying vec3 point;
void main(){
 vec3 N=normalize(cross(dFdx(point),dFdy(point)));
 float s=max(0.,dot(N,normalize(vec3(-.18,-.46,.81))));
 gl_FragColor=vec4(vec3(.072,.137,.207)+vec3(.38,.48,.51)*s,1.);
}`
function splinters() {
  const geo = new T.BufferGeometry()
  geo.setAttribute(
    'position',
    new T.Float32BufferAttribute([1, 0, 0, -1, 0, 0, 0, 0.47, 0, 0, -0.3901, 0, 0, 0, 0.72], 3)
  )
  geo.setIndex([0, 2, 4, 2, 1, 4, 1, 3, 4, 3, 0, 4, 2, 0, 3, 2, 3, 1])
  const dust = new T.InstancedMesh(
    geo,
    new T.ShaderMaterial({ vertexShader: shardVS, fragmentShader: shardFS, side: T.DoubleSide }),
    1240
  )
  dust.instanceMatrix.setUsage(T.DynamicDrawUsage)
  dust.frustumCulled = false
  return dust
}
export function nightPath(file) {
  const prefix = location.pathname.endsWith('/review/depth.html') ? 'review/onboard/' : ''
  return prefix + path(file)
}
export const readIce = () => Promise.all([
  binary(nightPath('ice.bin.gz'), true),
  binary(nightPath('firn.gz'), true).catch(() => null),
])
export function floe(U, scene, shade, [data, transport]) {
  const step = Math.min(innerWidth, innerHeight) < 510 ? 2 : 1
  const { pos, triangles, shade: n } = survey(data, step)
  const { width, rows, stride, rgba } = layers(transport)
  const map = new T.DataTexture(rgba, width, rows*2)
  map.wrapS = T.RepeatWrapping
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(pos, 3))
  geo.setAttribute('face', new T.BufferAttribute(n, 4, true))
  geo.setIndex(new T.BufferAttribute(triangles, 1))
  const body = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: { ...U, glacial: { value: map }, detailStep: { value: step }, sheetStride: { value: stride } },
      vertexShader: front,
      fragmentShader: water + shadow + ice,
      side: T.DoubleSide,
    })
  )
  body.layers.enable(2)
  body.name = 'Floating ice'
  const proxy = new T.Mesh(geo, new T.ShaderMaterial({
    uniforms: body.material.uniforms, vertexShader: front,
    fragmentShader: 'void main(){gl_FragColor=vec4(0.);}',
    colorWrite: false, side: T.DoubleSide
  }))
  proxy.matrixAutoUpdate = false
  shade.scene.add(proxy)
  shade.casters.push([body, proxy])
  const spray = splinters()
  scene.add(body, spray)
  const v = new T.Vector3(),
    r = new T.Vector3(),
    s = new T.Vector3(),
    axis = new T.Vector3(0, 0, 1),
    matrix = new T.Matrix4()
  const emit = (x, y, z, a, theta, u, w, h) => {
    v.set(u - 0.5, w - 0.5, h - 0.5).normalize()
    r.crossVectors(v, axis).normalize().applyAxisAngle(v, theta)
    s.crossVectors(r, v)
    matrix.makeBasis(r.multiplyScalar(a), s.multiplyScalar(a), v.multiplyScalar(a))
    matrix.setPosition(x, y, z)
    spray.setMatrixAt(spray.count++, matrix)
  }
  function pose(t) {
    body.visible = t >= 0 && t < 17
    spray.visible = false
    if (!body.visible) return
    body.position.set(...berg(t))
    spray.count = 0
    chips(t, emit)
    if (spray.count) {
      spray.visible = true
      spray.instanceMatrix.needsUpdate = true
    }
  }
  pose(-1)
  return { body, spray, pose }
}
