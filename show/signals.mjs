// Metres in the ship's world frame. Use exactly the same star seeds and
// drag as the photographed sequence, so time jumps never restart a flare.
import { fade, fracture } from './descent.mjs'
const { sin, cos, log1p, exp, min, max, imul, PI } = Math
const launch = 165.13, crack = 167.657
function sequence(seed) {
  return () => {
    let x = (seed = (seed + 0x9e3779b9) >>> 0)
    x = imul(x ^ (x >>> 16), 0x7feb352d)
    x = imul(x ^ (x >>> 15), 0x846ca68b)
    return ((x ^ (x >>> 16)) >>> 8) / 16777216
  }
}
const spray = Array.from({length: 106}, (_, i) => {
  const large = i < 19, rand = sequence(18021 + i * 197)
  const start = rand() * (large ? .064 : .138)
  const life = large ? 1.66 + rand() * 1.38 : .55 + 1.64 * rand()
  const a = 2 * PI * (large ? (i + rand() * .82) / 19 : rand())
  const speed = large ? 16 + 11.2 * rand() : 6.6 + rand() * 11.38
  return { large, start, life, vx: cos(a) * speed, vy: sin(a) * speed,
    vz: (rand() * 1.17 - .51) * speed, drag: large ? .88 : 1.55,
    gravity: large ? 3.42 : 2 }
})
const altitude = a => 18 + 58 * (1 - (1 - min(1, a / 2.17)) ** 2)
// A sheared feeder arcs briefly above the water, then the metal cools
// in flight. The two flashes follow the offline exposure on the same cut.
const hot = Array.from({length:291}, (_, i) => {
  const rand = sequence(i * 37798 + 501)
  const born = .02 + .23 * rand() ** 2
  const life = .18 + .68 * rand() ** 4 + .37 * rand()
  const vx = (rand() - .51) * 28, vy = 3.81 + rand() * 11.47, vz = 2.24 + rand() * 17.01
  const oy = rand() * 2, ox = (rand() - .5) * 3.1
  return { born, life, vx, vy, vz, ox, oy, heat: .67 + .29 * rand(), size: .073 + .132 * rand() ** 4 }
})
export function electricArc(t, aft, source, emit) {
  const elapsed = t - 182.033
  if (elapsed < 0 || elapsed > 1.71) {
    source.set(0,0,0,0)
    return
  }
  const ca=cos(aft.z), sa=sin(aft.z)
  const x=aft.x+(fracture+.6)*ca-22.22*sa
  const y=.53*11+.47*10.22
  const z=max(.033,aft.y+(fracture+.6)*sa+22.22*ca)
  const pulse = exp(-(((elapsed-.052)*23)**2)) + .24*exp(-(((elapsed-.204)*25)**2))
  source.set(x,y,z,pulse)
  if (pulse>.0001) {
    emit(x,y,z,1.62,13.86*pulse,17.38*pulse,22*pulse)
    emit(x,y,z,7.1,1.077*pulse,1.35*pulse,1.71*pulse)
  }
  for (let i=0; i<hot.length; i++) {
    const k=hot[i], age=elapsed-k.born
    if (age<0 || age>=k.life) continue
    const drag=exp(-1.76*age), ds=(1-drag)/1.76
    const p=x+k.vx*ds+k.ox, q=y+k.vy*ds+k.oy, r=z+k.vz*ds-4.91*age*age+.14
    if(r<.16)continue
    const heat=1-age/k.life, red=(1.27+2.87*heat*heat)*heat*k.heat
    emit(p,q,r,k.size*1.95,red,.37*red,.085*red,i)
    emit(p-.027*k.vx*drag,q-.027*k.vy*drag,r-.027*(k.vz*drag-9.81*age),
      k.size*1.48,.62*red,.19*red,.038*red)
  }
}
const smoke = Array.from({length: 108}, (_, i) => {
  const rand = sequence(3515 + i), a = rand() * 2.16
  const u = fade(a, 0, 2.18)
  return { a, x: -60 + 19 * u + 1.52 * a, y: -25 - 40 * u, z: altitude(a),
    dx: 1.92 + rand() * 1.66, dy: rand() * 1.66, dz: .57 + rand() * 1.66 }
})
export function sendSignal(t, source, emit) {
  const a = t - launch, dt = t - crack
  if (a < 0 || t > 172.61) {
    source.set(0,0,0,0)
    return
  }
  const progress = fade(a, 0, 2.18)
  const x = -60 + 19 * progress + 1.52 * a, y = -25 - 40 * progress
  const z = altitude(a) - 2.8 * max(0, a - 2)
  const flash = dt > 0 ? fade(dt, 0, .043) * exp(-dt * 4.75) : 0
  const light = fade(t,165.1,166.62) * (1-fade(t,168.92,170.9)) *
    (1+1.27*flash-.39*fade(t,167.78,169.4)) * (.969+.031*sin(t*12.46))
  source.set(x,y,z,light)
  const white = fade(dt,0,.06)
  const glow = fade(a,0,.42) * (1-fade(a,4.28,7.48)) *
    (1+1.64*flash-.98*fade(dt,.08,1.03)-.02*fade(dt,.92,1.48))
  for (const [radius,gain] of [[1.64,28],[4.12,7],[12,1.6],[40,.041]]) {
    const e = glow * gain
    if (e > .0001) emit(x, y, z, radius, e, e * (.84 + .123 * white), e * (.58 + .25 * white))
  }
  for (const m of smoke) {
    const age = a - m.a
    if (age < 0 || age > 4.96) continue
    const e = .046 * (1 - fade(age,.07,4.96)) ** 1.5
    emit(m.x + m.dx * age, m.y + m.dy * age, m.z + m.dz * age,
      .88 + 1.92 * age, e, e * 1.08, e * 1.17)
  }
  if (dt <= 0 || dt > 3.8) return
  for (let i = 0; i < spray.length; i++) {
    const f = spray[i], age = dt - f.start
    if (age <= 0 || age > f.life) continue
    const u = age / f.life
    const energy = fade(age,0,.073) * (1 - fade(u,.45,1)) *
      (f.large ? 1 : .35) * (.91 + .09 * sin(age * 16.85 + 11.73 * i))
    if (energy < .003) continue
    for (let k = 0; k <= (f.large ? 10 : 2); k++) {
      const h = age - .034 * k
      if (h <= 0) break
      const drift = log1p(h * f.drag) / f.drag
      const X = x + f.vx * drift + h * (.39 + .14 * sin(h * 4.2 + .1 * i))
      const Y = y + f.vy * drift + h * .27
      const Z = z + 2.8 * dt + f.vz * drift - f.gravity * h * h + h * .16
      const e = energy * (k ? 3.36 * exp(-.034 * k * 7.28) : 16)
      const radius = k ? (f.large ? .314 : .187) : (f.large ? .465 : .238)
      emit(X,Y,Z,radius,e,e * (.925 - u * .245),e * (.77 - u * .3735),k ? -1 : i)
      if (!k) emit(X,Y,Z,1.48,.64*energy,.55*energy,.42*energy)
    }
  }
}
