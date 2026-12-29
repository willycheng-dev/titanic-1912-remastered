// The video uses object-fit:contain. Measure the picture, excluding letterbox
// bars, in physical pixels. Choose the smallest tier that can fully resolve it.
// HLS may still step down for low throughput or dropped frames.
export function pictureCap(levels, width, height, density, conserve) {
  if (!(width > 0 && height > 0) || !levels.length) return -1
  if (conserve) return 0
  const ratio = Math.max(1, density || 1)
  for (const [i, level] of levels.entries()) {
    const px = Math.min(width / level.width, height / level.height) * ratio
    // Allow for a few layout pixels or rounding in the operating system's DPR.
    if (px <= 1.025) return i
  }
  return levels.length - 1
}

// The short feature is 40:17, with a 960-wide light stream and a
// 1920-wide detailed stream. A tall 412 CSS px phone can show 1440 real
// pixels horizontally. The automatic choice never overrides the HD button.
export function featureHD(width, height, density, connection) {
  if (connection?.saveData || /2g|3g/.test(connection?.effectiveType || '')) return false
  if (connection?.downlink > 0 && connection.downlink < 5.5) return false
  const display = Math.min(width, height * 40 / 17)
  return display >= 900 || display * Math.max(1, density || 1) >= 1024
}
