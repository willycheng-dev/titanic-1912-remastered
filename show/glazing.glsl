// Track the emitter, reflector and receiver separately in ship space.
// See cabin/ports.inc and cabin/luminate.inc for the ray-traced version.
uniform int compartment;
const vec3 toGallery=vec3(-1.031,1.,.237);
float bayShadow(vec3 p,vec3 n){
 if(!orielCast)return 1.;
 float texel=shadeSize.z/1.31;
 float bias=.0016+2.5*texel;
 vec3 w=(edgeSpace*vec4(p+n*bias,1.)).xyz*.5+.5;
 if(max(max(abs(w.x-.5),abs(w.y-.5)),abs(w.z-.5))>.497)return 1.;
 // Vary penumbra by actual distance between blocking solid and receiver.
 float d=max(0.,w.z-texture(edgeMetric,w.xy).r)*13.2;
 float radius=clamp(.011*d,.004, .061);
 vec2 slope=n.xz/(13.2*max(.157,dot(n,toGallery)));
 vec2 u=vec2(.628,.262)*radius;
 vec2 v=vec2(-u.y,u.x);
 vec3 a=vec3(u/vec2(9.48,3.08),dot(u,slope));
 vec3 b=vec3(v/vec2(9.48,3.08),dot(v,slope));
 float lit=texture(edgeDepth,w);
 lit+=texture(edgeDepth,w+a)+texture(edgeDepth,w-a);
 lit+=texture(edgeDepth,w+b)+texture(edgeDepth,w-b);
 if(shadowMode>1){
  // Interleave the second ring at smaller radii so that a narrow brass
  // button can partially block the broad source without turning into a dot.
  vec3 c=(a+b)*.31, e=(a-b)*.31;
  lit+=texture(edgeDepth,w+c)+texture(edgeDepth,w-c);
  lit+=texture(edgeDepth,w+e)+texture(edgeDepth,w-e);
  return .034+.966*lit/9.;
 }
 return .034+.966*lit*.2;
}
float orielAt(vec3 p,vec3 n){
 float path=9.301-p.y;
 if(path<=.664||path>=12.57||dot(toGallery,n)<=0.)return 0.;
 vec3 hit=p+toGallery*path;
 float x=min(abs(hit.x-132.4),abs(hit.x-138.799));
 float z=hit.z-17.213;
 float pen=.047+.017*path;
 float rho=(1.-smoothstep(1.165-pen,1.165+pen,x))*(1.-smoothstep(.794-pen,.794+pen,abs(z)));
 if(rho<=0.)return 0.;
 float bars=.62*exp(-sq((x-.49)/pen))+.36*exp(-sq((abs(z)-.396)/pen));
 float shade=1.-.65*smoothstep(.16,.84,z+.215*x);
 return rho*shade*(1.-bars)*(1.-smoothstep(5.91,12.57,path))*bayShadow(p,n);
}
float casement(float x,float period,float reference,float width,float pen){
 float d=period*abs(fract((x-reference)/period+.5)-.5);
 return (1.-smoothstep(width-pen,width+pen,d))*(.81+.19*smoothstep(.01,.045+pen,d));
}
vec3 apertureImage(vec3 p,vec3 n,vec3 v,vec3 c,float metal,float rough,int kind,float ao){
 vec3 r=reflect(-v,n);
 float blur=.009+sq(rough)*.184;
 float grazing=sat(1.-dot(n,v));
 float shine=(.019+.085*metal+.034*sq(grazing)+.161*fifth(grazing))*(1.-smoothstep(.158,.765,rough));
 if(kind==kMahogany||kind==kOak||kind==kCarving||kind==kLacquer||kind==kFrame)shine+=.009+.045*sq(grazing);
 if(kind==kPorcelain)shine*=2.12;
 if(shine<.0007)return vec3(0.);
 float facing=0.;
 if(compartment<=2&&abs(p.y)<5.&&p.z>14.81&&r.z>.021){
  float t=(vaultCentre.z-p.z)/r.z;
  vec2 q=(p+r*t-vaultCentre).xy*vec2(.351962,.28149);
  float radius=dot(q,q);
  float pen=blur*t*.47;
  if(t>.02&&t<14.&&radius<1.4+pen){
   float bar=fifth(sat(1.-.51*abs(sin(8.*atan(q.y,q.x+.000001)))));
   facing=(1.-smoothstep(1.-pen,1.+pen,radius))*(1.-.48*bar)*(1.-.48*exp(-sq((radius-.49)/(.025+pen*.49))))*.987;
  }
 }
 if(compartment==5&&r.y>.011&&p.y<13.551){
  float t=(13.553-p.y)/r.y;
  vec3 q=p+r*t;
  float x=min(abs(q.x-91.951),abs(q.x-94.091));
  float edge=t*blur;
  facing=(1.-smoothstep(max(.013,.394-edge),.394+edge,length(vec2(x,q.z-13.957))))*1.68;
 }
 if(compartment==7)facing=1.77*dCatch(p,r,blur);
 if((compartment==8||compartment==1)&&r.y>.035&&p.y<13.66){
  bool paris=compartment==8;
  float t=((paris?13.864:13.673)-p.y)/r.y;
  vec3 q=p+r*t;
  float pen=blur*t;
  float x=casement(q.x,paris?1.39273:1.35981,paris?181.31855:97.8705,paris?.48:.398,pen);
  float h=paris?sashZ(q.x)+.083:17.0737+3.1*(sq(1.-q.x/130.)-sq(1.-97.93/130.));
  facing+=x*(1.-smoothstep(.564-pen,.704+pen,abs(q.z-h)))*(1.-smoothstep(5.,9.,t));
 }
 if(compartment==3&&p.y*r.y>0.&&abs(r.y)>.07&&abs(p.y)<7.222){
  float t=(7.223-abs(p.y))/abs(r.y);
  vec3 q=p+t*r;
  float pen=t*blur;
  facing=casement(q.x,2.121,135.82,.44,pen)*(1.-smoothstep(.896-pen,1.02+pen,abs(q.z-17.072)))*.507;
 }
 return mix(vec3(1.),c,metal*.64)*vec3(.71,.86,1.)*(facing*shine*(.14+.86*ao));
}
// Finite emitters reflected by the Louis XV tea service. Integrate
// projected area against surface roughness instead of adding a bright
// dot in screen space. The two gilt patches follow the physical cup rim.
float teaGlint(vec3 v,vec3 offset,float area,float cone){
 float d2=max(.0035,dot(offset,offset));
 float solid=area/d2,spread=solid+cone;
 float align=dot(v,offset)*inversesqrt(d2);
 return solid/spread*exp(min(.0,(align-1.)/spread));
}
vec3 japanned(vec3 p,vec3 n,vec3 v,float rough,float metal,float ao,int kind,vec3 L){
 vec3 place=p-vec3(136.141,3.506,16.054766);
 float reach=length(place*vec3(1.,1.,2.65));
 if(reach>1.25)return L;
 float room=1.-smoothstep(.462,1.25,reach);
 bool shell=kind==kMahogany||kind==kPlank||kind==kLacquer||kind==kInlay||kind==kTeak||kind==kOak||kind==kFrame;
 bool saucer=kind==kPorcelain||kind==kGilt||kind==kBrass||kind==kSilver||kind==kLiquid;
 if(!shell&&!saucer)return L;
 vec3 r=reflect(-v,n);
 float sigma=mix(.000082,.012,smoothstep(.164,.61,rough));
 float vdot=sat(dot(n,v));
 float coat=(.037+.388*fifth(1.-vdot))*(1.-.27*rough);
 vec3 card=vec3(135.904,3.048,16.974);
 float lamp=teaGlint(r,card-p,.0036,sigma*.733);
 float a=teaGlint(r,vec3(.027606,.035952,.06469)-place,.000052,sigma*.841+.00079);
 float b=teaGlint(r,vec3(-.04495,-.0059,.06469)-place,.000029,sigma*.841+.00079);
 float tray=teaGlint(r,vec3(136.193,3.261,16.076)-p,.00091,sigma*.841+.00079);
 vec3 source=vec3(1.05,.981,.891)*lamp*20.83+vec3(.811,.929,1.09)*tray*10.83;
 source+=vec3(1.,.829,.572)*(a+.518*b)*23.24;
 float skim=pow(sat(dot(r,normalize(vec3(.38,.774,.491)))),18.);
 if(shell){
  L*=vec3(.812,.875,.93);
  L+=vec3(.009,.019,.034)*skim*(.35+.65*sq(1.-vdot));
 }else{
  L*=vec3(.948,.978,1.111);
  L+=vec3(.331,.492,.74)*(.016+.27*coat)*smoothstep(.0,.64,r.z);
 }
 return L+source*room*mix(.26,1.,ao)*(coat+.082*metal)*(shell?.71:1.);
}
vec3 cabinLight(vec3 p,vec3 n,vec3 v,int kind,vec3 c,float rough,float metal,float ao,vec3 L){
 if(compartment==0||kind==kFrosted||kind==kLamp||kind==kLampShade)return L;
 float grazing=1.-sat(dot(n,v));
 float edge=grazing*grazing;
 float k=pow(sat(.15+.85*ao),1.41);
 vec3 sky=vec3(.306,.549,.811);
 vec3 spec=mix(vec3(.036),c,metal);
 vec3 diffuse=c*(1.-metal*.935);
 float rho=bright(L);
 // Balance blue skylight separately from the warmer direct light.
 L*=mix(vec3(.85,.936,1.079),vec3(1.,.995,.956),smoothstep(.013,.19,rho));
 L*=mix(.86,1.,smoothstep(.05,.42,rho));
 if(compartment==3){
  float side=smoothstep(3.84,6.83,abs(p.y))*smoothstep(15.36,16.04,p.z);
  vec3 l=normalize(vec3(.59,sign(p.y)*.94,.586));
  float relief=sat(.21+.79*dot(n,l));
  if(kind==kVelvet||kind==kSilk||kind==kCurtain||kind==kCushion){
   float thread=smoothstep(.42,1.,dot(l,normalize(n+v)));
   float rim=.061+1.13*edge+.34*thread;
   float cut=.64+.36*sin((p.x+.5*p.y-.266*p.z)*3.27);
   vec3 velvet=c*vec3(.738,1.017,1.283);
   L+=velvet*(.052+.244*side)*(.42+.93*relief)*k;
   L+=mix(sky,velvet,.52)*(.058*side*(.146+1.23*relief)*rim*cut*k);
  }
  L+=c*sky*((.097+.091*side)*k*relief);
  L=japanned(p,n,v,rough,metal,ao,kind,L);
  float through=orielAt(p,n);
  if(through>.0001)L+=vec3(1.131,1.072,1.042)*(2.11*k*through)*fanBRDF(v,n,normalize(toGallery),diffuse,spec,rough,.139);
 }else if(compartment==7||compartment==8){
  vec3 side=normalize(vec3(.362,sign(p.y)*.89,.37));
  float reach=smoothstep(6.537,13.67,abs(p.y));
  float rake=sat(dot(side,n)*.8+.2);
  L+=sky*(k*reach*(.106+.12*rake))*c*(1.-metal);
  if(kind==kPetal)L+=c*vec3(1.074,.818,.66)*((.48+.82*fifth(sat(dot(-v,side))))*sat(-dot(n,side))+.078)*k;
  if(kind==kPorcelain)L+=sky*(k*edge*.045);
 }else if(compartment==5){
  float y=smoothstep(7.6,13.86,p.y);
  float band=sq(sq(.5+.5*cos((p.x-94.091)*2.935)));
  L+=sky*c*(k*y*(.076+.144*band)*sat(dot(normalize(vec3(.391,.96,.227)),n)+.14));
  if(kind==kLeather)L+=sky*(k*edge*.03);
 }else if(compartment==4&&p.z<15.17&&p.x>104.27&&p.y>2.5&&p.y<5.151){
  float x=108.045+3.8982*floor((p.x-108.045)/3.8982+.5);
  float z=14.706+3.1*sq(max(.0,1.-x/130.))+1.8*sq(max(.0,(x-140.)/129.));
  vec3 d=vec3(x,3.993,z)-p;
  float d2=dot(d,d),gate=exp(-sq(d.x)*.982);
  L*=mix(vec3(.743,.799,.911)*(.39+.59*gate),vec3(1.),smoothstep(.113,.68,rho));
  if(d2>.067){
   float q=(.27+.73*gate)*k/(d2+.39);
   L+=vec3(1.02,.682,.392)*(.502*q)*fanBRDF(v,n,normalize(d),diffuse,spec,rough,.137+.078/(1.+d2));
  }
 }
 if(kind==kBronze||kind==kSilver||kind==kBrass||kind==kGilt||kind==kCopper){
  float high=sat(n.z*.644+.54);
  L+=mix(vec3(.07,.104,.159),vec3(.377,.542,.68),high)*c*(k*(.028+.141*edge));
 }
 if(kind==kCarving||kind==kOak)L+=c*sky*(k*wellSpace(p)*.14*sat(dot(normalize(vec3(.362,-.66,.76)),n)));
 // Balance the lower-resolution probe integration against the room
 // stocks of the negative. Avoid lifting the filament and the hot rims.
 vec3 adapt=vec3(1.);
 if(compartment==3)adapt=vec3(1.49,1.69,1.97);
 if(compartment==1)adapt=vec3(.776,.869,.996);
 if(compartment==2||compartment==6)adapt=vec3(.934,1.146,1.385);
 if(compartment==4)adapt=vec3(.853,.967,1.182);
 if(compartment==5)adapt=vec3(.766,.823,.989);
 if(compartment==7)adapt=vec3(.874,.894,.967);
 if(compartment==8)adapt=vec3(.861,.983,1.172);
 L+=apertureImage(p,n,v,c,metal,rough,kind,ao);
 return L*mix(adapt,vec3(1.),smoothstep(.42,1.68,bright(L)));
}
