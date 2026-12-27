// Matched to the film's four exterior lenses. Units are metres and
// fractions of the image width. Ease the vertical lens shift out as
// a player tilts away from the original gaze.
const mix = (a, b, t) => a + t * (b - a)
const smooth = (a, t) => {
  const x = Math.min(1, Math.max(0, (t - a) / (1 - a)))
  return x * x * (3 - 2 * x)
}
export function oceanLens({ id, start, end }, time, aspect, fallback) {
  if (![0, 1, 27, 28].includes(id)) return fallback
  const u = Math.max(0, Math.min(1, (time - start) / (end - start)))
  const path = 1.32 * u - .32 * u * u
  let pos, centre, f
  if (id === 0) {
    pos = [-173 + 205 * u, -195 + 56 * u, 149 - 93 * u]
    centre = [93 + 32 * u, 0, 8 + 8 * u]
    f = .81 - .037 * u
  } else if (id === 1) {
    pos = [-66 + 44 * u, -64 + 32 * u, 2.64 + 12.19 * u * u]
    centre = [20 + 40 * u, 0, 14 + 6 * u]
    f = .71 + .093 * u
  } else if (id === 27) {
    pos = [344 - 86 * u, -198 + 32 * u, 22 - 5 * u]
    centre = [111 + 24 * u, 0, 22]
  } else {
    pos = [-37 + 64 * path, -153 - 273 * path, 18 + 8 * path]
    centre = [127, 0, 24]
  }
  const [x, y, z] = pos
  const [dx, dy, dz] = centre.map((c, i) => c - pos[i])
  const range = Math.hypot(dx, dy, dz)
  let pan = Math.atan2(dx, dy), rise = dz / range
  const first = Math.atan2(-x, -y), last = Math.atan2(269.1 - x, -y)
  if (id === 0) {
    pan = mix(pan, .5 * (first + last), smooth(.314, u))
    rise -= .008
    f = Math.min(f * (.861 - .093 * smooth(.511, u)), .437 / Math.tan((last - first) * .5))
  } else if (id === 1) {
    f *= .962 + .038 * u
    rise += .034 - .048 * u
  } else {
    const blue = id === 28
    const a = blue ? first : -1.246
    const b = blue ? last : last + .086
    pan = .5 * (a + b) - (blue ? .007 - .02 * path : 0)
    f = (blue ? .385 - .208 * path : .50) / Math.tan(.5 * (b - a))
  }
  let at = [x + Math.sin(pan) * range, y + Math.cos(pan) * range, z + range * rise / Math.sqrt(1 - rise * rise)]
  const wide = Math.max(1, (40 / 17) / aspect)
  const reframe = smooth(0, (2.19 - aspect) / 1.17)
  const pull = wide ** mix(id === 1 ? .26 : .57, id === 1 ? .34 : id === 0 ? .203 : .136, reframe)
  const camera = at.map((v, i) => mix(v, pos[i], pull))
  camera[2] = Math.max(id === 1 ? 2.64 : 7, camera[2])
  let aperture = .2125 * wide ** (id === 1 ? .53 : .47) / f
  if (reframe > 0) {
    // Bracket the mastheads and extremities in yaw at the actual *new*
    // camera position. Extending the original move and widening both axes
    // independently can otherwise hide the liner in the fog on narrow screens.
    const size = id === 0 ? .765 + .074*u : id === 1 ? .89+.052*u : id === 27 ? .817+.021*u : .835-.212*path
    // The subtended angle of a line of half-length b at radius r is
    // atan2(2*b*r*sin(theta),r*r-b*b). Invert it to dolly clear of the
    // 80-degree vertical gate, smoothly, before choosing the lens.
    const half = 134.55
    const radius = Math.hypot(camera[0] - half, camera[1])
    const angular = 2 * Math.atan(Math.tan(40 * Math.PI / 180) * aspect * size)
    const cot = -camera[1] / (radius * Math.tan(angular))
    const minRadius = half * (cot + Math.hypot(cot, 1))
    const difference = minRadius - radius
    const dolly = 1 + reframe * .5 * (difference + Math.hypot(difference, 18)) / radius
    camera[0] = half + (camera[0] - half) * dolly
    camera[1] *= dolly
    const [px, py] = camera
    const left = Math.atan2(-px, -py)
    const right = Math.atan2(269.1 - px, -py)
    const bias = id === 1 ? -.015 + .012 * u : id === 27 ? -.009 : 0
    const middle = (left + right) * .5 + bias * (right - left)
    aperture = mix(aperture, Math.tan(.5 * (right - left)) / (size * aspect), reframe)
    const along = id === 1 ? Math.hypot(46 - px, py) : Math.hypot(116 - px, py)
    const height = id === 0 ? 12 : (id === 1 ? 14.4 + 3.6*u : 19)
    const focus = [px + Math.sin(middle)*along, py + Math.cos(middle)*along, height]
    at = at.map((q, i) => mix(q, focus[i], reframe))
  }
  const fov = Math.atan(aperture) * 360 / Math.PI
  return { pos:camera, at, fov:Math.min(fov, 85), level:1 }
}
