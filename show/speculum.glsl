// First-order reflections for the two curved and planar cases.
// The breakfast service has stable world-space dimensions. In addition
// to room radiance, intersect the secondary ray with the adjacent china.
// The liquid and handle receive the same moving rigid frame as the bowl.
vec3 verdure(highp sampler2DArray clothPanels,vec2 uv){
 vec2 uv0=clamp(uv,vec2(.008,.009),vec2(.992,.991))*vec2(1.9375,1.);
 vec2 a=dFdx(uv0),b=dFdy(uv0);
 float rightSide=step(.5,uv.x);
 return lin(textureGrad(clothPanels,vec3(uv0.x-.9375*rightSide,uv0.y,14.+rightSide),a,b).rgb);
}
uniform vec4 service;
uniform mat4 china;
void reflectedCup(inout vec3 colour,inout float limit,vec3 p,vec3 v,vec3 foot,bool mobile,vec3 room){
 vec3 q=p-foot;
 if(v.z<-.0001){
  float plate=(.014-q.z)/v.z;
  if(plate<limit&&plate>.004){
   float d=length(q.xy+plate*v.xy);
   if(d<.0798){
    float rim=smoothstep(.056,.058,d)*(1.-smoothstep(.069,.072,d));
    colour=room*mix(vec3(.874,.788,.613),vec3(.026,.158,.119),rim);
    limit=plate;
   }
  }
 }
 p=mobile?(china*vec4(p+service.xyz,1.)).xyz:q-vec3(0,0,.00675);
 if(mobile)v=mat3(china)*v;
 // Approximate the smoothly turned wall by a truncated ellipsoid.
 vec3 o=(p-vec3(0,0,.054))*vec3(1.,1.,.712);
 vec3 d=v*vec3(1.,1.,.712);
 float b=dot(o,d),a=dot(d,d),u=b*b-a*(dot(o,o)-sq(.0442));
 if(u>.0){
  float t=(-b-sqrt(u))/a,z=p.z+t*v.z;
  if(z>.003&&z<.0653&&t>.001&&t<limit){
   vec3 n=normalize((o+d*t)*vec3(1.,1.,.712));
   vec3 c=vec3(.954,.853,.721)*(.712+.621*dot(n,vec3(.132,-.362,.661)));
   if(z>.046&&z<.057)c=vec3(.023,.093,.057);
   if(z>.063||abs(z-.045)<.0017)c=vec3(.975,.617,.143);
   colour=c*room;limit=t;
  }
 }
}
vec3 silverAt(vec3 at,vec3 d,vec3 far,vec3 e){
 vec3 p=at-service.xyz;
 if(service.w<=0.||dot(p,p)>.439)return far;
 vec3 val=far;
 float limit=1.4;
 if(d.z<-.0001){
  float t=-p.z/d.z;
  float r=length(p.xy+t*d.xy);
  if(t>.002&&t<limit&&r<service.w){
   float weight=(1.-smoothstep(.541,service.w,r))*.59;
   val=mix(far,mix(far*.493,e*vec3(.483,.294,.172),smoothstep(.209,.309,r)),weight);
   limit=t;
  }
 }
 reflectedCup(val,limit,p,d,vec3(-.154,.446,0),true,e);
 reflectedCup(val,limit,p,d,vec3(-.105,-.384,0),false,e);
 reflectedCup(val,limit,p,d,vec3(.382,-.17,0),false,e);
 return val;
}

