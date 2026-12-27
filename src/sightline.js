// Optional tail on an existing #view/<time> link. The standard lens is
// recomputed for this device, then the same orbit and magnification applied.
// A room walk has an eye position and collision history, so stays time-only.
export const orbitable = s => s?.key === 'ship' || s?.key === 'night'
export function sightline({s, x, y, z}) {
  if (!orbitable(s) || ![x, y, z].every(Number.isFinite)) return ''
  const v = [Math.atan2(Math.sin(x), Math.cos(x)), y, z].map(n => Number(n.toFixed(6)))
  if (v[0] === 0 && v[1] === 0 && v[2] === 1) return ''
  return '/' + v.join(',')
}
export function readSightline(value) {
  if (!value || value.length > 60) return null
  const a = value.split(',')
  if (a.length !== 3 || a.some(x => !/^-?(?:\d+|\d*\.\d+)$/.test(x))) return null
  const [x,y,z] = a.map(Number)
  if (Math.abs(x) > 3.141593 || Math.abs(y) > 1.37 || z < .36 || z > 2) return null
  return { x, y, z }
}
