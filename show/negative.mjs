// Nominal working set in MiB for depth, multisample colour, the resolved
// plate, translucent material reads, glow and shafts. This estimates only
// these attachments. deviceMemory is a coarse RAM hint, not available VRAM.
export function mobilePlateBudget({ software, hi, conserve, memory = 4 }) {
  if (software || hi || conserve || memory < 3) return 0
  return memory >= 6 ? 86 : 52
}

export function negative(w, h, budget, floatOK, aa8, aa16) {
  const px = w * h
  if (!budget) return {
    hdr: floatOK,
    samples: px > 2867200 ? 0 : Math.max(0, ...(floatOK ? aa16 : aa8)),
    stride: 2,
  }
  // Small screens benefit most from coverage along the wire rigging.
  // Prefer multisampling to HDR when only one fits. Fall back through
  // single-sample modes and leave the legacy path available on all devices.
  const stride = px > 440000 ? 3 : 2
  const choices = []
  for (const hdr of floatOK ? [true, false] : [false]) {
    const counts = hdr ? aa16 : aa8
    for (const samples of [...counts, 0]) {
      const rgba = hdr ? 8 : 4
      const bytes = px * ((rgba + 4) * (1 + samples) + rgba + rgba / 3 + 4 / stride ** 2)
      if (bytes <= budget * 1048576)
        choices.push({ hdr, samples, stride, bytes })
    }
  }
  // Prefer correct energy in the highlighting pass when coverage is equal.
  choices.sort((a, b) => b.samples - a.samples || Number(b.hdr) - Number(a.hdr))
  return choices[0] || null
}

// 0 = silhouette, 1 = whole ship, 2 = whole ship plus all five detailed
// sections. Pick once for each shot, independently of the GPU cache. Wide
// mobile views budget triangles for the sea. Keep the water-line closeup
// and the three deck passes at full detail on an unmetered capable device.
export function hullLevel(id, {hi, software, memory = 4, connection} = {}) {
  const deck = id >= 2 && id <= 4
  const bow = id === 1
  if (software || connection?.saveData) return deck ? 1 : 0
  const constrained = memory <= 2 || /(^|-)2g|3g/.test(connection?.effectiveType || '') ||
    (connection?.downlink > 0 && connection.downlink < 1.6)
  if (constrained) return deck || bow ? 1 : 0
  return hi || deck || bow ? 2 : 1
}

/**
 * Allocate the negative for the night pass. Preserve linear HDR highlights
 * and deep shadows at the chosen resolution before spending memory on MSAA.
 * The steam plate can outlive a cut, so budget it even when below the sea.
 * Excludes textures, fixed shadow atlases and browser/driver overhead.
 */
export function nightStock({ quality, hdr, memory = 4, saveData = false }) {
  const small = memory < 3 || saveData
  const budget = (small ? 32 : quality ? 156 : memory >= 6 ? 86 : 52) * 1048576
  const rgba = hdr ? 8 : 4
  const steam = quality ? 2 / 3 : 1 / 2
  const master = rgba + 4 // colour + 24 bit depth
  // Resolved plate, glow pyramid, reflected colour/depth, canvas and steam.
  // Allow a small margin for odd raster dimensions and texture alignment.
  const base = master + rgba / 3 + 8 / 4 + 4 + 4 * steam ** 2 + 0.1
  const pixels = Math.min(4e6, Math.floor(budget / base))
  return {
    steam,
    pixels,
    budget,
    plan(w, h, supported, slow) {
      const area = w * h
      const ceiling = slow ? 0 : area < 2500000 ? 4 : 2
      const storage = n => area * (base + master * n)
      const samples = Math.max(0, ...supported.filter(n => n <= ceiling && storage(n) <= budget))
      return { samples, bytes: Math.ceil(storage(samples)) }
    },
  }
}
