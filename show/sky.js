import stars from './stars.json'
import { norm } from './gpu.js'
// Sun position, diffuse light and shadow directions share the film's world frame.
const setup = {
  day:      [[.473, .524, .564], [.218, .297, .375], [.024, .037, .048], [.108, .167, .214], 1.23, 1.51, .142],
  dusk:     [[1.013, .629, .324], [.382, .334, .334], [.068, .061, .097], [.104, .168, .258], 1.02, 1.45, .111],
  twilight: [[.128, .097, .083], [.106, .127, .183], [.018, .029, .057], [.042, .086, .158], 1.33, 1.66, .183],
}
export function sunlight(key='day', azimuth, cloud, place) {
  const sky = stars[key], outside = place === 'ship'
  // The open sea has one world-space sun. In the interiors the skylight,
  // side windows and baked indirect volumes were surveyed for these headings.
  const sash = {suite:[2.213,.206,.873], cafe:[.885,.182,.753], dine:[1.29,.229,1.032]}[place]
  const bearing = outside ? sky.azimuth : (sash?.[0] ?? azimuth ?? 1.2)
  const h = outside ? sky.altitude : (sash?.[1] ?? .438)
  const c = Math.cos(bearing), s = Math.sin(bearing)
  const [lamp, ambient, sea, edge, stop, energy, radius] = setup[key]
  const scale = sash?.[2] ?? 1
  return {
    id: key === 'day' ? 4 : 5,
    weather: {day:0,dusk:1,twilight:2}[key],
    deck: outside,
    keyLight: [c * Math.cos(h), s * Math.cos(h), Math.sin(h)],
    keyPower: outside ? lamp : [2.36, 2.013, 1.639].map(x => x * scale),
    keyWidth: outside ? radius : .082,
    edgeLight: norm([-c,-s,.47]),
    edgePower: outside ? edge : [.182,.309,.466],
    edgeWidth: .41,
    skyIrradiance: outside ? ambient : [.458,.621,.893],
    floorIrradiance: outside ? sea : [.211,.176,.142],
    ambientFill: outside ? [.0044,.0054,.0069] : [.04,.054,.062],
    exposure: outside ? stop : .77,
    morning:0, afternoon:sash?1:0,
    vaultPitch: outside ? 1 : .49,
    sh: sky.sh.map(v=>v*(outside ? energy : 3.59)),
    orient: [c,s], sky:key, opacity:1,
  }
}
export async function daylight(scene, key, tier = 1) {
  // During a quick change of camera the startup dome and the final dome
  // can be in flight together. The order in which images decode must
  // never replace a resident 4K horizon with the 2K startup version.
  const level = +(tier > 0)
  scene.skyDetail ??= {}
  scene.skies ??= {}
  if (scene.skyDetail[key] >= level) return scene.skies[key]
  const { tex } = await scene.getMap(key + (level ? '' : 'M'))
  if (scene.skyDetail[key] >= level) return scene.skies[key]
  const g = scene.g
  g.bindTexture(g.TEXTURE_2D, tex)
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.REPEAT)
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE)
  scene.skies[key] = tex
  scene.skyDetail[key] = level
  return tex
}
export function sunUniforms(program, scene) {
  const L = scene.light
  const tex = L.sky && scene.skies?.[L.sky]
  program.sampler('skydome', 13, tex || null)
  program.f('vaultPitch', L.vaultPitch || 1)
  program.f('morning', L.morning || 0)
  program.i('weather', L.weather ?? 0)
  program.i('onDeck', +(L.deck ?? false))
  const [x, y, z] = scene.camera?.pos || [125, 0, 20]
  const t = scene.t - ([8, 138, 143][L.weather] || 0)
  const a = .000925
  program.v('skyDrift', [(.79 * (x - 134.55) - 6.34 * t)*a, (.79 * y - 3.67 * t)*a, .79 * z*a])
  program.f('skyWeight', tex ? (L.opacity ?? 1) : 0)
  if (tex) {
    program.v2('north', L.orient)
    program.v('sh[0]', L.sh)
  }
}
