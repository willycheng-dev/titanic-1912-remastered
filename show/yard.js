import { MeshoptDecoder } from './vendor/meshopt_decoder_reference.js'

import { Matrix4 } from './gpu.js'
import { Frustum } from 'three/src/math/Frustum.js'
import { Box3 } from 'three/src/math/Box3.js'
import { bind, gpuArray, program, screen, v3, ortho, makeShadow } from './gpu.js'
import { object, path, decoded } from './io.js'
import { probeVolume, bindField } from './field.js'
import { Mirrors } from './mirrors.js'
import { known } from './io.js'
import { Stemware } from './refraction.js'
import { transmit } from './transmission.js'
import light from './overcast.js'
import keys from './worldKeys.glsl'
import relief from './stud.glsl'
import profile from './yards.vert'
import { upset } from './hammer.js'
const yards = relief + '\n' + profile
import rapid from './interval.frag'
import normalPass from './yards.frag'
import lookingGlass from './speculum.glsl'
import penumbra from './penumbra.glsl'
import glazing from './glazing.glsl'
const zone = { prom: 1, stair: 2, lounge: 3, passage: 4, suite: 5, arrival: 6, dine: 7, cafe: 8 }
const reflection = transmit + lookingGlass + '\n' + penumbra + '\n' + glazing + '\n'
const interval = reflection + '\n' + rapid
import forged from './forged.glsl'
const detail = reflection + '\n' + forged + '\n' + normalPass
import air from './air.frag'
import { Exhaust } from './steam.js'
import { RunningLights } from './lamps.js'
import cord from './cord.vert'
import cable from './cord.frag'
import { Sea } from './sea.js'
export const sectors = ['stem', 'forward', 'house', 'after', 'stern']
const decoder = new TextDecoder()
export async function decode(key) {
  const [buf] = await Promise.all([object('yard/' + key + '.geo.gz'), MeshoptDecoder.ready])
  const [magic, format, len, stride] = new Uint32Array(buf, 0, 4)
  if (magic !== 0x44524159 || format !== 2 || stride !== 24 || len > buf.byteLength - 16)
    throw Error(key + ' header')
  const info = JSON.parse(decoder.decode(new Uint8Array(buf, 16, len)))
  const { vertices, indices, first, last } = info,
    start = 16 + len
  if (start + first + last !== buf.byteLength || vertices > 9000000 || indices > 32000000 || indices % 3)
    throw Error(key + ' length')
  const verts = new Uint8Array(vertices * stride),
    faces = new Uint32Array(indices)
  MeshoptDecoder.decodeVertexBuffer(verts, vertices, stride, new Uint8Array(buf, start, first))
  MeshoptDecoder.decodeIndexBuffer(
    new Uint8Array(faces.buffer),
    indices,
    4,
    new Uint8Array(buf, start + first, last)
  )
  return { info, verts, faces }
}
export class Section {
  constructor(g, { verts, faces, info }) {
    this.g = g
    this.info = info
    this.draws = 0
    this.tris = 0
    this.faces = faces
    this.vao = g.createVertexArray()
    g.bindVertexArray(this.vao)
    this.v = gpuArray(g, g.ARRAY_BUFFER, verts)
    bind(g, this.v, 24, [
      [0, 3, g.FLOAT, false, 0],
      [1, 2, g.SHORT, true, 12],
      [2, 4, g.UNSIGNED_BYTE, true, 16],
      [3, 4, g.UNSIGNED_BYTE, false, 20],
    ])
    this.i = gpuArray(g, g.ELEMENT_ARRAY_BUFFER, faces)
    g.bindVertexArray(null)
    this.groups = info.groups
    if (info.ropes?.length) {
      this.amount = info.ropes.length / 11
      this.reeve = g.createVertexArray()
      g.bindVertexArray(this.reeve)
      this.halyards = gpuArray(g, g.ARRAY_BUFFER, new Float32Array(info.ropes))
      bind(g, this.halyards, 44, [
        [0, 3, g.FLOAT, false, 0],
        [1, 3, g.FLOAT, false, 12],
        [2, 1, g.FLOAT, false, 24],
        [3, 4, g.FLOAT, false, 28],
      ])
      for (let i = 0; i < 4; i++) g.vertexAttribDivisor(i, 1)
      g.bindVertexArray(null)
      delete info.ropes
    }
    let base = 0
    for (const k of this.groups) {
      k.box = new Box3(v3(k.min), v3(k.max))
      if (k.copies) {
        const range = k.switchBox && new Box3(v3(k.switchBox[0]), v3(k.switchBox[1]))
        k.instances = k.copies.map(([x, y, z, a, pitch = 0]) => {
          const m = new Matrix4()
            .makeRotationY(pitch)
            .multiply(new Matrix4().makeRotationZ(a))
            .setPosition(x, y, z)
          return {
            box: k.box.clone().applyMatrix4(m),
            range: range && range.clone().applyMatrix4(m),
            row: [x, y, z, Math.cos(a), Math.sin(a), Math.sin(pitch), Math.cos(pitch) - 1],
          }
        })
        if (k.instances.length * 7 > (this.visibleRows?.length || 0))
          this.visibleRows = new Float32Array(k.instances.length * 7)
      }
      if (k.fly) {
        k.box.expandByScalar(3.65)
        const rest = verts.slice(base, base + 24 * k.nv)
        ;(this.cloth ??= []).push({ k, base, rest })
      }
      base += 24 * k.nv
    }
  }
  bend(e, t, gust, frustum) {
    if (!this.cloth) return
    for (const panel of this.cloth) {
      const { k, base, rest } = panel
      if ((k.fly < 7 && !frustum.intersectsBox(k.box)) || (panel.t === t && panel.gust === gust))
        continue
      const size = rest.byteLength
      if (!panel.ptr) {
        panel.ptr = e.buffer(size * 2)
        if (!panel.ptr) continue
        panel.e = e
        new Uint8Array(e.memory.buffer, panel.ptr, size).set(rest)
      }
      panel.t = t
      panel.gust = gust
      e.flutter(k.fly, t, gust, panel.ptr, panel.ptr + size, k.nv)
      const g = this.g
      g.bindBuffer(g.ARRAY_BUFFER, this.v)
      g.bufferSubData(g.ARRAY_BUFFER, base, new Uint8Array(e.memory.buffer, panel.ptr + size, size))
    }
  }
  line() {
    const g = this.g
    if (!this.edge) {
      const ix = this.faces,
        e = new Uint32Array(ix.length * 2)
      for (let a = 0; a < ix.length; a += 3) {
        const b = a * 2
        e[b] = ix[a]
        e[b + 1] = e[b + 2] = ix[a + 1]
        e[b + 3] = e[b + 4] = ix[a + 2]
        e[b + 5] = ix[a]
      }
      this.edge = gpuArray(g, g.ELEMENT_ARRAY_BUFFER, e)
    } else g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, this.edge)
  }
  draw(frustum, wire, visible, motors, pose, eye) {
    const g = this.g
    g.bindVertexArray(this.vao)
    if (wire) this.line()
    let first = 0,
      count = 0,
      mode = wire ? g.LINES : g.TRIANGLES,
      step = wire ? 2 : 1
    const emit = () => {
      g.drawElements(mode, count * step, g.UNSIGNED_INT, first * 4 * step)
      this.draws++
      this.tris += count / 3
      count = 0
    }
    let current = null
    for (const k of this.groups) {
      if (['tray', 'pen', 'cuillere', 'sip', 'docket'].includes(k.joint)) continue
      if ((visible && !visible(k)) || (k.without && motors?.[k.without])) continue
      if (k.instances) {
        let n = 0
        for (const { box, range, row } of k.instances) {
          if (!frustum.intersectsBox(box)) continue
          const d = eye && range ? range.distanceToPoint(eye) : 0
          if (k.closeup && (k.standIn ? d < k.closeup : d >= k.closeup)) continue
          this.visibleRows.set(row, 7 * n++)
        }
        if (!n) continue
        if (count) {
          emit()
          count = 0
        }
        if (current) {
          current = null
          pose(null)
        }
        this.placements ??= g.createBuffer()
        g.bindBuffer(g.ARRAY_BUFFER, this.placements)
        g.bufferData(g.ARRAY_BUFFER, this.visibleRows.subarray(0, n * 7), g.STREAM_DRAW)
        const slot = (loc, stride, off) => {
          g.enableVertexAttribArray(loc)
          g.vertexAttribPointer(loc, stride, g.FLOAT, false, 28, off)
          g.vertexAttribDivisor(loc, 1)
        }
        slot(11, 4, 0)
        slot(12, 3, 16)
        g.drawElementsInstanced(mode, k.count * step, g.UNSIGNED_INT, k.offset * 4 * step, n)
        g.disableVertexAttribArray(11)
        g.disableVertexAttribArray(12)
        g.vertexAttribDivisor(11, 0)
        g.vertexAttribDivisor(12, 0)
        this.draws++
        this.tris += (k.count * n) / 3
        continue
      }
      const matrix = (k.joint && motors?.[k.joint]) || null
      const bounds = matrix ? (k.posed ??= k.box.clone()).copy(k.box).applyMatrix4(matrix) : k.box
      if ((k.near && eye && bounds.distanceToPoint(eye) > k.near) || !frustum.intersectsBox(bounds))
        continue
      if (count && (first + count !== k.offset || current !== matrix)) emit()
      if (matrix !== current) {
        pose(matrix)
        current = matrix
      }
      if (!count) first = k.offset
      count += k.count
    }
    if (count) emit()
    if (current) pose(null)
    if (wire) g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, this.i)
    g.bindVertexArray(null)
  }
  dispose() {
    const g = this.g
    for (const o of [this.v, this.i, this.edge, this.halyards]) if (o) g.deleteBuffer(o)
    g.deleteVertexArray(this.vao)
    if (this.reeve) g.deleteVertexArray(this.reeve)
    if (this.placements) g.deleteBuffer(this.placements)
    for (const p of this.cloth || []) if (p.ptr) p.e.discard(p.ptr)
    this.cloth = null
    this.faces = null
  }
}
export async function panels(g, level = 1) {
  const size = [192, 384, 768][level] || 384
  const img = await decoded(path('maps/panels' + size + '.webp'))
  const tex = g.createTexture(),
    D = g.TEXTURE_2D_ARRAY
  g.bindTexture(D, tex)
  g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE)
  g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false)
  g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  g.texImage3D(D, 0, g.RGBA8, size, size, img.height / size, 0, g.RGBA, g.UNSIGNED_BYTE, img)
  g.generateMipmap(D)
  const ext = g.getExtension('EXT_texture_filter_anisotropic')
  if (ext)
    g.texParameterf(
      D,
      ext.TEXTURE_MAX_ANISOTROPY_EXT,
      Math.min(g.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT), level > 1 ? 8 : 4)
    )
  return { tex, size }
}
export class Yard {
  constructor(court) {
    this.court = court
    this.g = court.g
    this.silver = new Mirrors(this.g)
    const g = this.g
    this.coat = program(g, 'Ship', yards, keys + light + detail, court.initial)
    this.air = program(g, 'Air', screen, light + air, court.initial)
    this.sea = new Sea(g,court.initial)
    this.bank = new Map()
    this.queue = new Map()
    this.clip = new Frustum()
    this.atlases = new Map()
    this.fields = new Map()
    this.identity = new Matrix4()
    this.product = new Matrix4()
    this.live = new Set()
    this.wet = true
    this.wire = false
    this.clearOnly = (k) => k.glass
    this.permanent = (k) => !k.glass && !k.joint
    this.surfacesOnly = (k) => !k.glass
  }
  async rug(tier = 1) {
    // One piece of wool lives on B deck. Keep its fibres out of budgets
    // for the hull, stairwell and other rooms, including on low memory GPUs.
    const side = tier < 0 ? 0 : tier === 0 ? 1024 : 2048,
      pathName = side ? 'maps/madder' + side + '.webp' : 'maps/prism.webp'
    if (!known(pathName)) return null
    this.rugs ??= new Map()
    if (!this.rugs.has(side))
      this.rugs.set(
        side,
        decoded(path(pathName))
          .then((img) => {
            if (this.closed) return null
            const g = this.g,
              d = g.TEXTURE_2D,
              tex = g.createTexture()
            g.bindTexture(d, tex)
            g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE)
            g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false)
            g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
            g.texImage2D(d, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, img)
            g.texParameteri(d, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE)
            g.texParameteri(d, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE)
            g.generateMipmap(d)
            const ext = g.getExtension('EXT_texture_filter_anisotropic')
            if (ext)
              g.texParameterf(
                d,
                ext.TEXTURE_MAX_ANISOTROPY_EXT,
                Math.min(g.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT), tier > 1 ? 8 : 4)
              )
            return tex
          })
          .catch(() => {
            this.rugs.delete(side)
            return null
          })
      )
    return this.rugs.get(side)
  }
  async surfaces(tier = 1) {
    const m = await this.surfaceSet(tier)
    if (!this.mat || m.size >= this.mat.size) this.mat = m
    return this.mat
  }
  async surfaceSet(tier = 1) {
    if (!this.atlases.has(tier))
      this.atlases.set(
        tier,
        panels(this.g, tier).catch((e) => {
          this.atlases.delete(tier)
          throw e
        })
      )
    const [mat, shade] = await Promise.all([
      this.atlases.get(tier),
      this.shade || this.court.getMap('stemShade'),
    ])
    this.shade = shade
    return mat
  }
  async moving(keys) {
    return Promise.all(
      keys.filter((n) => known('yard/' + n + '-go.geo.gz')).map((n) => this.load(n + '-go'))
    )
  }
  section(key) {
    return (
      (this.court.lite && this.bank.get(key + '-go')) || this.bank.get(key) || this.bank.get(key + '-go')
    )
  }
  async rivets() {
    if (!this.nails)
      this.nails = upset(this.g)
        .then((h) => {
          if (this.closed) {
            h.dispose()
            return
          }
          this.riveting = h
        })
        .catch((e) => {
          this.nails = null
          console.warn('鉚釘細節', e)
        })
    return this.nails
  }
  async load(name) {
    if (sectors.includes(name) && known('yard/heads.bin.gz')) this.rivets()
    if (!this.queue.has(name))
      this.queue.set(
        name,
        Promise.all([
          decode(name),
          name === 'suite-go'
            ? this.rug(0)
            : name === 'suite'
              ? this.rug(1)
              : name === 'dine' || name === 'dine-go'
                ? this.rug(-1)
                : null,
          /^(suite|lounge)(-go)?$/.test(name) ? this.silver.load() : null,
        ])
          .then(([data, rug]) => {
            if (rug && name.startsWith('dine')) this.prism = rug
            else if (rug && (!this.madder || name === 'suite')) this.madder = rug
            if (this.closed) throw Error('Closed')
            let sect = new Section(this.g, data)
            this.bank.set(name, sect)
            return sect
          })
          .catch((e) => {
            this.queue.delete(name)
            throw e
          })
      )
    return this.queue.get(name)
  }
  async volume(keys) {
    const field =
      (keys.includes('stair') || keys.includes('lounge')) && known('yard/grand.lux.gz')
        ? 'grand'
        : keys.find((key) => known('yard/' + key + '.lux.gz'))
    if (!field) return null
    if (!this.fields.has(field))
      this.fields.set(
        field,
        probeVolume(this.g, field).catch((e) => {
          this.fields.delete(field)
          throw e
        })
      )
    return this.fields.get(field)
  }
  async select(keys = sectors, tier = 1) {
    const [field] = await Promise.all([
      this.volume(keys),
      this.surfaces(tier),
      ...keys.map((key) =>
        this.load(this.court.lite && known('yard/' + key + '-go.geo.gz') ? key + '-go' : key)
      ),
    ])
    this.field = field
    this.live = new Set(keys)
  }
  pass(vp, wire, filter = wire ? null : this.surfacesOnly, s = null) {
    this.clip.setFromProjectionMatrix(vp)
    let cage = false
    const pose = s
      ? (M) => {
          s.m('objectSpace', M || this.identity)
          const inside = !!M && M === this.motors?.electricCar
          if (inside !== cage) {
            cage = inside
            s.f('carPlane', inside ? 9.588673 + M.elements[14] : 0)
          }
        }
      : (M) => this.court.z.m('vp', M ? this.product.multiplyMatrices(vp, M) : vp)
    if (s) pose(null)
    const keys = this.limit || this.live
    const eye = this.court.camera && v3(this.court.camera.pos)
    let bound = this.field
    for (const key of keys) {
      const section = this.section(key)
      // A door should reveal the neighbour's own bounce, lamps and reflection
      // volume. Rebinding also prevents the whole corridor changing brightness as
      // the viewer steps over the sill. Shadow and depth-only passes stay cheap.
      if (s && this.adjoining) {
        const light = this.adjoining[key] || this.field
        if (light !== bound) {
          bound = light
          light?.prepare(this.court.camera.pos)
          bindField(this.g, s, light)
        }
      }
      if (s) s.i('compartment', zone[key] || 0)
      section?.draw(this.clip, wire, filter, this.motors, pose, eye)
    }
    if (s && bound !== this.field) bindField(this.g, s, this.field)
    if (this.riveting && eye && !this.field && filter !== this.clearOnly && filter !== this.permanent) {
      const on = sectors.map((k) => (keys.has ? keys.has(k) : keys.includes(k)))
      if (on.some(Boolean)) this.riveting.draw(s || this.court.z, eye, this.clip, on, wire)
    }
  }
  sun(court, focus, range) {
    this.meet = !!(this.drive?.strike || this.drive?.bell)
    this.gust = 0
    this.motors = Object.fromEntries([...this.live].map((k) => [k, true]))
    this.dinnerDish = this.live.has('dine') ? [131.56, 9.22, 7.36] : null
    this.dinnerSpoon = null
    const level = court.shadowMode
    const g = this.g
    const cached = (this.cached ??= {})
    cached.level = level === 0 ? 0 : (level > 1 || this.field) && range <= 15 ? 2 : 1
    if (!cached.level) return
    const light = court.light.keyLight
    const state = (this.stateKey || '') + (court.lite ? '-go' : '')
    const fp = [...(this.limit || this.live), ...light.map((x) => Math.round(x * 500)), state].join('|')
    const apply = (name, size, at, radius, reach) => {
      if (cached[name]?.size !== size) {
        cached[name]?.dispose()
        cached[name] = makeShadow(g, size)
      }
      const map = cached[name]
      const key = fp + ':' + at.join()
      if (map.key !== key) {
        map.key = key
        map.proj = ortho(at, light, radius, reach)
        map.draw(() => {
          court.z.use().m('vp', map.proj)
          this.pass(map.proj, false, this.permanent)
        })
      }
      return 1 / size
    }
    let a = apply('whole', level > 2 ? 3072 : level > 1 ? 2048 : 1024, [134.52, 0, 15.9], 143, 300)
    let b = 0
    if (cached.level === 2) {
      const p = focus.map((x) => Math.round(x / 8) * 8)
      b = apply('bay', level > 2 ? 2048 : level > 1 ? 1536 : 1024, p, 17, 140)
    }
    cached.bias = [a, 143 * 1.341 * a, b, 17 * 1.544 * b]
  }
  shadow(court, i) {
    // The second source models broad aperture illumination. Its scene occlusion
    // is in the irradiance field. Cast articulated shadows over it separately.
    if (i && this.field && !court.oriel) return
    this.pass(court.pair[i], false)
  }
  sky(court) {
    const g = this.g,
      s = this.air.use()
    court.environment(s)
    s.m('ivp', court.vp.clone().invert())
    s.i('wet', this.wet)
    g.bindVertexArray(null)
    g.drawArrays(g.TRIANGLES, 0, 3)
  }
  weft(s, court) {
    // Reuse the two textile swatches resident in GPU memory. Both sides
    // of a mirror and the glass draw need the same texture bindings.
    const atlas = court.maps?.find((m) => m.key === 'weave')?.tex
    s.sampler('roomWeave', 8, atlas || null, this.g.TEXTURE_2D_ARRAY)
    s.i('useRoomWeave', atlas ? 1 : 0)
    // The D dining room and B suite occupy separate decks and never
    // require their detail maps at once. Stay within 16 texture units.
    const area = this.prism && this.dinnerDish && court.camera.pos[2] < 10.55 && this.section('dine')
    if (area) {
      s.sampler('madderMap', 4, this.prism)
      s.i('hasRunner', 0)
      area.stemware ??= new Stemware(area)
      area.stemware.bind(s, court.camera)
    } else {
      s.i('places', 0)
      s.sampler('madderMap', 4, this.madder || null)
      s.i('hasRunner', this.madder ? 1 : 0)
    }
  }
  solid(court) {
    const g = this.g
    if (court.lite && !this.field && !this.quick)
      this.quick = program(g, 'Ship • underway', yards, '#define MOVING 1\n' + keys + light + detail)
    const indoor = court.lite && this.field
    if (this.field && !this.wire) {
      g.colorMask(false, false, false, false)
      court.z.use().m('vp', court.vp)
      this.pass(court.vp, false, this.permanent)
      g.colorMask(true, true, true, true)
    }
    if (indoor && !this.speed)
      this.speed = program(g, 'Inside • underway', yards, '#define MOVING 1\n' + keys + light + interval)
    const s = (indoor ? this.speed : court.lite ? this.quick : this.coat).use()
    court.environment(s)
    s.sampler('panels', 2, this.mat.tex, g.TEXTURE_2D_ARRAY)
    s.i('wet', this.wet)
    s.i('wire', this.wire)
    this.weft(s, court)
    s.sampler('hawseShade', 3, this.shade.tex)
    const imprint = []
    s.v('dinnerDish', this.dinnerDish || [0, 0, 0])
    s.v('dinnerSpoon', [0, 0, 0])
    s.i('atDesk', 0)
    this.silver.bind(s)
    const tea = this.section('lounge')?.info
    s.v4('service', tea?.tea || [0, 0, 0, 0])
    s.i('cupGrip', 0)
    this.cupBounce = null
    if (tea?.grip) {
      const [x, y, z, r] = tea.grip
      const attached = new Matrix4().makeRotationZ(Math.PI * 0.5 + r).setPosition(x, y, z)
      const m = this.motors?.cup
      if (m) attached.premultiply(m)
      this.cupBounce = [
        [0, -0.04533, 0.06469],
        [0.03205, 0.03205, 0.06469],
        [0, 0, 0.038],
      ].map((mark) => v3(mark).applyMatrix4(attached).toArray())
      s.m('china', attached.invert())
    }
    s.i('feet', imprint.length / 8)
    s.i('translucent', 0)
    s.f('focusPx', court.focusPx)
    this.mainPass = s
    if (imprint.length) s.v4('outsole[0]', imprint)
    this.pass(court.vp, this.wire, undefined, s)
    if (this.wet) this.sea.draw(court)
  }
  running(c) {
    const keys = this.limit || this.live
    if (this.wire || ![...keys].some((k) => this.section(k)?.amount)) return
    const g = this.g
    this.halyards ??= program(g, 'Standing rigging', cord, light + cable)
    const s = this.halyards.use()
    s.m('vp', c.vp)
    s.f('focusPx', c.focusPx)
    s.v('eye', c.camera.pos)
    s.v2('size', c.size)
    s.f('near', c.camera.near || 0.014)
    s.f('exposure', c.light.exposure)
    s.i('linearPlate', +!!c.linearPlate)
    for (const k of ['keyLight', 'keyPower', 'skyIrradiance']) s.v(k, c.light[k])
    g.enable(g.BLEND)
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA)
    g.depthMask(false)
    for (const key of keys) {
      const piece = this.section(key)
      if (!piece?.amount) continue
      g.bindVertexArray(piece.reeve)
      g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, piece.amount)
    }
    g.bindVertexArray(null)
    g.depthMask(true)
    g.disable(g.BLEND)
  }
  glass(court, width, height) {
    this.running(court)
    if (!this.wire && court.light.deck) {
      this.lamps ??= new RunningLights(this.g)
      this.lamps.draw(court)
      this.sea.spray(court, false)
      this.smoke ??= new Exhaust(this.g)
      this.smoke.draw(court, false, .953)
    }
    if (
      this.wire ||
      ![...(this.limit || this.live)].some((k) => this.section(k)?.groups.some((q) => q.glass))
    )
      return
    const g = this.g
    const s = this.mainPass.use()
    s.i('translucent', 1)
    s.sampler('opaqueFrame', 7, null)
    court.environment(s)
    // Copy after drawing the hands and the environment. A moving hand
    // behind a cut goblet must be refracted with the rest of the room.
    if (!court.lite && [...(this.limit || this.live)].some((k) => this.section(k)?.info.dinner)) {
      const target = g.TEXTURE_2D
      this.opaque ??= g.createTexture()
      s.sampler('opaqueFrame', 7, this.opaque)
      const floating = !!court.linearPlate
      if (this.screenW !== width || this.screenH !== height || this.floatRefract !== floating) {
        this.floatRefract = floating
        this.screenW = width
        this.screenH = height
        g.texParameteri(target, g.TEXTURE_MIN_FILTER, g.LINEAR)
        g.texParameteri(target, g.TEXTURE_MAG_FILTER, g.LINEAR)
        g.texParameteri(target, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE)
        g.texParameteri(target, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE)
        const rgba = court.grade?.active != null
        if (floating) g.texImage2D(target, 0, g.RGBA16F, width, height, 0, g.RGBA, g.HALF_FLOAT, null)
        else
          g.texImage2D(
            target,
            0,
            rgba ? g.RGBA8 : g.RGB8,
            width,
            height,
            0,
            rgba ? g.RGBA : g.RGB,
            g.UNSIGNED_BYTE,
            null
          )
      }
      const resolved = court.grade?.readGlass()
      g.copyTexSubImage2D(target, 0, 0, 0, 0, 0, width, height)
      if (resolved) court.grade.returnGlass()
    }
    s.sampler('panels', 2, this.mat.tex, g.TEXTURE_2D_ARRAY)
    this.weft(s, court)
    s.sampler('hawseShade', 3, this.shade.tex)
    g.enable(g.BLEND)
    g.blendFunc(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA)
    g.depthMask(false)
    this.pass(court.vp, false, this.clearOnly, s)
    g.depthMask(true)
    g.disable(g.BLEND)
    s.i('translucent', 0)
  }
  dispose() {
    this.closed = true
    for (const sect of this.bank.values()) sect.dispose()
    if (this.cupFrame) {
      this.court.e.discard(this.cupFrame)
      this.cupFrame = 0
    }
    this.riveting?.dispose()
    this.halyards?.destroy()
    this.bank.clear()
    this.queue.clear()
    for (const p of this.atlases.values())
      p.then(
        (m) => this.g.deleteTexture(m.tex),
        () => {}
      )
    this.atlases.clear()
    this.rugs?.forEach((p) =>
      p.then((tex) => {
        if (tex) this.g.deleteTexture(tex)
      })
    )
    this.rugs?.clear()
    this.madder = this.prism = null
    for (const p of this.fields.values())
      p.then(
        (m) => m.dispose(),
        () => {}
      )
    this.fields.clear()
    this.cached?.whole?.dispose()
    this.cached?.bay?.dispose()
    if (this.opaque) this.g.deleteTexture(this.opaque)
    this.silver.dispose()
    this.speed?.destroy()
    this.quick?.destroy()
    this.coat.destroy()
    this.air.destroy()
    this.sea.dispose()
    this.smoke?.dispose()
    this.lamps?.dispose()
  }
}
