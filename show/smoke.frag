uniform highp sampler3D eddy;
uniform int moving;
in vec3 line;
flat in vec4 body,parcel;
out vec4 frag;
float swirl(vec3 u,float r){return textureLod(eddy,u*(1./64.),r).r-.5;}
void main(){
 vec3 v=normalize(line-eye);
 vec3 q=body.xyz-eye;
 float r=body.w;
 float h=dot(q,v);
 vec3 sep=(v*h-q)/r;
 float limb=1.-dot(sep,sep);
 if(h<.0||limb<=.0)discard;
 float interval=sqrt(limb);
 float t=parcel.x;
 float power=.0,phase=.0;
 vec3 frame=vec3(body.x-parcel.x*10.91,body.y+parcel.x*3.5,body.z)*.196;
 vec3 dir=keyLight;
 vec3 offset=sin(vec3(.214,.252,.197)*parcel.y)+tick*vec3(-.196,.106,.372);
 int n=moving==1?2:4;
 float mip=max(.0,log2(.00927*parcel.w/r));
 for(int i=0;i<4;i++){
  if(i>=n)break;
  vec3 x=sep+interval*(2.*(float(i)+.5)/float(n)-1.)*v;
  float skin=1.-dot(x,x);
  vec3 P=x*2.86+frame+offset;
  float core=swirl(P,mip);
  float grain=swirl(P*2.58+vec3(.9*core,.21*t,.12*t),mip+.22);
  float billow=swirl(P*7.58+vec3(.4*t,.2*grain,.83*core),mip+.82);
  float sigma=max(.0,.417+1.13*core+.669*grain+.483*billow);
  float rho=sigma*skin*skin*min(1.,skin*3.);
  power+=rho;
  phase+=rho*sat(.67+.58*dot(x,dir)-.39*core-.267*swirl(P+dir*.53,mip));
 }
 float plume=weather==0?1.-smoothstep(4.37,10.,t):.0;
 // A common advected field breaks up otherwise independent round
 // parcels into ragged streaks as the three wakes start to merge.
 vec3 along=(body.xyz+sep*r+tick*vec3(-10.91,3.5,-.363))*vec3(.141,.173,.223);
 float broken=swirl(along,mip*.76)+.48*swirl(along*2.41,mip+.13);
 float shear=clamp(.974+1.987*broken,.136,1.742);
 float optical=parcel.z*power*interval*(5.81+3.73*plume)/float(n);
 optical*=mix(1.,shear,smoothstep(.153,1.677,t));
 float alpha=1.-exp(-optical);
 if(alpha<.00005)discard;
 float toward=sat(dot(v,keyLight));
 // The rim is direct scatter, the optically thick core receives skylight only.
 vec3 ambient=skyIrradiance*(.132-.053*alpha);
 vec3 color=ambient+keyPower*vec3(.118,.106,.094)*(.117+.87*phase/max(.0001,power))*(1.+.46*toward*toward)*(1.-.63*alpha);
 // Backlit soot has a denser core than a water-vapour cloud. Colour
 // the rim with the direct source and attenuate penetration into it.
 float shelter=clamp(power/float(n)*3.458,.0,1.);
 vec3 soot=skyIrradiance*(.066-.047*shelter);
 soot+=keyPower*vec3(.054,.049,.047)*(.691+.321*phase/max(.0001,power))*(1.-.692*shelter);
 color=mix(color,soot,plume);
 color=mix(color,skyIrradiance*mix(.62,.382,plume),1.-exp(-.00066*parcel.w));
 frag=vec4(display(color)*alpha,alpha);
}
