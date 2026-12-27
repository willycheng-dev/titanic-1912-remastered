import { batch } from './compile.js'
import {
  program,
  norm,
  Matrix4,
  ortho,
  screen,
  surfaces,
  position,
  empty,
  view,
  texture,
  makeShadow,
} from './gpu.js'
import { transmit, apertureSet } from './transmission.js'
import { bolts } from './bolts.js'
import { Grade } from './grade.js'
import { bindField } from './field.js'
import { sunUniforms } from './sky.js'
import { path, decoded, kernel } from './io.js'
import light from './overcast.js'
// Oblique window projection in ship metres. x and z address the two bays,
// depth runs from the inner face of the glazing into the lounge. Clipping
// there lets light through without ignoring mouldings on the room side.
export function orielMatrix() {
  const x = 4.74, z = 1.54, y = 13.2
  return new Matrix4().set(
    1/x, 1.031/x, 0, -(135.5995 + 9.301*1.031)/x,
    0, -.237/z, 1/z, (.237*9.301 - 17.213)/z,
    0, -2/y, 0, 2*8.637/y - 1,
    0, 0, 0, 1
  )
}
const skies = [
  [
    [-0.74, -0.87, 0.833],
    [1.24, 1.098, 0.933],
    [0.832, 0.741, 0.432],
    [1.29, 1.2, 1.102],
    [0.488, 0.565, 0.692],
    [0.143, 0.118, 0.093],
    [0.24, 0.253, 0.274],
    0.407,
    0.235,
  ],
  [
    [0.938, -0.72, 0.274],
    [2.21, 1.415, 0.879],
    [-0.57, 0.79, 0.43],
    [0.39, 0.42, 0.577],
    [0.581, 0.612, 0.81],
    [0.221, 0.139, 0.082],
    [0.185, 0.171, 0.193],
    0.053,
    0.51,
  ],
  [
    [-0.913, -0.45, 0.51],
    [0.575, 0.746, 0.923],
    [0.594, 0.832, 0.367],
    [2.95, 2.58, 1.93],
    [0.382, 0.453, 0.586],
    [0.166, 0.115, 0.087],
    [0.307, 0.302, 0.316],
    0.71,
    0.106,
  ],
  [
    [0.173, -0.971, 0.55],
    [0.954, 0.954, 0.954],
    [-0.7, 0.43, 0.17],
    [0.37, 0.37, 0.37],
    [0.479, 0.479, 0.479],
    [0.202, 0.202, 0.202],
    [0.264, 0.264, 0.264],
    0.631,
    0.31,
  ],
]
export function lighting(id = 0) {
  const [
    key,
    keyPower,
    edge,
    edgePower,
    skyIrradiance,
    floorIrradiance,
    ambientFill,
    keyWidth,
    edgeWidth,
  ] = skies[id]
  return {
    id,
    keyLight: norm(key),
    edgeLight: norm(edge),
    keyPower,
    edgePower,
    skyIrradiance,
    floorIrradiance,
    ambientFill,
    keyWidth,
    edgeWidth,
    exposure: 0.8,
  }
}
const backdrop =
  light +
  '\nin vec2 uv; out vec4 frag; uniform mat4 ivp;\n' +
  'void main(){ vec4 a=ivp*vec4(uv*2.-1.,0.,1.);vec3 d=normalize(a.xyz/a.w-eye);vec3 L=mix(vec3(.067,.089,.123),vec3(.265,.289,.329),smoothstep(-.63,.71,-d.z-.265*d.x));' +
  'if(illumination==1)L=d.z>-.021?mix(vec3(1.4,.731,.358),vec3(.389,.497,.712),smoothstep(-.01,.49,d.z)):mix(vec3(.019,.039,.046),vec3(.11,.173,.248),smoothstep(-.41,-.022,d.z)); if(illumination==3)L=vec3(.217-.1*d.z);if(skyWeight>0.){L=vault(d,.22);L=mix(L,mix(vec3(.017,.062,.089),L*.31,pow(1.-abs(d.z),5.)),1.-smoothstep(-.009,-.002,d.z));}frag=vec4(display(L),1.);}'
