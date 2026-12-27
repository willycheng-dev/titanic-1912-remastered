// The independent meshopt packets have a maximum eight MiB Zstd window.
// Use native decompression where available. The JS path keeps rendering
// the loading and navigation UI without requiring Wasm or a shared heap.
import { Decompress } from './vendor/fzstd.mjs'

export async function unzipRoom(data, size) {
  const packet = new Blob(data)
  if (typeof DecompressionStream === 'function' && packet.stream) {
    try {
      const result = await new Response(
        packet.stream().pipeThrough(new DecompressionStream('zstd'))
      ).arrayBuffer()
      if (result.byteLength === size) return result
    } catch {}
  }
  const bytes = new Uint8Array(size)
  let written = 0, slice = performance.now()
  const decoder = new Decompress((b) => {
    if (written + b.length > size) throw Error('Model overflow')
    bytes.set(b, written)
    written += b.length
  })
  for (let i = 0; i < data.length; i++) {
    const part = data[i]
    for (let start = 0; start < part.length;) {
      const end = Math.min(part.length, start + 131072)
      const final = i === data.length - 1 && end === part.length
      decoder.push(part.subarray(start, end), final)
      if (!final && performance.now() - slice > 10) {
        if (globalThis.scheduler?.yield) await globalThis.scheduler.yield()
        else await new Promise((done) => setTimeout(done, 0))
        slice = performance.now()
      }
      start = end
    }
  }
  if (written !== size) throw Error('Incomplete model')
  return bytes.buffer
}