uniform vec4 silverPane;
uniform mat4 reflectedSpace;
uniform float returnLight;
uniform sampler2D reflectedFrame;
// At most nine distinct silvered surfaces project into the forward
// hemisphere. The first four rows contain angular HDR measurements. The
// bottom third stores their range maps at half resolution.
uniform int wallCount;
uniform float focusPx;
uniform vec4 silverWall[18];
uniform sampler2D opaqueFrame;
vec2 silverUV(vec2 tile,vec3 D,vec3 N,vec3 T,vec3 B){
 vec2 q=vec2(atan(dot(D,T),max(.00001,dot(D,N))),asin(clamp(dot(D,B),-.999999,.999999)));
 return tile+.5+clamp(.3123416*q,vec2(-.482),vec2(.482));
}
vec3 lookingGlass(int k,vec3 pos,vec3 R,float ao){
 vec4 sheet=silverWall[k*2];
 vec3 front=normalize(silverWall[k*2+1].xyz);
 vec3 T=normalize(cross(front,vec3(0,0,1))),B=cross(T,front);
 vec2 tile=vec2(mod(sheet.w,6.),floor(sheet.w/6.));
 vec3 shift=pos-sheet.xyz;
 // Project the reflected ray into the curved depth surface as seen by
 // this pane. A second, damped step follows chair backs at short range.
 vec3 dir=normalize(R+shift*.174);
 vec2 uv=silverUV(tile,dir,front,T,B);
 for(int i=0;i<2;i++){
  float z=textureLod(opaqueFrame,uv*(1./12.)+vec2(0,2./3.),1.).g;
  float ds=min(32.,3.5*(1.-z)/max(.046,z));
  float slide=dot(R,shift);
  float travel=sqrt(max(.0,ds*ds-dot(shift,shift)+slide*slide))-slide;
  vec3 aim=normalize(R+shift/max(1.6,travel));
  dir=mix(dir,aim,i==0?.81:.5);
  uv=silverUV(tile,normalize(dir),front,T,B);
 }
 float footprint=320.*length(pos-eye)/max(1.,focusPx);
 float lod=clamp(log2(max(1.,footprint*.097))+.27,0.,2.57);
 vec3 code=textureLod(opaqueFrame,uv*(1./6.),lod).rgb;
 vec3 incoming=(exp2(code*8.)-1.)*(1./18.5);
 return display(incoming*vec3(.894,.86,.81)*(.8+.2*ao));
}
// Small mirrors reflect the closest radiance map. Blend out parallax near
// the edge of its validity box instead of stretching the final few texels.
vec3 virtualMirror(vec3 pos,vec3 R,vec3 base,float occlusion){
 for(int i=0;i<9;i++){
  if(i>=wallCount)break;
  vec4 sphere=silverWall[i*2+1];
  vec3 offset=pos-silverWall[i*2].xyz;
  if(abs(dot(offset,sphere.xyz))<.0024&&dot(offset,offset)<sphere.w)
   return mix(base,lookingGlass(i,pos,R,occlusion),.972);
 }
 if(probeCount<1)return base;
 vec2 uv=vec2(.5+.15915494*atan(R.y,R.x),.5+.31830989*asin(clamp(R.z,-.99999,.99999)));
 float best=1.e6,index=0.;
 for(int i=0;i<8;i++){
  if(i>=probeCount)break;
  vec4 src=cell[2*i];
  vec3 d=(pos-src.xyz)/max(cell[2*i+1].xyz,vec3(.127));
  float range=dot(d,d);
  if(range<best){best=range;index=src.w;}
 }
 vec3 c=textureLod(surround,vec3(uv,index),.469).rgb;
 vec3 reflectance=calibrated((exp2(8.*c)-1.)*.095);
 vec3 pane=display(reflectance*vec3(.917,.93,.949)*(.8+.2*occlusion));
 return mix(base,pane,.75);
}
vec3 planarGlass(vec3 at,vec3 farColour,float occlusion){
 if(silverPane.x==.0&&silverPane.y==.0)return farColour;
 if(abs(dot(vec4(at,1.),silverPane))>.0019)return farColour;
 vec4 clip=reflectedSpace*vec4(at,1.);
 vec2 uv=.5+.5*clip.xy/clip.w;
 if(any(lessThan(uv,vec2(0)))||any(greaterThan(uv,vec2(1))))return farColour;
 vec3 reflected=textureLod(reflectedFrame,uv,0.).rgb;
 if(linearPlate==1)reflected=lin(reflected);
 return mix(farColour,reflected*vec3(.946,.921,.873)*(.81+.19*occlusion),.957*returnLight);
}