export class Court {
  constructor(canvas, options = {}) {
    const g = canvas.getContext('webgl2', {
      antialias: options.msaa !== false,
      alpha: false,
      preserveDrawingBuffer: !!options.preserve,
      powerPreference: 'high-performance',
    })
    if (!g) throw Error('WebGL 2 不可用')
    this.g = g
    this.canvas = canvas
    this.textures = new Map()
    this.items = new Map()
    this.cast = []
    this.initial = options.parallel ? batch(g) : null
    this.z = program(g, 'z', position, empty, this.initial)
    this.clear = program(g, 'sky', screen, backdrop, this.initial)
    this.shadowMaps = []
    this.pass = 0
    this.scene = 0
    this.t = 0
    this.light = lighting()
    this.shadows(options.shadows ?? 2)
    this.detail = 1
  }
  shadows(quality = 2) {
    const g = this.g
    const size = [4, 768, 1536, 2560, 4096][quality] ?? 1536
    if (!this.shadowMaps.length || this.shadowMaps[0].size !== size) {
      for (const m of this.shadowMaps) m.dispose()
      this.shadowMaps = [
        makeShadow(g, size),
        makeShadow(g, quality > 2 ? 1536 : quality === 2 ? 1024 : quality ? 512 : 4),
      ]
    }
    this.shadowMode = quality
  }
  async getMap(name) {
    if (!this.textures.has(name)) {
      const url = path('maps/' + name + '.webp')
      this.textures.set(
        name,
        decoded(url)
          .then((img) => {
            if (this.closed) throw Error('Closed')
            // The first encoded latitude is the horizon. Screen-space masks
            // and cloth use legacy bottom-up coordinates, the sky does not.
            const layer = name.startsWith('weave')
              ? bolts(this.g, img)
              : { tex: texture(this.g, img, { flip: name === 'stemShade' }) }
            return { ...layer, name, memory: img.width * img.height * 5.3333 }
          })
          .catch((e) => {
            this.textures.delete(name)
            throw e
          })
      )
    }
    return this.textures.get(name)
  }
  secondary(mat, overhead = false) {
    const a = 1 / this.shadowMaps[0].size
    const { vp, axis, map, radius, width } = (overhead && this.vault) || {
      vp: this.pair[1],
      axis: this.light.edgeLight,
      map: this.shadowMaps[1],
      radius: this.range,
      width: this.light.edgeWidth,
    }
    const b = 1 / map.size
    mat.m('edgeSpace', vp)
    mat.v('secondaryLight', axis)
    mat.f('secondaryWidth', width)
    mat.v2('secondaryMetric', [radius * 2, Math.max(12, radius * 3) * 2 - 0.02])
    mat.v4('shadeSize', [a * 1.44, this.range * a * 1.67, b * 1.31, radius * b * 1.74])
    mat.sampler('edgeDepth', 1, map.map)
    mat.sampler('edgeMetric', 12, map.map)
    this.g.bindSampler(12, map.depthRead)
  }
  shadow(light, centre, radius, world) {
    const g = this.g
    // Keep x/y texel spacing independent of the length of the sun ray.
    // At the rail the nearest occulting funnel can be more than 15 m away.
    // Dusk rays can cross several sectors before leaving the ship envelope.
    let range = 0
    if (world) {
      const hi = [276, 18, 64],
        lo = [-7, -18, -13]
      range = 331
      for (let i = 0; i < 3; i++) {
        const v = light.keyLight[i]
        if (Math.abs(v) < 1e-5) continue
        range = Math.min(range, ((v > 0 ? hi[i] + radius : lo[i] - radius) - centre[i]) / v)
      }
    }
    this.solarDepth = Math.max(12, radius * 3, range + 1)
    this.pair = [
      ortho(centre, light.keyLight, radius, this.solarDepth),
      ortho(centre, light.edgeLight, radius, Math.max(12, radius * 3)),
    ]
    this.farShadows = radius > 86 && !!world?.cached?.level
    this.vault = null
    this.oriel = null
    if (!this.shadowMode || this.farShadows) return
    const lounge = world?.field && world.live?.has('lounge') && world.section('lounge')
    if (lounge) {
      this.pair[1] = orielMatrix()
      this.oriel = lounge
    }
    for (let i = 0; i < (this.lite && !lounge ? 1 : 2); i++) {
      if (i === 1) {
        // Cache a static light-space depth map when turning in place. It is
        // invalidated when the map is used for another view or changes size.
        const target = this.shadowMaps[1]
        if (lounge && lounge === target.windowCaster) continue
        target.windowCaster = lounge || null
      }
      this.shadowMaps[i].draw(() => {
        const z = this.z.use()
        z.m('vp', this.pair[i])

        if (world?.shadow) world.shadow(this, i, centre, radius)
      })
    }
  }
  environment(mat) {
    const light = this.light
    mat.m('vp', this.vp)
    mat.v('eye', this.camera.pos)
    mat.f('tick', this.t)
    for (const n of [
      'keyLight',
      'keyPower',
      'edgeLight',
      'edgePower',
      'skyIrradiance',
      'floorIrradiance',
      'ambientFill',
    ])
      mat.v(n, light[n])
    for (const n of ['keyWidth', 'edgeWidth', 'exposure']) mat.f(n, light[n])
    sunUniforms(mat, this)
    const world = this.worldLight
    mat.f('quarterGap', world?.drive?.quarter || 0)
    mat.i('fanlight', apertureSet(world))
    mat.v('soupAt', world?.dinnerDish || [0, 0, 0])
    if (world?.cupBounce) {
      mat.v('cupGold', world.cupBounce[0])
      mat.v('cupInner', world.cupBounce[1])
      mat.v('cupMiddle', world.cupBounce[2])
    } else mat.v('cupMiddle', [0, 0, 0])
    bindField(this.g, mat, world?.field)
    const cached = world?.cached
    const level = cached?.level || 0
    mat.i('worldShadows', this.farShadows ? 3 : level)
    mat.sampler('shipDepth', 14, level ? cached.whole.map : this.shadowMaps[0].map)
    mat.sampler('bayDepth', 15, level > 1 ? cached.bay.map : this.shadowMaps[0].map)
    if (level) {
      mat.m('shipSpace', cached.whole.proj)
      mat.m('baySpace', level > 1 ? cached.bay.proj : cached.whole.proj)
      mat.v4('worldBias', cached.bias)
    }
    mat.i('linearPlate', +!!this.linearPlate)
    mat.i('illumination', light.id)
    mat.i('shadowMode', this.shadowMode)
    mat.i('orielCast', +!!this.oriel)
    mat.m('keySpace', this.pair[0])
    const key = this.shadowMaps[0]
    mat.sampler('keyDepth', 0, key.map)
    mat.sampler('keyMetric', 11, key.map)
    this.g.bindSampler(11, key.depthRead)
    mat.v2('metric', [this.range * 2, this.solarDepth * 2 - 0.02])
    this.secondary(mat, !!this.vault)
  }
  render(
    camera,
    {
      light = this.light,
      mode = 0,
      wire = false,
      range = 1.34,
      focus,
      world,
      target,
      width,
      height,
    } = {}
  ) {
    const c = this.canvas,
      g = this.g,
      w = width || c.width,
      h = height || c.height
    this.size = [w, h]
    this.focusPx = (h * 0.5) / Math.tan((camera.fov * Math.PI) / 360)
    this.camera = camera
    this.light = light
    this.vp = view(
      camera.pos,
      camera.at,
      camera.fov,
      w / h,
      camera.near,
      camera.far,
      camera.roll || 0,
      camera.level
    )
    this.range = range
    g.disable(g.CULL_FACE)
    this.lit = false
    this.worldLight = world
    world?.field?.prepare(camera.pos)
    if (world?.field && world.field.info.parts.includes('prom'))
      light = this.light = { ...light, edgeLight: norm([-0.542, 0.925, 0.151]), edgeWidth: 0.422 }
    if (world?.sun) world.sun(this, focus || camera.at, range)
    this.shadow(light, focus || camera.at, range, world)
    if (world?.silver && !wire) world.silver.update(this, world)
    let print = world && !wire && mode === 0 && !target && !world.wire && !this.skipGrade
    let screen = target
    if (print) {
      try {
        this.grade ??= new Grade(g)
        screen = this.grade.setup(this, w, h, world)
      } catch (e) {
        console.warn('後製無法啟用', e)
        this.skipGrade = true
        print = false
        g.bindFramebuffer(g.FRAMEBUFFER, null)
        g.bindRenderbuffer(g.RENDERBUFFER, null)
      }
    }
    this.linearPlate = !!(print && this.grade.output && this.grade.hdr)
    this.atmospherePlate = print && this.grade.output && screen ? this.grade : null
    try {
      this.picture(screen, w, h, world, mode, wire)
    } finally {
      this.atmospherePlate = null
      this.linearPlate = false
    }
    if (print) this.grade.develop(this, world)
    this.pass++
  }
  picture(target, w, h, world, mode, wire) {
    const { g, camera, light } = this
    g.bindFramebuffer(g.FRAMEBUFFER, target || null)
    g.viewport(0, 0, w, h)
    g.disable(g.BLEND)
    g.depthMask(true)
    g.depthFunc(g.LEQUAL)
    g.clearColor(0.035, 0.054, 0.074, 1)
    g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT)
    g.disable(g.DEPTH_TEST)
    if (!world?.sky) {
      const sky = this.clear.use()
      sunUniforms(sky, this)
      sky.m('ivp', this.vp.clone().invert())
      sky.v('eye', camera.pos)
      sky.f('exposure', light.exposure)
      sky.i('illumination', light.id)
      sky.i('linearPlate', +!!this.linearPlate)
      g.bindVertexArray(null)
      g.drawArrays(g.TRIANGLES, 0, 3)
    } else world.sky(this)
    g.enable(g.DEPTH_TEST)
    if (world?.solid) world.solid(this)
    g.bindSampler(11, null)
    g.bindSampler(12, null)
    if (world?.glass) world.glass(this, w, h)
  }
  dispose() {
    this.closed = true
    this.cast = []
    for (const p of this.items.values())
      p.then(
        (o) => o.dispose(),
        () => {}
      )
    this.items.clear()
    for (const p of this.textures.values())
      p.then(
        ({ tex }) => this.g.deleteTexture(tex),
        () => {}
      )
    this.textures.clear()
    for (const m of this.shadowMaps) m.dispose()
    this.ceiling?.dispose()
    this.page?.dispose()
    this.packet?.forEach((leaf) => leaf.dispose())
    this.grade?.dispose()
    this.z.destroy()
    this.clear.destroy()
  }
}
