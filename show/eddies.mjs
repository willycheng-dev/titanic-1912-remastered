// Tileable density in a moving, world-space volume. Integer lattice periods
// make all three trilinear seams continuous, including when a seek reverses.
export function weatherCells(){
  const size=48
  let state=24861
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  const count=size**3, data=new Uint8Array(4*count)
  const white=Float32Array.from({length:count},random)
  const mix=(a,b,t)=>a+(b-a)*t
  for(let i=0;i<4;i++){
    const span=[4,8,16,24][i]
    const d=new Float32Array(size),a=new Int32Array(size),b=new Int32Array(size)
    for(let j=0;j<size;j++){
      const u=(j+.5)*span/size
      const t=u-Math.floor(u)
      d[j]=t*t*(3-2*t)
      a[j]=Math.floor(u)
      b[j]=(a[j]+1)%span
    }
    const pad=i*16127
    let index=i
    for(let z=0;z<size;z++){
      const dz=d[z], u=span*span*a[z],v=span*span*b[z]
      for(let y=0;y<size;y++){
        const dy=d[y],y0=span*a[y]+pad,y1=span*b[y]+pad
        for(let x=0;x<size;x++){
          const l=a[x],r=b[x],dx=d[x]
          const p0=mix(white[u+y0+l],white[u+y0+r],dx)
          const p1=mix(white[u+y1+l],white[u+y1+r],dx)
          const q0=mix(white[v+y0+l],white[v+y0+r],dx)
          const q1=mix(white[v+y1+l],white[v+y1+r],dx)
          data[index]=Math.round(255*mix(mix(p0,p1,dy),mix(q0,q1,dy),dz))
          index+=4
        }
      }
    }
  }
  return data
}
