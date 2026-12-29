import { before, leadIn, inbound, lens, envelope, berg, breadth } from './contact.mjs'
import { nightRadius } from './clearance.mjs'
import { floe, readIce, nightPath } from './labrador.js'
import { settlement } from './settlement.js'
import { aeration } from './froth.js'
import { pressureJet } from './surge.js'
import { sampleLog, stations } from './entrained.mjs'
import { flotsam } from './flotsam.js'
import snell from './snell.glsl'
import { rigUptakes } from './uptakes.mjs'
import { ports, deadlights } from './portlights.js'
import { seams } from './springs.js'
import { Eclipse } from './eclipse.js'
import shadow from './key-shadow.glsl'
import * as T from 'three'
import { decode } from './yard.js'
import { disaster, bed, end, fade, rad, joint, opening, touchdown, passing } from './descent.mjs'
import { sections, framework } from './subframe.js'
import { profileFrame } from './rangefinder.mjs'
import { seaLenses } from './sea-lenses.js'
import { frameWater, overview, underKeel } from './frame-water.js'
import { SilverWater } from './mirror-sea.js'
import { Lantern } from './lantern.js'
import water from './water.js'
import { Seas } from './spectral.js'
import coefficients from './transport.glsl'
import weather from './sea-light.glsl'
import { decoded, path } from './io.js'
const nightDome = coefficients + '\n' + weather
import skyFragment from './firmament.frag'
import column from './column.glsl'
import { starfield } from './starfield.js'
import { whiteStars } from './signal.js'
import { counterView, onCounter } from './counter.mjs'
import gauze from './gauze.glsl'
import waveFragment from './surface.frag'
import crests from './crests.glsl'
import banks from './banks.glsl'
import fromBelow from './underside.frag'
import dustVert from './drift.vert'
import dustFrag from './drift.frag'
import { NightPrint, solidLayer } from './night-looks.js'
const $ = (s) => document.querySelector(s),
  { sin, cos, abs, max, min } = Math
const clamp = T.MathUtils.clamp
const value = (x) => ({ value: x }),
  vector = () => value(new T.Vector3())
const skyVS =
  'varying vec3 aim; void main(){vec3 a=vec3(position.xy/vec2(projectionMatrix[0][0],projectionMatrix[1][1]),-1.);aim=a*mat3(viewMatrix);gl_Position=vec4(position.xy,.999999,1.);}'
const surfaceVS =
  water +
  `
  varying vec3 q;
  uniform vec3 focusWater;
  attribute vec2 gate;
  void main(){
    q=position;
    if(focusWater.z>0.){
      vec2 uv=gate, cube=uv*uv*uv, u6=cube*cube;
      vec2 dense=focusWater.xy+uv*vec2(29.,12.)+cube*vec2(74.,34.)
                 +u6*uv*vec2(263.,137.)+u6*u6*uv*vec2(5190.,4900.);
      q.xy=mix(q.xy,dense,focusWater.z);
    }
    q.z=altitude(q.xy);
    gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
  }`
