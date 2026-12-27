import panes from './fanlight.glsl'
import coat from './daylight.frag'
export const transmit = panes + '\n' + coat + '\n'
export function apertureSet(world) {
  const rooms = world?.field?.info?.parts
  return rooms && (rooms.includes('stair') || rooms.includes('prom')) ? 1 : 0
}
