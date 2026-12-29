// Build just the patch that the berg can touch. The compact mobile mesh
// has strakes up to 10 m long. Splitting longest edges in a common metric
// preserves the measured shell and produces the same nodes on both sides
// of a seam. No extra file request and no tessellation in the render loop.
export const gridWidth = 385, gridHeight = 57
export function fairing({ verts, faces }) {
  const count = verts.byteLength / 24
  let bytes = new Uint8Array(verts.byteLength + 32768 * 24)
  bytes.set(verts)
  let xyz = new Float32Array(bytes.buffer), normal = new Int16Array(bytes.buffer)
  const refined = new Map(), shared = new Map()
  const width = gridWidth, height = gridHeight
  const survey = new Float32Array(width * height)
  const detailed = faces.length > 1000000
  const dx = 1 / (detailed ? .39 : .72), dz = 1 / (detailed ? .29 : .49)
  let n = count
  function middle(i, j) {
    if (j < i) [i, j] = [j, i]
    const key = i * 0x200000 + j
    let k = shared.get(key)
    if (k !== undefined) return k
    k = n++
    if (24 * n > bytes.length) {
      const expanded = new Uint8Array(bytes.length + 32768 * 24)
      expanded.set(bytes)
      bytes = expanded
      xyz = new Float32Array(bytes.buffer)
      normal = new Int16Array(bytes.buffer)
    }
    for (let q = 0; q < 3; q++) xyz[k*6+q] = (xyz[i*6+q]+xyz[j*6+q])*.5
    for (let q = 6; q < 8; q++) normal[k*12+q] = Math.round((normal[i*12+q]+normal[j*12+q])*.5)
    for (let q = 16; q < 20; q++) bytes[k*24+q] = (bytes[i*24+q]+bytes[j*24+q]+1)>>1
    for (let q = 20; q < 24; q++) bytes[k*24+q] = bytes[i*24+q]
    shared.set(key, k)
    return k
  }
  const length = (i,j) => ((xyz[6*i]-xyz[6*j])*dx)**2 + ((xyz[6*i+2]-xyz[6*j+2])*dz)**2
  function bisect(a,b,c, out) {
    const u=length(a,b), v=length(b,c), w=length(c,a)
    if (Math.max(u,v,w) <= 1) { out.push(a,b,c); return }
    if (v>u && v>=w) [a,b,c]=[b,c,a]
    else if (w>u) [a,b,c]=[c,a,b]
    const m=middle(a,b)
    bisect(a,m,c,out)
    bisect(m,b,c,out)
  }
  for (let j=0;j<faces.length;j+=3) {
    const i=faces[j], type=bytes[i*24+20]
    if (type!==1 && type!==4) continue
    const a=i*6, b=faces[j+1]*6, c=faces[j+2]*6
    if (Math.max(xyz[a+1],xyz[b+1],xyz[c+1])<.04) continue
    // A quarter-metre starboard height field for the ice contact solver.
    // Sample the actual two LODs, not the maximum beam of the ship.
    const ax=(xyz[a]-5.55)*4, bx=(xyz[b]-5.55)*4, cx=(xyz[c]-5.55)*4
    const az=(xyz[a+2]+10)*4, bz=(xyz[b+2]+10)*4, cz=(xyz[c+2]+10)*4
    const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.0001))
    const x1=Math.min(width-1,Math.floor(Math.max(ax,bx,cx)+.0001))
    const z0=Math.max(0,Math.ceil(Math.min(az,bz,cz)-.0001))
    const z1=Math.min(height-1,Math.floor(Math.max(az,bz,cz)+.0001))
    const det=(bx-ax)*(cz-az)-(cx-ax)*(bz-az)
    if (Math.min(ax,bx,cx)>width || Math.max(ax,bx,cx)<-1 ||
        Math.min(az,bz,cz)>height || Math.max(az,bz,cz)<-1 || Math.abs(det)<.000001) continue
    for(let z=z0;z<=z1;z++) for(let x=x0;x<=x1;x++) {
      const u=((x-ax)*(cz-az)-(z-az)*(cx-ax))/det
      const v=((z-az)*(bx-ax)-(x-ax)*(bz-az))/det
      if (Math.min(u,v,1-u-v)<-.0001) continue
      const k=z*width+x
      survey[k]=Math.max(survey[k], (1-u-v)*xyz[a+1]+u*xyz[b+1]+v*xyz[c+1])
    }
    // Don't refine centreline caps or the flat tank top at the keel.
    if (Math.max(az,bz,cz)<2.3 || Math.min(az,bz,cz)>55 ||
        Math.min(xyz[a+1],xyz[b+1],xyz[c+1])<0) continue
    const out=[]
    bisect(i,b/6,c/6,out)
    if(out.length>3) refined.set(j,out)
  }
  return {verts:bytes.subarray(0,n*24), refined, survey}
}
