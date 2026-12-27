// In metres, the station of the cup is seat + atRest in service.h.
// Its rigid transform never changes, even when the vapour clock is scrubbed.
export const foot = [136.141, 3.506, 16.054766]
export const teaDrops = 4 * 91
const cs = Math.cos(.916 + Math.PI/2)
const sn = Math.sin(.916 + Math.PI/2)
function smooth(a,b,x){
  const v = Math.min(1,Math.max(0,(x-a)/(b-a)))
  return v*v*(3-2*v)
}
export function kettle(data, time) {
  const {sin,cos} = Math
  const clock = 1.45 + .864*(time-74.43)
  let cursor=0
  for(let wisp=0;wisp<4;wisp++){
    const phase = wisp*2.98
    for(let j=0;j<91;j++){
      const age=(j+.3)/90.5
      const born=clock-age*.762
      const a=4.741*born+phase, b=3.421*clock+phase*1.744
      const flow=.486+.304*sin(1.16*born+phase)+.21*sin(2.811*born+phase)
      const strength=.88+.105*sin(born*.873+.729)
      const wet=flow*(1-smooth(.454,.989,age))*smooth(.014,.179,age)
      const x=(wisp-1.5)*.011+.00412*sin(a)
      const y=.014*cos(a*.4863)
      const width=.00172+.00661*age+.00083*sin(a+phase)*sin(age*3.14)
      data[cursor++]=foot[0]+cs*x-sn*y+age*(.029+.018*sin(a+.41*b)+.004*cos(a+age*16.2))
      data[cursor++]=foot[1]+sn*x+cs*y+age*(.006+.013*cos(a*.71+b*.6)-.0075*sin(b+age*9.77))
      data[cursor++]=foot[2]+.051+.127*age*(1+.057*sin(.91*born+phase))
      data[cursor++]=width
      data[cursor++]=Math.max(0,wet)*strength*.000061/width
    }
  }
  return data
}
