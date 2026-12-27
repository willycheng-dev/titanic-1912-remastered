// Three travelling bands of gravity waves. Evaluate only the two instants
// bracketing the playhead, even on a backwards seek. This is a smaller version
// of the ocean in the film. There is no animated sequence to download.
const {sin,cos,PI,exp,sqrt,log,max,floor} = Math
const N=64, A=N*N, mask=N-1, Hz=16, tau=PI*2
const cosines=new Float32Array(N), sines=new Float32Array(N)
const rev=new Uint8Array(N)
for(let k=0;k<N;k++){
  cosines[k]=cos(k*tau/N)
  sines[k]=sin(k*tau/N)
  let code=0
  for(let bit=1;bit<N;bit*=2)code=(code<<1)+!!(bit&k)
  rev[k]=code
}
function butterfly(re,im,base,step){
  for(let x=0;x<N;x++){
    const y=rev[x]
    if(x>=y)continue
    const i=base+x*step,j=base+y*step
    let s=re[i];re[i]=re[j];re[j]=s
    s=im[i];im[i]=im[j];im[j]=s
  }
  for(let n=2;n<=N;n*=2){
    const half=n>>1, offset=half*step, d=N/n
    for(let i=0;i<half;i++){
      const c=cosines[i*d],s=sines[i*d]
      for(let k=i;k<N;k+=n){
        const a=base+k*step,b=a+offset
        const x=re[b]*c-im[b]*s,y=im[b]*c+re[b]*s
        re[b]=re[a]-x; im[b]=im[a]-y
        re[a]+=x; im[a]+=y
      }
    }
  }
}
function inverse(x,y){
  for(let i=0;i<N;i++)butterfly(x,y,i*N,1)
  for(let i=0;i<N;i++)butterfly(x,y,i,N)
}
const array=()=>new Float32Array(A)
function encode(x){
  return x<=-1?1:x>=1?255:128.5+x*127
}
class Band {
  constructor(span,low,high,rms,skew,seed) {
    this.cell=span/N
    this.peak=4.5*rms
    this.startR=array();this.startI=array();this.frequency=array()
    this.factorX=array();this.factorY=array()
    const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)+.5)/4294967296
    let energy=0
    for(let j=0;j<N;j++)for(let i=0;i<N;i++){
      const a=i+j*N
      const x=tau*(i>N/2?i-N:i)/span,y=tau*(j>N/2?j-N:j)/span
      const k=sqrt(x*x+y*y)
      if(!k||i===N/2||j===N/2)continue
      const wind=(.861*x-.508*y)/k
      const crossing=.09+.91*wind**4*(wind<0?.22:1)
      const rolloff=exp(-.5*((tau/(k*high))**2+(k*low/tau)**2))
      const amp=sqrt(-log(rand())*crossing)*rolloff/(k*k)
      const phase=tau*rand()
      this.startR[a]=amp*cos(phase)
      this.startI[a]=amp*sin(phase)
      this.frequency[a]=sqrt(9.81*k+.000074*k*k*k)
      this.factorX[a]=-y*(.5*skew/k)
      this.factorY[a]=x*(.5*skew/k)
      energy+=amp*amp*.5
    }
    const scale=rms/sqrt(energy)
    for(let a=0;a<A;a++){this.startR[a]*=scale;this.startI[a]*=scale}
  }
  field(t,work,bytes,offset){
    const [re,im,dx,dy]=work
    for(let a=0;a<A;a++){
      const phi=t*this.frequency[a],c=cos(phi),s=sin(phi)
      re[a]=this.startR[a]*c+this.startI[a]*s
      im[a]=this.startI[a]*c-this.startR[a]*s
    }
    // Hermitian height field. The two horizontal displacement components
    // fit in one complex transform, in phase quadrature with elevation.
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){
      const a=y*N+x,b=((-y)&mask)*N+((-x)&mask)
      const u=re[a]+re[b],v=im[a]-im[b]
      dx[a]=this.factorX[a]*u-this.factorY[a]*v
      dy[a]=this.factorY[a]*u+this.factorX[a]*v
    }
    inverse(re,im);inverse(dx,dy)
    const m=.5/this.cell
    for(let y=0;y<N;y++)for(let x=0;x<N;x++){
      const a=y*N+x
      const r=y*N+((x+1)&mask),l=y*N+((x-1)&mask)
      const t=((y+1)&mask)*N+x,b=((y-1)&mask)*N+x
      const du=(re[r]-re[l])*m,dv=(re[t]-re[b])*m
      const ux=1+(dx[r]-dx[l])*m,uy=(dx[t]-dx[b])*m
      const vx=(dy[r]-dy[l])*m,vy=1+(dy[t]-dy[b])*m
      const jac=ux*vy-uy*vx, scale=2.05/max(.29,jac)
      const at=offset+a*4
      bytes[at]=encode((vy*du-vx*dv)*scale)
      bytes[at+1]=encode((ux*dv-uy*du)*scale)
      bytes[at+2]=encode(re[a]/this.peak)
      bytes[at+3]=encode((1-jac)*1.51)
    }
  }
}
export class Seas {
  constructor(){
    this.bands=[
      new Band(187,6.92,49.81,.448,.951,6237),
      new Band(41.5,1.128,9.1,.178,1.148,1977),
      new Band(7.81,.216,1.92,.031,.876,9740)
    ]
    this.work=[array(),array(),array(),array()]
    this.bytes=new Uint8Array(A*4*3)
    this.phase=[null,null]
  }
  refresh(seconds,upload){
    const position=Hz*seconds,a=floor(position)
    let dirty=false
    for(let slice=a;slice<=a+1;slice++){
      const slot=slice&1
      if(this.phase[slot]===slice)continue
      upload(slot,this.sample(slice))
      this.phase[slot]=slice
      dirty=true
    }
    return {dirty,tween:(a&1)?1-(position-a):position-a}
  }
  sample(frame){
    for(let i=0;i<3;i++)this.bands[i].field(frame/Hz,this.work,this.bytes,i*4*A)
    return this.bytes
  }
}
export class SpectralAtlas extends Seas {
  constructor(g){
    super()
    const t=g.TEXTURE_2D_ARRAY
    this.tex=g.createTexture()
    g.bindTexture(t,this.tex)
    g.texStorage3D(t,7,g.RGBA8,N,N,6)
    g.texParameteri(t,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR)
    g.texParameteri(t,g.TEXTURE_MAG_FILTER,g.LINEAR)
  }
  light(g,program,seconds){
    const t=g.TEXTURE_2D_ARRAY
    program.sampler('bands',4,this.tex,t)
    const frame=this.refresh(seconds,(slot,bytes)=>{
      g.texSubImage3D(t,0,0,0,slot*3,N,N,3,g.RGBA,g.UNSIGNED_BYTE,bytes)
    })
    if(frame.dirty)g.generateMipmap(t)
    program.f('tween',frame.tween)
  }
}