// Local to the rigid car. Its ceiling, opal light, velvet and woodgrain
// must not pass through the two fixed landing light grids in transit.
uniform float carPlane;
vec3 lampInCar(vec3 x,vec3 v,vec3 n,vec3 base,vec3 f0,float rough,float ao){
 vec3 q=x-vec3(92.753,0.,2.107);
 float d2=max(.00001,dot(q,q));
 float inv=inversesqrt(d2);
 vec3 l=-q*inv;
 float ndl=sat(dot(n,l)),ndv=max(.01,dot(n,v));
 vec3 h=normalize(v+l);
 vec3 spec=ggx(f0,rough,min(.7,.186*inv),ndv,ndl,sat(dot(h,n)),sat(dot(l,h)));
 // Lambertian bounce of the cream ceiling and the maroon panels.
 // The metal receives the shape of the round light and brass handrail.
 vec3 tint=vec3(1.,.548,.269);
 vec3 incident=tint*(.097/(d2+.083))*(.814+.186*sat(l.z));
 vec3 reflected=vec3(.031,.0165,.009)*(.881+.303*n.z);
 vec3 R=reflect(-v,n);
 float rail=1.-smoothstep(.01,.19,abs(x.z+R.z*.754-.79));
 vec3 enclosure=mix(vec3(.028,.011,.006),vec3(.153,.093,.051),smoothstep(-.116,.951,R.z));
 enclosure+=vec3(.134,.083,.031)*rail;
 vec3 f=mix(f0,vec3(1.-rough),fifth(1.-ndv));
 return (incident*(spec+base*ndl)+reflected*base+enclosure*f)*(.427+.573*ao*ao);
}


// The same refracted path and wavelength-dependent absorption as the
// offline lens. The other services (milk, soup, static pours) keep their
// own material response. Coordinates follow the moving cup, not the eye.
vec3 blackTea(vec2 a,vec3 n,vec3 v,vec3 env,vec3 glossy){
 float ndv=sat(dot(v,n));
 vec3 d=refract(-v,n,.7502);
 float lo=0.,hi=.047/max(.041,-d.z);
 for(int k=0;k<7;k++){
  float t=(lo+hi)*.5;
  vec3 q=vec3(a,0.)+d*t;
  float r=.04311+.117*q.z-.01956*pow(sat(-q.z/.047),2.13);
  if(dot(q.xy,q.xy)<r*r)lo=t;else hi=t;
 }
 float path=(lo+hi)*.5;
 vec3 tr=exp(-vec3(78.,151.,347.)*path);
 float F=.022+.978*fifth(1.-ndv);
 float edge=smoothstep(.032,.044,length(a));
 vec3 diffuse=vec3(.089,.0133,.0016)+tr*vec3(.463,.218,.058);
 vec3 transmission=diffuse*(env*.713+vec3(.431,.311,.157))*((1.-F)*(1.-.21*edge));
 // The rolled porcelain rim can interrupt the reflected window when
 // viewed nearly edge-on. Follow the actual azimuth of the reflected ray.
 vec3 ray=reflect(-v,n);
 float h=.0112/max(.009,ray.z);
 float rim=smoothstep(.043,.047,length(a+ray.xy*h));
 vec3 reflection=mix(glossy,vec3(.177,.134,.087)*env,rim);
 return reflection*F*vec3(1.04,.949,.838)*(.607+.304*ndv)+transmission;
}
vec3 infusion(vec3 at,vec3 n,vec3 v,vec3 environment,vec3 reflected,vec3 fallback){
 if(service.w<=0.)return fallback;
 vec3 p=(china*vec4(at,1.)).xyz;
 if(dot(p,p)>.007||p.z<.012)return fallback;
 vec3 ray=mat3(china)*refract(-v,n,.7502);
 float a=dot(ray.xy,ray.xy)+.0001;
 float b=dot(p.xy,ray.xy);
 float c=dot(p.xy,p.xy)-sq(.0416);
 float cylinder=max(.0,(sqrt(max(.0,b*b-a*c))-b)/a);
 float mm=clamp(min(cylinder,(.012-p.z)/min(-.00001,ray.z)),0.,.073);
 vec3 transmission=exp(-mm*vec3(64.,132.,287.));
 vec3 ceramic=vec3(.44,.21,.055)*transmission+vec3(.118,.032,.0026);
 float incidence=clamp(dot(n,v),0.,1.);
 float F=.022+.978*pow(1.-incidence,5.);
 vec3 sky=reflected*vec3(1.16,.935,.794)*(.559+.301*incidence);
 return sky+ceramic*(1.-F)*(environment*.74+vec3(.423,.304,.128));
}
