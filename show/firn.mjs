// The angular direction wraps, the vertical coordinate stops at the summit.
// Values trace the 1088 x 403 index topology of the full-resolution berg.
export function layers(data) {
  if (data && data.byteLength >= 12) {
    const words = new DataView(data)
    const width = words.getUint16(4,true), rows = words.getUint16(6,true)
    const stride = words.getUint16(8,true)
    if (words.getUint32(0) === 0x46495231 && [2,4,8].includes(stride) &&
        width * stride === 1088 && rows === Math.ceil(402 / stride) + 1 &&
        data.byteLength === 12 + 8*width*rows) {
      return { width, rows, stride, rgba: new Uint8Array(data,12) }
    }
  }
  // Keep the complete glacial surface and dynamic lighting if a coefficient
  // packet is lost. A real sampler must remain bound even for that branch.
  return { width: 1, rows: 1, stride: 0, rgba: new Uint8Array([128,128,255,128,81,97,77,85]) }
}