function sheet(U, bottom, fine = false) {
  const material = new T.ShaderMaterial({
    uniforms: { ...U, seabed: value(bottom) },
    transparent: !bottom,
    depthWrite: bottom,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: bottom ? water + banks : surfaceVS,
    fragmentShader: water + nightDome + shadow + crests + waveFragment,
  })
  const g = bottom ? new T.PlaneGeometry(2, 2, fine ? 394 : 218, fine ? 238 : 146) : new T.PlaneGeometry(2, 2, fine ? 423 : 266, fine ? 295 : 192)
  if (bottom) {
    // Concentrate samples at the contact patch. Resolve long ridges through
    // the spill light, then let the pitch open out behind the extinction distance.
    const a = g.attributes.position
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i), y = a.getY(i)
      a.setXY(i, -114 + x * 214 + x ** 17 * 1490, y * 88 + y ** 11 * 1490)
    }
  } else {
    // A second parametrisation concentrates the existing vertices at the
    // advancing water gap. The vertex and draw counts stay fixed.
    g.setAttribute('gate', g.attributes.uv.clone())
    const gate = g.attributes.gate
    const a = g.attributes.position
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i),
        y = a.getY(i)
      gate.setXY(i,x,y)
      a.setXY(i, x * 374 + Math.pow(x, 15) * 5190, y * 186 + Math.pow(y, 13) * 4900)
    }
  }
  const o = new T.Mesh(g, material)
  o.position.z = bottom ? -bed : 0
  o.renderOrder = bottom ? 0 : 2
  o.frustumCulled = false
  return o
}
function dust(U, type, count, primary, rng) {
  const g = new T.BufferGeometry()
  for (const [name, k] of [
    ['position', 3],
    ['mass', 4],
    ['drift', 3],
  ]) {
    const a = new Float32Array(count * k)
    if (name !== 'position') for (let j = 0; j < a.length; j++) a[j] = rng()
    g.setAttribute(name, new T.BufferAttribute(a, k))
  }
  const material = new T.ShaderMaterial({
    uniforms: { ...U, type: value(type), opacity: value(0), primary: value(new T.Vector3(...primary)) },
    defines: { STOPS: stations },
    vertexShader: snell + '\n' + dustVert,
    fragmentShader: water + dustFrag,
    transparent: true,
    depthWrite: false,
  })
  const o = new T.Points(g, material)
  o.frustumCulled = false
  o.renderOrder = type > 1 ? 3 : 1
  o.set = (x) => {
    o.visible = x > 0.0001
    material.uniforms.opacity.value = x
  }
  return o
}
export async function seaStage(canvas, quality, sim) {
  const check = new URLSearchParams(location.search).has('check'),
    film = false
  let view = 0,
    spin = 0,
    tilt = 0,
    zoom = 1,
    time = 0,
    screenScale = 1
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    preserveDrawingBuffer: check,
    powerPreference: 'high-performance',
  })
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(46, 1, 0.65, 12500)
  cam.up.set(0, 0, 1)
  const lantern = new Lantern(renderer, quality)
  // As on deck, keep only the two wave fields enclosing this instant.
  // Do not spend FFT work on the abyssal descent.
  const shelf = new Seas()
  const texels = new Uint8Array(64*64*4*6)
  texels.fill(128)
  const chart = new T.DataArrayTexture(texels, 64, 64, 6)
  chart.wrapS = chart.wrapT = T.RepeatWrapping
  chart.minFilter = T.LinearMipmapLinearFilter
  chart.magFilter = T.LinearFilter
  chart.generateMipmaps = true
  chart.needsUpdate = true
  const U = {
    launchedBow: value(Array.from({length:stations},()=>new T.Vector3())),
    launchedStern: value(Array.from({length:stations},()=>new T.Vector3())),
    bands: value(chart),
    tween: value(0),
    sectionPlane: value(new T.Vector2()),
    tm: value(0),
    take: value(0),
    stackTops: value(Array.from({length:4}, () => new T.Vector3())),
    splash: value(new T.Vector4()),
    sprayLine: value(Array.from({length:5}, () => new T.Vector4())),
    distress: value(new T.Vector4()),
    fault: value(new T.Vector4()),
    iceGuide: value(new T.Vector3()),
    beamTable: value(null),
    bearingLoad: value(new T.Vector3(-200,0,0)),
    sluice: value(new T.Vector4(0,0,0,0)),
    focusWater: value(new T.Vector3()),
    plumb: value(10.5),
    black: value(0),
    waterEye: value(0),
    underside: value(0),
    watch: vector(),
    rise: value(0),
    skyKey: value(new T.Vector3(-0.319, -0.907, .275).normalize()),
    airTable: value(null),
    skyReady: value(false),
    hinge: vector(),
    fwd: vector(),
    aft: vector(),
    crash: value(0),
    lens: value(0),
  }
  const cloudJob = decoded(path('maps/squall.webp')).then(img => {
    const tex = new T.Texture(img)
    tex.flipY = false
    tex.colorSpace = T.NoColorSpace
    tex.wrapS = T.RepeatWrapping
    tex.needsUpdate = true
    U.airTable.value = tex
    U.skyReady.value = true
  }).catch(console.warn)
  const silver = new SilverWater(U),
    eclipse = new Eclipse(renderer, U, film)
  const [base, block] = await Promise.all([decode(quality ? 'range' : 'offing'), readIce()])
  if (!U.skyReady.value)
    await Promise.race([cloudJob, new Promise(done => setTimeout(done, 210))])
  const stacks = []
  const parts = sections(base, U, stacks)
  const ice = floe(U, scene, eclipse, block)
  const scored = seams(U, quality)
  parts[0].add(scored)
  const poseUptakes = rigUptakes(stacks, parts, scene, sim, U, flotsam(U, 0x292e33, .51))
  const lights = [ports(-1, U, film), ports(1, U, film)]
  const recesses=lights.map((outer,i)=>deadlights(outer,U,i?1:-1))
  parts.forEach((piece, i) => piece.add(lights[i],recesses[i]))
  const frames = [framework(U, -1), framework(U, 1)]
  for (const [i, o] of parts.entries()) {
    o.add(frames[i])
    o.layers.enable(2)
    frames[i].layers.enable(2)
    scene.add(o)
  }
  eclipse.register([...parts, ...frames, ...stacks])
  const sky = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthWrite: false,
      depthTest: false,
      vertexShader: skyVS,
      fragmentShader: water + nightDome + shadow + column + gauze + skyFragment,
      uniforms: U,
    })
  )
  sky.frustumCulled = false
  sky.renderOrder = -5
  const sea = sheet(U, false, quality),
    bottom = sheet(U, true, quality)
  const stars = starfield(U)
  const signal = whiteStars(U)
  scene.add(signal)
  // When the eye dives below the surface use the inverted interface.
  // Depth-test it against the submerged hull. Rendering last filters
  // the smoke and glowing windows on the other side of the waves too.
  const roof = new T.Mesh(
    sea.geometry,
    new T.ShaderMaterial({
      uniforms: { ...U, seabed: value(false) },
      vertexShader: surfaceVS,
      fragmentShader: water + shadow + column + crests + fromBelow,
      side: T.BackSide,
      transparent: true,
      depthWrite: false,
    })
  )
  roof.frustumCulled = false
  roof.renderOrder = 6
  scene.add(sky, stars, sea, roof, bottom)
  // Match the root at launch, independent of the direction of navigation.
  const markPose=(i,b,s)=>{
    U.launchedBow.value[i].set(b[0],b[1],b[2]*rad)
    U.launchedStern.value[i].set(s[0],s[1],s[2]*rad)
  }
  let lastWake=-1
  let seed = 867
  const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const gases = dust(U, 0, 4838, [0.23, 0.51, 0.75], rng)
  const snow = dust(U, 1, 4700, [0.17, 0.29, 0.42], rng)
  const smoke = dust(U, 2, 246, [0.008, 0.014, 0.023], rng)
  const cloud = dust(U, 3, 820, [0.026, 0.046, 0.052], rng)
  const spray = dust(U, 4, 6242, [0.427, 0.667, 0.84], rng)
  const wash = dust(U, 5, 1571, [0.317, 0.531, 0.692], rng)
  const burst = dust(U, 6, quality?3652:1974, [0.38, 0.58, 0.73], rng)
  const vent = dust(U, 7, quality?1656:1042, [.169,.249,.304], rng)
  const plume = aeration(U,sim,quality)
  const jet = pressureJet(U,quality)
  scene.add(jet)
  const benthos = settlement(U,sim,quality)
  scene.add(gases, snow, smoke, cloud, spray, wash, burst, vent, plume, benthos)
  // A few separated plates descend more slowly than the connected hull.
  const scrap = new T.InstancedMesh(
    new T.BoxGeometry(),
    flotsam(U, 0x516878),
    258
  )
  const chips = Array.from({ length: 258 }, () => Array.from({ length: 6 }, rng))
  const obj = new T.Object3D()
  scene.add(scrap)
  scrap.frustumCulled = false
  // A deforming cross-section. Until first contact the five keel webs terminate together.
  const links = new T.InstancedMesh(new T.BoxGeometry(), flotsam(U, 0x365167), 5)
  scene.add(links)
  links.frustumCulled = false
  for (const o of [...parts, ...frames, ...stacks, scrap, links, bottom, ice?.body])
    o?.layers.enable(solidLayer)
  let print
  return (t, angle, orbitX, orbitY, magnify, scale = 1, filmTime, { style = 0, fov = 0, edge = 0 } = {}) => {
    time = t
    view = angle
    spin = orbitX
    tilt = orbitY
    zoom = magnify
    screenScale = scale
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const ratio = film ? 1 : edge ? min(edge, renderer.capabilities.maxTextureSize) / max(w, h) : min(devicePixelRatio, 2.2, Math.sqrt(lantern.stock.pixels / (w * h))) * screenScale
    if (canvas.width !== Math.floor(w * ratio) || canvas.height !== Math.floor(h * ratio)) {
      renderer.setPixelRatio(ratio)
      renderer.setSize(w, h, false)
    }
    const pre = time < 0,
      at = time + leadIn
    ice?.pose(pre ? at : -1)
    jet.visible=pre && at>=5.5 && at<16.27
    scored.visible = !pre || at >= 6.08
    scored.children[0].visible = pre
    const { look, range, bow, stern, depth, release, bank = 0 } = pre ? inbound(at) : disaster(time)
    const dark = fade(depth, 68, 485)
    const connection = joint(bow)
    U.hinge.value.set(connection[0], 0, connection[1])
    U.watch.value.set(...look)
    U.fwd.value.set(bow[0], bow[1], bow[2] * rad)
    U.aft.value.set(stern[0], stern[1], stern[2] * rad)
    if (depth<520) {
      const sample = shelf.refresh(time, (slot, data) => {
        texels.set(data, slot*data.length)
        for(let n=0;n<3;n++) chart.addLayerUpdate(slot*3+n)
      })
      if (sample.dirty) chart.needsUpdate = true
      U.tween.value = sample.tween
    }
    U.tm.value = time
    if (pre) U.iceGuide.value.set(...envelope(at))
    else U.iceGuide.value.set(41, 127, 9)
    const impactTime = at - 6.39
    U.bearingLoad.value.set(pre ? -126 + 11.3*impactTime : 25,
      pre ? fade(impactTime,-.05,.25)*(1-fade(impactTime,7.55,8.2)) : 0, bank*rad)
    const strip=U.iceGuide.value.y
    if(pre && at>4.77 && at<14.65){
      const k=clamp(strip,1,99)
      const slope=.5*(breadth(k+1)-breadth(k-1))
      const y=breadth(k)
      const impact=fade(at,5.49,5.76)*(1-fade(at,12.36,13.18))*(1-fade(U.iceGuide.value.z,.02,.71))
      U.sluice.value.set(strip-134.55,y,slope,impact)
      U.focusWater.value.set(strip-134.55+10,y+2+10*slope,fade(at,4.78,5.6)*(1-fade(at,13.86,14.63)))
    } else {
      U.sluice.value.w=0
      U.focusWater.value.z=0
    }
    U.plumb.value = depth
    U.black.value = dark
    U.crash.value = fade(time, 29, 32) * (1 - fade(time, 44, 56))
    const hiddenFraction = 1 - fade(filmTime, 182.01, 184.15)
    frames.forEach((f, i) => {
      f.visible = filmTime > 182.01
      f.scale.y = 1 - .17 * hiddenFraction
      f.position.x = (i ? 3.6 : -3.6) * hiddenFraction
    })
    lights.forEach((f) => {
      f.visible = time < 30.38
    })
    recesses.forEach(f => { f.visible = filmTime >= 201 })
    for (const [i, [x, z, ang]] of [bow, stern].entries()) {
      parts[i].position.set(x, 0, z)
      parts[i].rotation.set(bank * rad, -ang * rad, 0, 'YXZ')
    }
    poseUptakes(filmTime)
    signal.pose(filmTime)
    plume.pose(filmTime)
    benthos.pose(filmTime)
    vent.set((quality ? .089 : .128)*fade(filmTime,169,174)*(1-fade(filmTime,184.61,186.81)))
    burst.set(U.splash.value.w ? .71 : 0)
    links.visible = time > opening && release < 0.36
    if (links.visible) {
      const [x, z] = joint(stern),
        dx = x - connection[0],
        dz = z + depth
      obj.rotation.set(0, -Math.atan2(dz, dx + 4), 0)
      obj.scale.set(Math.hypot(dx + 4, dz), 0.94, (1 - fade(release, 0.17, 0.36)) * 1.34)
      for (let i = 0; i < 5; i++) {
        obj.position.set(x - 0.5 * dx, (i - 2) * 4, z - 0.5 * dz + 0.52)
        obj.updateMatrix()
        links.setMatrixAt(i, obj.matrix)
      }
      links.instanceMatrix.needsUpdate = true
    }
    scrap.visible = time > 29 && time < 127
    if (scrap.visible) {
      for (const [i, [r, q, l, k, v, b]] of chips.entries()) {
        const age = max(0, time - 29 - 4 * r)
        obj.position.set(
          connection[0] + (q - 0.46) * (8 + age * 2.84),
          (l - 0.5) * (25 + age * 2),
          max(-bed + 2, -8 - age * (1.6 + 8 * k) - max(0, depth - 160) * (0.49 + 0.39 * k))
        )
        obj.rotation.set(age * q, age * r, age * k)
        obj.scale.set(age > 0 ? 0.21 + 2.51 * v : 0, 0.071 + 0.68 * b, 0.091 + 0.19 * l)
        obj.updateMatrix()
        scrap.setMatrixAt(i, obj.matrix)
      }
      scrap.instanceMatrix.needsUpdate = true
      scrap.material.uniforms.tint.value.setRGB(0.048 - 0.044 * dark, 0.076 - 0.064 * dark, 0.089 - 0.061 * dark)
    }
    gases.set(fade(time, 7, 22) * (0.39 - 0.332 * dark) * (1 - fade(time, 139, 152)))
    snow.set(0.292 * fade(depth, 58, 270))
    smoke.set(0.226 * (1 - fade(time, 27, 34)))
    cloud.set(0.066 * fade(time, 134.8, 136))
    if(time>6 && time<58 && lastWake!==filmTime){
      sampleLog(filmTime,sim,markPose)
      lastWake=filmTime
    }
    spray.set(.494 * fade(time,6,21)*(1-fade(time,53,58)))
    wash.set(.275 * fade(time,28.97,29.55)*(1-fade(time,35.13,38)))
    bottom.visible = depth > 3380
    cam.aspect = w / h
    cam.fov = 46
    let { yaw, pitch } = overview(time, spin, tilt)
    let d = range * max(0.79, min(1, 1.83 / cam.aspect))
    const target = look.slice()
    const framed = true
    const nameplate = view === 3 && onCounter(filmTime)
    let roll = 0
    const wetLens = seaLenses(filmTime, cam.aspect, spin, tilt, zoom, stern, bow, bank)
    if (wetLens && view !== 5) {
      target.splice(0, 3, ...wetLens.at)
      yaw = wetLens.yaw
      pitch = wetLens.pitch
      d = wetLens.d
      cam.fov = wetLens.lens
      roll = wetLens.roll
    } else if (nameplate) {
      d = counterView(cam, target, stern, filmTime, spin, tilt, zoom)
    } else if (pre && (!view || view === 6)) {
      const shot = lens(at, cam.aspect, spin, tilt, zoom)
      target.splice(0, 3, ...shot.target)
      yaw = shot.yaw
      pitch = shot.pitch
      d = shot.d
      cam.fov = shot.field
      roll = shot.roll || 0
    } else if (view === 5) {
      // Untouched view is normal to the centre plane, so one metre has
      // the same scale all along the keel. Manual orbit remains available.
      yaw = spin
      pitch = tilt
      d = zoom * profileFrame([bow, stern], target, w, h, cam.fov, [0, 0, w, h])
    } else if (!view || view === 3 || view === 4 || view === 6 || view === 7) {
      if (view === 3) {
        yaw = spin + 0.13
        pitch = tilt + 0.15
        d = 218
      }
      // Drift below the light field. Once the seabed comes into range, climb
      // over the joint to keep natural clearance, also on tall displays.
      if (view === 7) ({ yaw, pitch, d } = underKeel(time, depth, spin, tilt))
      d =
        zoom *
        frameWater(
          [bow, stern],
          target,
          framed ? yaw : yaw - spin,
          framed ? pitch : pitch - tilt,
          d,
          cam.aspect,
          cam.fov,
          framed
        )
      if (view === 4) {
        const weight = fade(time, 78, 94) * (1 - fade(time, 117, 129))
        const line = passing(time, depth, cam.aspect)
        yaw += (spin + line.yaw - yaw) * weight
        pitch += (tilt + line.pitch - pitch) * weight
        d += (zoom * line.range - d) * weight
      }
    } else {
      if (view === 1) {
        yaw = spin + 0.083
        pitch = tilt + 0.089 + 0.155 * fade(time, 0, 18) * (1 - fade(time, 28, 45)) * (framed ? 0 : 1)
        target[0] = connection[0]
        target[2] = -depth + 16
        d = zoom * 104 * max(1, 1.11 / cam.aspect)
      } else if (view === 2) {
        yaw = spin - 0.34
        pitch = tilt - 0.043
        d = max(d, 775) * zoom
      }
    }
    if (!nameplate) {
      pitch = clamp(pitch, -1.31, 1.46)
      // Alongside and below the ice the eye is locked to two surveyed
      // paths. Those are pans, so leave the optical distance alone.
      if (!(pre && at >= 8.28 && at < 13.86)) {
        const v = [sin(yaw)*cos(pitch), cos(yaw)*cos(pitch), sin(pitch)]
        d = nightRadius(target, v, bow, stern, bank, pre ? berg(at) : null, d)
      }
      const close = d * cos(pitch)
      const x = target[0] + sin(yaw) * close,
        y = target[1] + cos(yaw) * close,
        z = target[2] + sin(pitch) * d
      cam.up.set(0, 0, 1)
      cam.position.set(x, y, max(-bed + 3, z))
      cam.lookAt(...target)
      if (roll) cam.rotateZ(roll)
    }
    if (fov) cam.fov = fov
    cam.near = clamp(d * 0.0008, 0.09, 1.61)
    cam.updateProjectionMatrix()
    // Sensor travel per exposure in the snow pass. Use the authored
    // trajectory rather than last frame (immediate replay and scrubbing).
    const travel = pre ? 0 : (disaster(time + 0.035).depth - disaster(time - 0.035).depth) / 0.07
    const sweep = view === 4 ? 0.529 * fade(time, 78, 94) * (1 - fade(time, 117, 129)) : 0
    U.rise.value = travel * (1 - sweep) * (film ? 0.0395 : 0.0167)
    U.lens.value = (0.5 * canvas.height) / Math.tan(cam.fov * 0.5 * rad)
    // At true broadside use a water section through the target. Blend
    // it out as soon as the user rotates to an ordinary perspective.
    const cut =
      view === 5 ? (1 - fade(Math.hypot(spin, tilt), 0.032, 0.26)) * (1 - fade(depth, 336, 510)) : 0
    U.sectionPlane.value.set(d, cut)
    // The hinge camera crosses the waterline too. Do not lower the
    // whole ocean along with the eye and draw a second waterline across
    // the submerged plating. A sectional orbit may still open a cut.
    U.waterEye.value = 1 - fade(cam.position.z, -2.41, 1.93)
    stars.visible = cam.position.z > -2.41 || (view === 5 && depth < 505)
    U.underside.value = (1 - cut) * fade(-cam.position.z, .14, 2.5) * (1 - fade(depth, 128, 254))
    roof.visible = U.underside.value > .0001
    sea.visible = !roof.visible && cut < .9999 && cam.position.z >= -.15 && depth < 510
    eclipse.update(dark, film || screenScale > 0.905)
    silver.update(
      renderer,
      scene,
      cam,
      target,
      ((sea.visible && cam.position.z > 1) || roof.visible) && time < 58 && screenScale > 0.75
    )
    lantern.expose(scene, cam, time, dark, screenScale < 0.905, filmTime)
    if (style) (print ??= new NightPrint(renderer)).draw(scene, cam, style, filmTime)
    return depth
  }
}
