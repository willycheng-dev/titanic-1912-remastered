uniform vec3 eye,keyLight,keyPower,edgeLight,edgePower,skyIrradiance,floorIrradiance,ambientFill;
uniform float keyWidth,edgeWidth,exposure,tick;
uniform int illumination,shadowMode,linearPlate;
uniform mat4 keySpace,edgeSpace;
uniform vec4 shadeSize;
uniform highp sampler2DShadow keyDepth,edgeDepth;
uniform sampler2D keyMetric,edgeMetric;
uniform vec2 metric,secondaryMetric;
uniform vec3 secondaryLight;
uniform bool orielCast;
uniform float secondaryWidth;
uniform sampler2D skydome;
uniform vec2 north;
uniform vec3 sh[9];
uniform float skyWeight,vaultPitch,morning;
vec3 localSky(vec3 r){
 return vec3(dot(r.xy,north),dot(r.xy,vec2(-north.y,north.x)),r.z);
}
uniform int weather;
uniform bool onDeck;
uniform vec3 skyDrift;
vec3 vault(vec3 r,float mip){
 if(skyWeight<.001)return mix(skyIrradiance*.61,skyIrradiance,clamp(r.z,.0,1.));
 if(!onDeck){
  vec3 a=localSky(r);
  r=normalize(vec3(.57287*a.x-.81965*a.y,.81965*a.x+.57287*a.y,a.z*vaultPitch));
  return 3.31*throughCloud(skydome,r,vec3(.56392,.80684,.176077),skyDrift,0,mip,.0).rgb;
 }
 return throughCloud(skydome,r,keyLight,skyDrift,weather,mip,.0).rgb;
}
// The deck lights indoor walls through a coloured sash, but the outside
// horizon seen through that sash is lit by one opening in the cloud deck.
// Carry the bearing, cone and colour of the offline cabin camera into the walk.
const vec3 cabinRift=vec3(.26277,.94860,.17644);
vec3 throughWindow(vec3 sky,vec3 d){
 float v=clamp(dot(d,cabinRift),.0,1.);
 float low=1.-smoothstep(.012,.211,d.z);
 vec3 grey=vec3(dot(sky,vec3(.2126,.7152,.0722)));
 vec3 cloud=mix(grey,sky,.34)*vec3(.612,.713,.848);
 vec3 haze=mix(vec3(.361,.459,.533),vec3(.63,.776,.862),v);
 vec3 beam=vec3(.916,.95,1.031)*(.81*pow(v,53.)+1.41*pow(v,366.));
 return mix(cloud,haze,.36*low)+beam*(1.-.17*low);
}
vec3 diffuseSky(vec3 v){
 vec3 d=localSky(v);
 float x=d.x,y=d.y,z=d.z;
 return max(vec3(0.),sh[0]+sh[1]*x+sh[2]*y+sh[3]*z+sh[4]*x*z+sh[5]*y*z+sh[6]*x*y+sh[7]*(x*x-y*y)+sh[8]*(3.*z*z-1.));
}
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
#ifndef SHADE_VERTEX
// Approximate the distribution of normals covered by one pixel of a
// curved surface. Add angular variance to GGX alpha squared, not to the
// final colour. This retains the etched pattern under a moving glint.
float footprintVariance(vec3 n){
 vec3 dx=dFdx(n),dy=dFdy(n);
 return min(.064, .146*(dot(dx,dx)+dot(dy,dy)));
}
float filterGGX(float rough,float variance){
 return sqrt(sqrt(sq(sq(rough))+variance));
}
#endif
float fifth(float x){return sq(x*x)*x;}
float bright(vec3 v){return dot(v,vec3(.2126,.7152,.0722));}
vec3 lin(vec3 c){
 c=clamp(c,0.,1.);
 return c*(c*(c*.305306011+.682171111)+.012522878);
}
float cap(float r,float threshold){
 return r<=threshold?r:1.-(1.-threshold)*exp(-(r-threshold)/(1.-threshold));
}
vec3 display(vec3 r){
 vec3 c=max(r*exposure,vec3(0.));
 if(linearPlate==1)return min(c,vec3(28.));
 float m=max(.00001,max(max(c.r,c.g),c.b));
 vec3 mapped=mix(c*cap(m,.575)/m,vec3(cap(bright(c),.673)),.46*smoothstep(.63,2.9,m));
 return pow(clamp(mapped,0.,1.),vec3(.454545));
}
// Outside a milk-glass globe the oblique light traverses more material.
// The lower metal cap screens the filament. The window return, reflected
// on the air/glass interface, is visible mainly along this darker edge.
// Preserve the integrated strength of small fittings in the long shot.
vec3 opaline(vec3 reflectance,vec3 n,vec3 v,vec3 p,vec3 incident){
 float shade=sat(dot(n,v));
 float rim=1.-shade;
 float socket=smoothstep(.41,.96,-n.z);
 float crown=smoothstep(.51,.999,n.z);
 float metal=socket+.45*crown;
 vec3 transmission=vec3(.315,.244,.217)+vec3(.721,.794,.846)*shade;
 transmission*=1.-vec3(.42,.521,.582)*metal;
 vec3 distant=vec3(.72+.36*shade);
 float blend=smoothstep(1.24,5.75,distance(p,eye));
 vec3 light=reflectance*vec3(3.75,2.26,1.17)*mix(transmission,distant,blend);
 vec3 bounce=vec3(.068,.104,.153)*rim*rim*(.52+.47*n.z);
 vec3 veil=min(incident*.5,vec3(.173,.127,.089));
 return light+veil+bounce*(1.-blend);
}
vec3 ambientLight(vec3 n){
 vec3 stage=mix(floorIrradiance,skyIrradiance,.5+.45*n.z)+ambientFill*(.64-.36*n.y);
 if(skyWeight>0.){
  vec3 air=diffuseSky(n)+floorIrradiance*(.5-.5*n.z)+ambientFill;
  return mix(stage,air,skyWeight);
 }
 return stage;
}
// In a soft box or under a skylight the hat casts a much larger penumbra than eyelashes.
// Depth and visibility are read from the same map with two sampler states.
const mat2 whirl=mat2(-.73736888,.67549029,-.67549029,-.73736888);
float shadow(sampler2DShadow map,sampler2D raw,mat4 vp,vec3 p,vec3 n,vec3 d,float texel,float bias,float angle,vec2 viewSize){
 vec4 q=vp*vec4(p+n*bias*.69+d*bias*.24,1.);
 vec3 u=q.xyz/q.w*.5+.5;
 if(any(greaterThan(abs(u.xy-.5),vec2(.499))))return 1.;
 float centre=texture(map,u);
 if(shadowMode<=1)return centre;
 float extent=viewSize.x/viewSize.y;
 vec2 slope=(vp*vec4(n,0.)).xy*(.5*viewSize.x*extent/max(.149,dot(n,d)));
 if(angle<.08){
  vec3 a=vec3(texel,0.,slope.x*texel),b=vec3(0.,texel,slope.y*texel);
  float s=texture(map,u+a)+texture(map,u-a)+texture(map,u+b)+texture(map,u-b);
  return (2.*centre+s)/6.;
 }
 // Surface-aligned blocker search. The maximum radius is expressed in metres and clamped to the projection.
 float reach=min(.098,angle*.148/viewSize.x);
 // Decorrelation in the light map footprint avoids bands from aligning taps along the brim.
 #ifdef SHADE_VERTEX
 float rand=.36;
 #else
 float rand=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 #endif
 float a=6.28318*rand;
 vec2 spin=vec2(cos(a),sin(a));
 vec2 offset=vec2(.263,.965);
 float hits=.004,depth=.000009;
 #ifdef SHADE_VERTEX
 const int steps=20;
 #else
 const int steps=9;
 #endif
 for(int j=0;j<steps;j++){
  vec2 at=offset*(reach*(float(j)+.37)/float(steps));
  float delta=(u.z+dot(at,slope)-textureLod(raw,u.xy+at,0.).r)*viewSize.y;
  float hit=smoothstep(.0011,max(.013,bias*1.9),delta)*(1.-smoothstep(.341,.51,delta));
  hits+=hit;depth+=hit*min(max(delta,.0),.189);
  offset=whirl*offset;
 }
 // Fine strands often miss the sparse wide search. A narrow occluder
 // then inherits a point penumbra even under a broad sky. Sample the
 // nearest projected blocker and the neighbourhood of the receiver.
 #ifdef SHADE_VERTEX
 float centreDelta=(u.z-textureLod(raw,u.xy,0.).r)*viewSize.y;
 float nearHit=smoothstep(bias*.86,bias+max(.002,.87*bias),centreDelta)*(1.-smoothstep(.268,.475,centreDelta));
 hits+=nearHit*1.7;
 depth+=nearHit*1.7*clamp(centreDelta,.0,.189);
 float support=max(.73*texel,.00471*angle/viewSize.x);
 #else
 float support=.68*texel;
 #endif
 float diameter=clamp((depth/hits)*angle/viewSize.x,support,reach*1.41);
 offset=spin;
 #ifdef SHADE_VERTEX
 const int count=72,maximum=72;
 #else
 int count=shadowMode==2?16:26;
 const int maximum=26;
 #endif
 float sum=0.;
 vec2 gradient=slope*min(1.,.094/max(.00001,length(slope)));
 for(int i=0;i<maximum;i++){
  if(i==count)break;
  vec2 k=offset*diameter*sqrt((float(i)+.21+.51*rand)/float(count));
  sum+=texture(map,u+vec3(k,dot(k,gradient)));
  offset=whirl*offset;
 }
 return sum/float(count);
}
// One stable ship-scale shadow, one stable local volume, then the fine dynamic cast.
// Blend the two sides of every boundary; avoid the hard edge of a lamp that follows the viewer.
uniform sampler2DShadow shipDepth,bayDepth;
uniform mat4 shipSpace,baySpace;
uniform vec4 worldBias;
uniform int worldShadows;
float blendEdge(mat4 vp,vec3 p){
 vec3 q=abs((vp*vec4(p,1.)).xyz);
 return smoothstep(.812,.992,max(max(q.x,q.y),q.z));
}
float solidDepth(sampler2DShadow depth,mat4 vp,vec3 p,vec3 n,float texel,float bias){
 vec3 q=(vp*vec4(p+(n*.82+keyLight*.475)*bias,1.)).xyz*.5+.5;
 if(any(greaterThan(abs(q-.5),vec3(.499))))return 1.;
 float avg=texture(depth,q)*2.;
 vec3 a=vec3(.86,.38,0.)*texel;
 vec3 b=vec3(-.38,.86,0.)*texel;
 avg+=texture(depth,q+a)+texture(depth,q-a)+texture(depth,q+b)+texture(depth,q-b);
 return avg/6.;
}
vec2 visibility(vec3 p,vec3 n){
 if(worldShadows==3)return vec2(solidDepth(shipDepth,shipSpace,p,n,worldBias.x,worldBias.y),1.);
#ifdef MOVING
 if(shadowMode==0)return vec2(1.);
 vec3 q=(keySpace*vec4(p+(n*.8+keyLight*.437)*shadeSize.y,1.)).xyz;
 float k=max(abs(q.x),abs(q.y));
 if(k<.985&&abs(q.z)<.989){
  float v=texture(keyDepth,.5+.5*q);
    if(worldShadows<2||k<.852)return vec2(v,1.);
  float mid=solidDepth(bayDepth,baySpace,p,n,worldBias.z,worldBias.w);
  return vec2(mix(v,mid,smoothstep(.852,.985,k)),1.);
 }
 if(worldShadows>=2)return vec2(solidDepth(bayDepth,baySpace,p,n,worldBias.z,worldBias.w),1.);
 return vec2(1.);
#else
 if(shadowMode==0)return vec2(1.);
 float k=shadow(keyDepth,keyMetric,keySpace,p,n,keyLight,shadeSize.x,shadeSize.y,keyWidth,metric);
 float b=orielCast?1.:shadow(edgeDepth,edgeMetric,edgeSpace,p,n,secondaryLight,shadeSize.z,shadeSize.w,secondaryWidth,secondaryMetric);
 if(worldShadows>0){
  float blend=blendEdge(keySpace,p);
  if(blend>.0){
   float farVis=1.;
   float middle=worldShadows>1?blendEdge(baySpace,p):1.;
   if(middle>.0)farVis=solidDepth(shipDepth,shipSpace,p,n,worldBias.x,worldBias.y);
   if(middle<1.)farVis=mix(solidDepth(bayDepth,baySpace,p,n,worldBias.z,worldBias.w),farVis,middle);
   k=mix(k,farVis,blend);
  }
  b=mix(b,1.,blendEdge(edgeSpace,p));
 }
 return vec2(k,b);
#endif
}
vec3 specularSky(vec3 r,float rough){
 float up=smoothstep(-.187-.46*rough,.19+.44*rough,r.z);
 vec3 sky=mix(floorIrradiance,skyIrradiance,up);
 if(skyWeight>0.&&rough<.84){
  vec3 dom=mix(floorIrradiance,vault(r,1.+10.1*sqrt(rough)),up);
  return mix(sky,dom,skyWeight*(1.-smoothstep(.31,.84,rough)));
 }
 return sky;
}
vec3 catchLights(vec3 r,float blur){
 if(skyWeight>.93){
  float sea=1.-smoothstep(-.17,.045,r.z);
  vec3 sky=vault(r,.71+blur*11.);
  float line=1.-smoothstep(.005,.025+blur*.041,abs(r.z));
  return mix(sky,mix(floorIrradiance*.83,sky*.169,.56),sea)+line*sky*.26+
    keyPower*29.*smoothstep(.9982-blur*.0092,1.,dot(keyLight,r));
 }
 vec3 right=normalize(cross(keyLight,vec3(0.,0.,1.)));
 vec3 up=cross(right,keyLight);
 float forward=max(.22,dot(r,keyLight));
 // A finite softbox in the neutral test room. Integrate the reflected
 // window, including its mullions, over the corneal pixel's angular footprint.
 vec2 p=vec2(dot(r,right),dot(r,up))/forward;
 float softness=.006;
#ifndef SHADE_VERTEX
 softness=clamp(.46*max(length(dFdx(p)),length(dFdy(p))),.003,.054);
#endif
 vec2 a=abs(p);
 float fall=.016+blur*blur+softness;
 float radius=illumination==0||illumination==3?.319:.132;
 vec2 b=vec2(radius,radius*1.39);
 vec2 aperture=1.-smoothstep(b-fall,b+fall,a);
 float pane=aperture.x*aperture.y*step(0.,dot(r,keyLight));
 vec2 bars=abs(p-vec2(-.075,.091));
 float beams=.23+.77*smoothstep(.003,.026+softness,bars.x)*smoothstep(.004,.017+softness,bars.y);
 beams*=1.-.51*smoothstep(.38,1.01,length(p/b));
 float transmission=.68+.51*smoothstep(-.32,.29,p.y)+.83*(1.-smoothstep(.008,.04,abs(p.y+.293)));
 vec3 env=specularSky(r,blur);
 env+=keyPower*(pane*beams*transmission*(illumination==1?44.:18.8));
 env+=edgePower*17.4*smoothstep(.976-.18*blur,1.,dot(r,edgeLight));
 return env;
}
vec3 ggx(vec3 spec,float rough,float width,float ndv,float ndl,float ndh,float ldh){
 float a=sq(sq(rough))+width*width*.228;
 float D=a/max(.000000015,sq(1.+(a-1.)*ndh*ndh));
 float V=.5/(ndv*sqrt(a+(1.-a)*ndl*ndl)+ndl*sqrt(a+(1.-a)*ndv*ndv)+.00001);
 return mix(spec,vec3(1.),fifth(1.-ldh))*V*D*ndl;
}

#ifndef SHADE_VERTEX
// Light transport within furnished spaces. The basis, reflection projection
// and light centres are expressed in the same metres as the actors' skin.
uniform int probeCount,bulbs,windowBase;
uniform highp sampler3D irradiance;
uniform highp sampler2DArray surround;
uniform vec3 fieldMin,fieldInv,fieldPad;
uniform vec4 cell[16],bulb[40];
struct Chamber {
 float w;
 vec3 mean,gradient,light;
};
float inclusion(vec3 v){
 vec3 q=min(v,1.-v)/fieldPad;
 return smoothstep(-.1,2.21,min(min(q.x,q.y),q.z));
}
float promSpace(vec3 p){
 float y=97.93-p.x;
 float inside=y< -6.379?4.985:y>3.632?9.302:8.56;
 float height=p.z-15.488673-3.1*(sq(1.-p.x/130.)-sq(1.-97.93/130.));
 return smoothstep(inside-.128,inside+.11,p.y)*(1.-smoothstep(13.56,13.78,p.y))*
    smoothstep(-.18,.021,height)*(1.-smoothstep(2.866,3.15,height))*
    smoothstep(79.2,80.3,p.x)*(1.-smoothstep(115.8,116.7,p.x));
}
vec3 skyline(vec3 d,vec3 sky){
 float mid=sqrt(max(eye.z,0.)*3.14e-7);
 float horizonDistance=max(0.,eye.z)/max(.00011,-d.z);
 float limit=smoothstep(-mid-.016,-mid+.004,d.z);
 vec3 horizon=vault(d,1.);
 vec3 tone=(skyIrradiance*vec3(.037,.059,.093)+horizon*.142)*.854;
 vec3 pale=mix(skyIrradiance,horizon,.67)*.688;
 return mix(mix(tone,pale,1.-exp(-.000623*max(0.,horizonDistance-83.))),sky,limit);
}
void woodAxis(vec3 p,vec3 N,int aux,inout vec3 t,inout vec3 b){
 if(aux<241||aux>245)return;
 vec3 grain=aux==241?vec3(0,1,0):aux==242?vec3(-1,0,0):vec3(0,0,1);
 if(aux==244||aux==245){
  float z=p.z-15.488673;
  float rise=z>2.764?.491:z<-.352?.49:-.506;
  if(aux==245)rise=-.519;
  t=normalize(vec3(1.,0.,rise));
  b=normalize(vec3(-rise,.371,1.));
  return;
 }
 if(abs(dot(grain,N))>.949)return;
 t=grain;
 b=aux==241?vec3(.91,0.,.452):aux==242?vec3(0.,.799,.537):vec3(.834,.711,0.);
}
vec3 calibrated(vec3 x){
 return x*vec3(2.49,2.817,3.126);
}
// The ellipsoidal forward light is in the same frame as geo/stair.py
// and the two slopes of the protective skylight in studio/hall.py.
// Frosted panes spread the sun. Keep a little projected tracery while
// redistributing the rest from the aperture rather than the solar disc.
const vec3 vaultCentre=vec3(97.456,0.,21.424673);
float wellSpace(vec3 p){
 vec3 v=p-vaultCentre;
 float strip=1.-smoothstep(3.46,3.998,abs(v.y));
 strip*=smoothstep(-3.72,-3.19,v.x)*(1.-smoothstep(6.02,6.78,v.x));
 float rise=smoothstep(14.73,15.723,p.z)*(1.-smoothstep(-.11,.298,v.z));
 return strip*rise;
}
vec3 wellWindow(vec3 p){
 // The near half of the foreshortened aperture dominates.
 vec3 d=vaultCentre-p;
 return normalize(d*vec3(.806,.832,.86)+vec3(.068,.12,1.084));
}
// The port and starboard windows, table lamp and chandelier are fixed
// in ship space, even as the lens swings around the actors.
float landing(vec3 p){
 return wellSpace(p)*(1.-smoothstep(95.98,98.76,p.x))*smoothstep(16.973,17.762,p.z);
}
vec3 bookBounce(vec3 p){return normalize(vec3(96.361,-.164,19.047)-p);}
vec3 frameBounce(vec3 p){return normalize(vec3(94.537,-.2*p.y,19.882)-p);}
// Two fixed reflections from above the landing. Use the same GGX
// evaluation and occlusion as the other sources, including on the brass.
vec3 gilding(vec3 v,vec3 n,vec3 L,vec3 mat,vec3 f0,float rough,float radius){
 vec3 halfWay=v+L;
 vec3 h=halfWay*inversesqrt(max(1.e-6,dot(halfWay,halfWay)));
 float dotNL=sat(dot(n,L));
 return mat*dotNL+ggx(f0,rough,radius,max(.019,dot(n,v)),dotNL,sat(dot(n,h)),sat(dot(L,h)));
}
vec3 landingReturn(vec3 p){return normalize(vec3(95.96,.606,17.61)-p);}
vec3 plinth(vec3 p,vec3 n,vec3 c,vec3 base,vec3 v,vec3 mat,vec3 f0,float rough,float blocked){
 float a=landing(p);
 if(a<.001)return c;
 float stripe=exp(-sq((p.y-.457*p.z+8.716)*.623));
 vec3 drift=normalize(vec3(95.473,1.168,20.10)-p);
 vec3 warm=vec3(1.226,.799,.546)*base*sat(dot(drift,n));
 vec3 outLight=c*(1.-a*(.547-.079*stripe))+warm*(a*(.014+.036*stripe));
 if(p.x>=96.||abs(p.y)>3.4||blocked<.008)return outLight;
 // Pivot of the minute hand in ship coordinates, in metres.
 float dz=p.z-19.068673;
 float pool=(1.-smoothstep(94.84,96.,p.x))*exp(-.91*sq(p.y)-.836*sq(p.z-19.2));
 if(pool<.001)return outLight;
 float face=(1.-smoothstep(94.62,95.26,p.x))*smoothstep(93.94,94.25,p.x)*exp(-3.271*(sq(p.y)+sq(dz)));
 float line=p.y-.638*dz-.118*(p.x-94.52);
 float ribs=1.-.558*exp(-sq((line+.694)/.185))-.352*exp(-sq((line-.883)/.171));
 vec3 key=normalize(vec3(95.89,.354,19.359)-p);
 vec3 rim=normalize(vec3(96.39,-1.51,21.07)-p);
 vec3 fill=vec3(1.241,1.069,.756)*gilding(v,n,key,mat,f0,rough,.36);
 vec3 pane=vec3(.713,.937,1.242)*gilding(v,n,rim,mat,f0,rough,.188);
 return outLight+(.81*a*ribs*sq(blocked))*(fill*(face*.277+.073*pool)+pane*(.217*pool));
}
vec3 portraitSource(vec3 p){
 float side=p.y<0.?-1.:1.;
 vec3 d=vec3(-.42,.67*side,.366);
 if(p.z>15.41&&p.x>119.){
  // Salon table, lit by the warm central bank and edged by the side windows.
  vec3 lamp=vec3(137.543,1.493,18.227)-p;
  return normalize(lamp);
 }
 if(p.z<10.)d=vec3(.68,.73*side,.179);
 if(p.x>169.)d=vec3(-.44,.753,.353);
 return normalize(mix(d,bookBounce(p),landing(p)));
}
vec3 portraitColour(vec3 p){
 if(p.z>15.41&&p.x>119.)return vec3(.792,.548,.368);
 if(p.z<10.)return vec3(.235,.283,.353);
 if(p.x>169.)return vec3(.291,.357,.51);
 return mix(vec3(.181,.237,.309),vec3(.425,.374,.331),landing(p));
}
vec3 glassFlux(){
 return .457*skyIrradiance+.206*keyPower*max(.0,keyLight.z);
}
vec3 veil(vec3 p,Chamber room){
 return keyPower*(1.-.927*wellSpace(p)*room.w);
}
float aperture(vec3 p,vec3 r,float blur){
 if(r.z<.054)return 0.;
 vec3 delta=p-vaultCentre;
 const vec3 axes=vec3(2.89,3.614,1.525);
 vec2 gap=(delta.xy-r.xy*delta.z/max(.011,r.z))/axes.xy;
 float edge=clamp(blur*(-delta.z)*.43,.021,.65);
 float gate=1.-smoothstep(.965-edge,.965+edge,length(gap));
 if(gate<.003)return 0.;
 vec3 ray=r/axes,o=delta/axes;
 float a=dot(ray,ray),b=dot(ray,o);
 float dist=(sqrt(max(0.,b*b-a*(dot(o,o)-1.)))-b)/a;
 vec3 at=o+ray*dist;
 float theta=atan(-at.x,at.y);
 float height=asin(clamp(at.z,0.,1.))*.63661977;
 float radius=length(at.xy);
 float spokes=abs(sin(8.*theta))*radius*.125;
 float annulus=min(min(abs(height-.225),abs(height-.711)),abs(height-.852));
 float sash=abs(sin(32.*theta))*radius*.03125;
 float weld=mix(.012,.003,step(.26,blur));
 float lit=smoothstep(.003,weld+.013,spokes)*smoothstep(.003,weld+.013,annulus);
 lit*=.76+.24*smoothstep(.001,.005,sash);
 lit=mix(.245+.755*lit,.798,smoothstep(.003,.087,blur));
 float band=smoothstep(.212,.245,height)*(1.-smoothstep(.69,.756,height));
 float curtain=step(.924,height);
 return gate*lit*(.76+.24*band)*(1.-.79*curtain);
}
uniform float quarterGap;
// Projected open area of the starboard door. The same world-space source
// moves along the sill as in cut/light.h, including in mirror views.
vec3 fromPromenade(vec3 p,vec3 n){
 if(quarterGap<=.006||p.y<4.174||p.y>8.68||p.z<15.456||p.z>18.46||abs(p.x-99.114)>3.57)return vec3(0.);
 float opening=sat(1.-cos(quarterGap)),area=.596*opening;
 float h=8.66-p.y;
 float lane=abs(p.x-99.114);
 float wall=(1.-smoothstep(.393,.617,lane-.642*h))*(1.-smoothstep(8.383,8.68,p.y))*smoothstep(4.174,5.276,p.y)
      *smoothstep(15.456,15.493,p.z)*(1.-smoothstep(18.29,18.46,p.z));
 vec3 d=vec3(99.571-.457*opening,8.941,16.934)-p;
 float r2=dot(d,d),f=area/(r2+area);
 vec3 u=d*inversesqrt(r2);
 vec3 irradiance=skyIrradiance*.896+keyPower*(.138*sat(keyLight.y));
 return irradiance*(wall*f*sat(.12+u.y)*(.102+.918*sat(dot(n,u))));
}
// Match the actual clear openings in the 17 lifting sashes. The extra
// directional term sits on top of the broad, low-order incident field.
bool inSaloon(vec3 p){return p.z>6.52&&p.z<9.41&&abs(p.y)<13.555&&p.x<148.91&&(p.x>112.52||(p.x>95.706&&abs(p.y)>3.241));}
bool dOpening(vec3 p,float k){return p.x>112.52?k>=11.5&&k<33.5&&abs(k-31.)>.1:k>.5&&k<10.5&&abs(k-4.)>.1;}
// D-deck optical centres in ship world coordinates. The tray, unlike
// the window and table lamp, follows the animated china.
const vec3 saloonLamp=vec3(131.954,9.378,7.6818);
const vec3 saloonSash=vec3(133.431,13.514,8.709);
float atService(vec3 p){
 if(p.z>8.87||p.z<6.6)return 0.;
 return 1.-smoothstep(.762,2.09,length((p-vec3(131.456,8.972,7.789))*vec3(1.,.911,1.333)));
}
vec3 castGlass(vec3 p,vec3 base){
 float k=floor((p.x-95.30)/1.58878+.5);
 float x=95.30+1.58878*k;
 float z=6.788673+(3.1*sq(max(0.,1.-x/130.))+1.8*sq(max(0.,(x-140.)/129.))-3.1*sq(1.-97.93/130.))*smoothstep(1.84,7.3,abs(97.93-x));
 vec2 a=p.xz-vec2(x,z);
 float edge=.55+.45*sat(min(.506-abs(a.x),.708-abs(a.y-1.597))*12.);
 if(!dOpening(p,k))return vec3(.49,.417,.316)*(.44+edge*.46);
 vec2 b=a+.525*keyLight.xz/max(.33,keyLight.y);
 float glow=0.,disc=0.;
 for(int i=0;i<2;i++){
  float h=1.22+.7*float(i);
  float r=sq(b.x)+sq(b.y-h);
  disc+=exp(-8.97*(sq(a.x)+sq(a.y-h)));
  glow+=exp(-17.64*r)+.19*exp(-6.39*r);
 }
 vec3 sky=skyIrradiance*vec3(1.221,1.132,.94)*(.401+disc*1.728);
 vec3 key=keyPower*(.147+.694*glow)*sat(keyLight.y*5.)*(p.y>0.?1.:.049);
 return (sky+key)*mix(vec3(1.),base,.662)*(edge*.973);
}
vec3 dDay(){
 return skyIrradiance*1.073+keyPower*(.121*sat(keyLight.z));
}
// Integral over the frosted inner sashes. Recessed side bays interrupt
// the row behind the two openwork screens. Do not move it with the lens.
vec3 dSashes(vec3 p,vec3 n){
 float s=p.y<0.?-1.:1.,distance=13.515-abs(p.y),q=0.;
 float idx=floor((p.x-95.3)/1.58878+.5);
 for(int j=-4;j<=4;j++){
  float k=idx+float(j),x=95.3+1.58878*k;
  if(!dOpening(p,k))continue;
  vec3 r=vec3(x,s*13.515,k<11.?8.317-.005*k:8.212)-p;
  float d2=dot(r,r),w=1./sqrt(d2+.121);
  float f=sat(w*distance+.19);
  float bay=(x-136.52)*(p.x-136.52)<0.||(x-125.208)*(p.x-125.208)<0.?.47:1.;
  q+=bay*(.172+.926*sat(w*dot(n,r)+.092))*f*(1.137/(1.61+d2));
 }
 return dDay()*(q*sat(5.*distance)*(.87+.13*s)*(.456+.544*sat(.33*(abs(p.y)-3.))));
}
float dCatch(vec3 p,vec3 r,float blur){
 float signY=p.y<0.?-1.:1.;
 if(r.y*signY<.105)return 0.;
 float reach=(13.515-abs(p.y))/(r.y*signY);
 float x=p.x+reach*r.x, z=p.z+reach*r.z;
 float k=floor((x-95.3)/1.58878+.5);
 if(!dOpening(p,k))return 0.;
 float delta=abs(x-95.30-1.58878*k);
 float pen=.018+blur*reach;
 return (1.-smoothstep(.495-pen,.495+pen,delta))*(1.-smoothstep(.663-pen,.663+pen,abs(z-(k<11.?8.317-.005*k:8.192))))*sat(1.49-pen)*sat(5.*reach);
}
bool parisRoom(vec3 p){
 return p.z>12.085&&p.z<15.534&&p.y>8.663&&p.y<13.86&&abs(p.x-181.31855)<12.083;
}
float sashZ(float x){return 13.73903+1.8*sq((x-140.)/129.);}
vec3 sashSky(){return skyIrradiance*1.146+keyPower*(.167*sat(keyLight.y));}
vec3 sashLight(vec3 p,vec3 n){
 float index=(p.x-181.31855)/1.39273;
 float sum=0.;
 for(int j=-3;j<=3;j++){
  float k=floor(index+.5)+float(j);
  if(abs(k)>8.)continue;
  float x=181.31855+1.39273*k;
  vec3 r=vec3(x,13.864,sashZ(x)+.084)-p;
  float d2=dot(r,r),u=inversesqrt(.0001+d2);
  float c=sat(r.y*u);
  float taper=1.-smoothstep(2.516,3.5,abs(k-index));
  float port=taper*.2061/(.2061+d2)*c*smoothstep(.028,.437,c);
  sum+=port*(.058+.989*sat(.084+dot(n,r)*u));
 }
 return sashSky()*(sum*sat((13.864-p.y)*7.52)*smoothstep(12.107,12.45,p.z)*(1.-smoothstep(15.111,15.498,p.z)));
}
float sashImage(vec3 p,vec3 r,float blur){
 if(!parisRoom(p)||r.y<.135)return 0.;
 float d=(13.864-p.y)/r.y;
 vec3 mark=p+r*d;
 float j=floor((mark.x-181.31855)/1.39273+.5);
 if(abs(j)>8.)return 0.;
 float x=181.31855+1.39273*j;
 float u=abs(mark.x-x),v=mark.z-sashZ(x);
 float w=clamp(d*blur,.005,.71);
 float strength=(1.-smoothstep(.394-w,.394+w,u))*(1.-smoothstep(.437-w,.437+w,abs(v)));
 strength*=min(1.,.394/w)*min(1.,.437/w);
 strength*=.39+.61*smoothstep(.0,.058+w,abs(v+.157));
 return strength*smoothstep(.139,.507,r.y)*(.59+.41*smoothstep(-.134,.093,r.z));
}
// Projected solid angle of the two clear side lights in the B cabin.
// Keep the local dome term consistent with the CPU negative.
vec3 fromSideLights(vec3 p,vec3 n){
 if(inSaloon(p))return dSashes(p,n);
 if(parisRoom(p))return sashLight(p,n);
 if(p.z<12.364||p.z>15.282||p.y<8.309||p.y>13.448||abs(p.x-92.911)>2.822)return vec3(0.);
 float stop=smoothstep(90.089,90.24,p.x)*(1.-smoothstep(95.522,95.733,p.x))*smoothstep(12.365,12.499,p.z)*(1.-smoothstep(15.156,15.276,p.z));
 float q=0.;
 for(int i=0;i<2;i++){
  vec3 r=vec3(i==0?91.951:94.091,13.439,13.9687)-p;
  float r2=dot(r,r),u=inversesqrt(r2+.0001),c=r.y*u;
  float coverage=smoothstep(.062,.497,c)*(.361+.639*c)*.1482/(.1482+r2);
  q+=coverage*sat(6.49*r.y)*(.136+.921*sat(dot(n,r)*u+.11));
 }
 return (skyIrradiance*1.263+keyPower*(.363*sat(keyLight.y)))*(q*stop);
}
Chamber volumeLight(vec3 p,vec3 n,float offset){
 Chamber room;
 room.w=0.;
 room.gradient=vec3(0.);
 room.light=ambientLight(n);room.mean=room.light;
 if(probeCount==0)return room;
 vec3 q=(p-fieldMin)*fieldInv;
 room.w=inclusion(q);
 if(room.w<.0001)return room;
 q=clamp(q+n*fieldInv*offset,fieldPad,1.-fieldPad);
 q.z*=.25;
 vec4 probe=textureLod(irradiance,q,0.);
 room.w*=smoothstep(.025,.32,probe.a);
 vec3 c=probe.rgb;
 c=calibrated(2.*c*c);
 vec4 x=textureLod(irradiance,q+vec3(0,0,.25),0.)-.5;
 vec4 y=textureLod(irradiance,q+vec3(0,0,.5),0.)-.5;
 vec4 z=textureLod(irradiance,q+vec3(0,0,.75),0.)-.5;
 vec3 first=4.*(x.rgb*n.x+y.rgb*n.y+z.rgb*n.z);
 float second=3.*dot(n*n,vec3(x.a,y.a,z.a));
 room.gradient=4.*vec3(bright(x.rgb),bright(y.rgb),bright(z.rgb));
 room.mean=c;
 // Push the first-order field towards the dominant window and keep
 // the reflected colour of the oak on the unlit side.
 vec3 reflected=max(vec3(.182),.894+1.277*first+1.086*second)*c;
 reflected*=mix(vec3(.917,.953,1.07),vec3(1.075,1.018,.982),smoothstep(.033,.349,bright(c)));
 reflected+=vec3(.009,.006,.004)*max(0.,-n.z);
 // The irradiance volume already includes the DC part of the glass.
 float well=wellSpace(p);
 if(well>.001){
  float incidence=dot(n,wellWindow(p));
  reflected+=well*(glassFlux()*(.052+.392*max(.0,incidence))-.164*reflected);
 }
 room.light=mix(room.light,reflected+1.39*fromPromenade(p,n)+1.34*fromSideLights(p,n),room.w);
 return room;
}
vec3 projected(int i,vec3 p,vec3 r,float mip){
 vec4 at=cell[2*i];vec3 bounds=cell[2*i+1].xyz;
 vec3 d=clamp(p-at.xyz,-.989*bounds,.989*bounds);
 vec3 hit=(bounds-sign(r)*d)/max(vec3(.0001),abs(r));
 vec3 u=normalize(d+r*min(hit.z,min(hit.x,hit.y)));
 vec2 uv=vec2(.5+.159154943*atan(u.y,u.x),.5+.318309886*asin(clamp(u.z,-.999999,.999999)));
 vec3 c=textureLod(surround,vec3(uv,at.w),mip).rgb;
 return calibrated((exp2(8.*c)-1.)*.1111111);
}
vec3 probeReflection(Chamber env,vec3 p,vec3 r,float rough,vec3 fallback){
 if(env.w<.001)return fallback;
 float a=1.e8,b=a;
 int A=0,B=0;
 for(int i=0;i<8;i++){
  if(i==probeCount)break;
  vec3 d=(cell[2*i].xyz-p)/cell[2*i+1].xyz;
  float l=dot(d,d);
  if(l<a){B=A;b=a;A=i;a=l;}
  else if(l<b){B=i;b=l;}
 }
 float mip=6.24*smoothstep(.012,.712,rough);
 vec3 c=projected(A,p,r,mip);
 float weight=.5*(1.-smoothstep(.021,.77,b-a));
 if(weight>.001)c=mix(c,projected(B,p,r,mip),weight);
 vec3 broad=env.mean*max(.27,1.+dot(r,env.gradient));
 vec3 indirect=mix(c,broad,smoothstep(.26,.713,rough));
 float well=wellSpace(p)*env.w;
 if(well>.001 && rough<.63){
  vec3 brightZone=glassFlux()*(3.68-.88*smoothstep(.154,.47,rough));
  indirect=mix(indirect,max(indirect,brightZone),well*aperture(p,r,rough)*(1.-smoothstep(.291,.629,rough)));
 }
 return mix(fallback,indirect,env.w);
}
// Four azimuth/elevation maps per page share the radiance sampler. A small
// cross filter and distance-dependent tolerance control penumbrae and acne.
float luminaire(vec3 fromBulb,float metres,float code){
 if(code<.5)return 1.;
 int i=int(code-.5);
 vec3 tc=vec3(.5+.15915494*atan(fromBulb.z,fromBulb.x+.000001),.5+.318309886*asin(clamp(fromBulb.y,-.99999,.99999)),float(i>>2));
 int ch=i&3;
 float front=textureLod(surround,tc,0.)[ch]*9.28;
 float tol=.039+.021*metres;
 float vis=smoothstep(metres-tol*2.,metres,front);
#ifdef MOVING
 return vis;
#else
 if(front>metres+tol*5.2)return 1.;
 vec3 px=vec3(.86/vec2(textureSize(surround,0).xy),0.);
 vec4 more=vec4(textureLod(surround,tc+px.xzz,0.)[ch],textureLod(surround,tc-px.xzz,0.)[ch],
  textureLod(surround,tc+px.zyz,0.)[ch],textureLod(surround,tc-px.zyz,0.)[ch])*9.28;
 return .36*vis+.16*dot(smoothstep(vec4(metres-tol*2.2),vec4(metres),more),vec4(1.));
#endif
}
vec3 localLights(Chamber env,vec3 p,vec3 n,vec3 v,float rough,vec3 base,vec3 f0){
 vec3 energy=vec3(0.);
 if(env.w<.0001)return energy;
 float ndv=max(.021,dot(n,v));
 for(int i=0;i<10;i++){
  if(i==bulbs)break;
  vec4 l=bulb[2*i];
  vec3 d=l.xyz-p;
  float d2=dot(d,d);
  if(d2>10.89||dot(d,n)<=.0)continue;
  float inv=inversesqrt(max(.00001,d2));
  vec3 dir=d*inv;
  vec3 h=normalize(dir+v);
  float ndl=sat(dot(n,dir));
  float width=min(.57,l.w*inv);
  vec3 f=ggx(f0,rough,width,ndv,ndl,sat(dot(n,h)),sat(dot(dir,h)));
  float flux=(1.-smoothstep(4.,10.89,d2))/(d2+sq(l.w)*2.);
  energy+=(base*ndl+f)*bulb[2*i+1].rgb*flux*luminaire(-dir,d2*inv,bulb[2*i+1].w);
 }
 return energy*env.w*vec3(1.492,1.334,1.208);
}
// Resolve the metre-long bank of vertical sash windows at full angular
// precision in the cornea, avoiding slow probe parallax on a six-millimetre iris.
float promPane(vec3 p,vec3 r,float blur){
 float t=(13.637-p.y)/max(.001,r.y);
 vec3 at=p+t*r;
 float low=17.074+3.1*(sq(1.-at.x/130.)-sq(1.-97.93/130.));
 float pitch=1.35982,offset=fract((at.x-97.8704)/pitch+.5)-.5;
 vec2 plane=abs(vec2(pitch*offset,at.z-low));
 float w=.004+(blur+.0005)*t*.484;
 vec2 lit=1.-smoothstep(vec2(.368,.503)-w,vec2(.368,.503)+w,plane);
 return lit.x*lit.y*step(.09,r.y)*step(.0,t)*step(82.53,at.x)*step(at.x,116.18);
}
// Window-centred samplers are projected in actual ship metres. Decode the
// depth of a traced ray from the upper gallery (including the iron guard),
// then interpolate six aperture samples in the plane of the glass.
float pointGate(int i,vec3 d){
 float l=length(d);
 vec3 ray=d/l;
 vec3 t=vec3(.5+.15915494*atan(ray.z,ray.x+.000001),.5+.318309886*asin(clamp(ray.y,-.99999,.99999)),float(i>>2));
 float hit=textureLod(surround,t,0.)[i&3]*18.56;
 float margin=.069+.026*l;
 return smoothstep(l-1.76*margin,l+.19*margin,hit);
}
float upperPane(vec3 p,vec3 r,float sigma){
 if(windowBase==0||p.z<16.22||p.z>21.572||abs(p.y)>8.72||p.x<94.002||p.x>104.391)return 0.;
 float signY=sign(r.y);
 float sideT=(8.878-signY*p.y)/max(abs(r.y),.005);
 float rearT=(104.548-p.x)/max(.005,r.x);
 bool aft=sideT>rearT;
 float t=min(sideT,rearT);
 vec3 hit=p+r*t;
 float x=aft?hit.y:hit.x;
 float pitch=aft?1.887:1.94;
 // Bank starts at y = -5.066. The first starboard bay is a door.
 float start=aft?-5.984:102.996;
 int index=int(floor((x-start)/(aft?pitch:-pitch)+.5));
 if(index<(aft||signY<0.?0:1)||index>(aft?1:4))return 0.;
 vec3 o=aft?vec3(104.548,start+pitch*float(index),18.638673):vec3(start-pitch*float(index),signY*8.878,18.638673);
 vec3 dx=aft?vec3(0.,1.,0.):vec3(1.,0.,0.);
 vec2 at=vec2(dot(hit-o,dx),hit.z-o.z);
 vec2 delta=abs(at-vec2(0.,1.526));
 float w=max(.027,sigma*t*.59);
 vec2 mask=(1.-smoothstep(vec2(.338,.512)-w,vec2(.338,.512)+w,delta))*min(vec2(1.),vec2(.366,.561)/w);
 float sash=mask.x*mask.y;
 if(sash<.001)return 0.;
 // Sash meeting rail and reveal. At distance the footprint integrates both halves.
 sash*=mix(.92,smoothstep(.012,.043,abs(at.y-1.634)),1.-smoothstep(.044,.209,w));
 int bucket=windowBase+6*(index+(aft?9:(signY<0.?0:4)));
 vec3 d=p-o;
 float top=smoothstep(1.415,1.826,at.y);
 float foot=1.-smoothstep(1.071,1.486,at.y);
 vec3 weights=vec3(foot,1.-top-foot,top);
 float k=0.;
 for(int i=0;i<2;i++){
  vec3 u=d+dx*(i==0?.167:-.167);
  int c=bucket+3*i;
  vec3 vis=vec3(pointGate(c,u-vec3(0.,0.,1.168)),pointGate(c+1,u-vec3(0.,0.,1.525)),pointGate(c+2,u-vec3(0.,0.,1.901)));
  k+=dot(weights,vis)*smoothstep(-.194,.194,(i==0?-1.:1.)*at.x);
 }
 return sash*k;
}
// A window reflects the environment on the *same* side as the viewer.
// Eye and polished silver proxies behind its glass must not appear on
// the outside. Small ripples in the pane bend the sky reflected in it.
vec4 windowReturn(vec3 p,vec3 r,vec3 base,vec3 env,float edge){
 float outside=smoothstep(12.361,13.448,abs(p.y))*smoothstep(.03,.47,sign(p.y)*r.y);
 vec3 seen=env;
 if(outside>.001&&skyWeight>.01){
  r.z+=.00137*sin(p.x*24.31+p.z*2.99)+.00277*cos(7.18*p.z-6.41*p.x);
  vec3 sea=vec3(.061,.135,.236)*(.629+.653*exp(-abs(r.z)*8.));
  vec3 sky=vault(normalize(r),2.003);
  seen=mix(seen,mix(sea,sky,smoothstep(-.071,.022,r.z)),outside);
 }
 float peak=max(max(seen.x,seen.y),seen.z);
 seen/=1.+.367*max(0.,peak-.773);
 float reflection=.048+.893*edge;
 return vec4(display(seen*mix(vec3(1.),base,.44)+.018*base),reflection);
}
vec3 glassLight(Chamber env,vec3 p,vec3 r,float blur){
 vec3 shine=probeReflection(env,p,r,blur,catchLights(r,blur));
 if(env.w<.001)return shine;
 float bank=promSpace(p)*env.w;
 vec3 accent=portraitSource(p);
 float catchSize=.00375+.28*blur*blur;
 shine+=portraitColour(p)*env.w*10.36*exp(-max(0.,1.-dot(r,accent))/catchSize);

 vec3 dr=fwidth(r);
 float footprint=clamp(.142*dot(dr,dr),.000018,.057);
 float well=wellSpace(p)*env.w;
 if(well>.001&&blur<.39){
  float a=landing(p);
  if(a>.001&&blur<.114){
   float k=.00432+footprint;
   vec3 page=normalize(vec3(95.863,0.,18.443)-p);
   float card=exp(-max(0.,1.-dot(r,bookBounce(p)))/k)*.00432/k;
   float sheet=exp(-max(0.,1.-dot(r,page))/(k+.0035))*.00782/(k+.0035);
   shine+=a*(card*vec3(28.1,32.3,37.2)+sheet*vec3(17.,14.9,11.75));
  }
  shine+=well*aperture(p,r,blur)*(skyIrradiance*7.11+keyPower*1.79*max(.0,keyLight.z))*(1.-smoothstep(.031,.39,blur));
 }
 if(windowBase>0&&blur<.19){
  float gate=upperPane(p,r,max(.015,blur*.55+1.52*sqrt(footprint)));
  shine+=gate*env.w*(skyIrradiance*5.24+keyPower*(.891+.34*max(0.,r.y)));
 }
 if(inSaloon(p)&&blur<.184){
  shine+=dDay()*(2.47*env.w*dCatch(p,r,.016+.51*blur+sqrt(footprint)));
 }
 if(parisRoom(p)&&blur<.19){
  float gate=sashImage(p,r,.585*blur+1.16*sqrt(footprint));
  shine+=sashSky()*(2.463*env.w*gate);
 }
 if(bank>.01)shine+=vec3(3.89,4.53,5.49)*bank*promPane(p,r,blur);
 for(int i=0;i<20;i++){
  if(i==bulbs)break;
  vec4 c=bulb[2*i];
  if(inSaloon(p)&&c.w>.5)continue; // use the actual sash image above
  vec3 d=c.xyz-p;
  float l=dot(d,d);
  if(l>72.||l<.00001)continue;
  float m=sq(1.22*c.w+blur*.94)*.5/l;
  float rDot=dot(d*inversesqrt(l),r);
  // A bulb which occupies less than one corneal pixel must neither
  // vanish nor strobe. Integrate its footprint without changing its flux.
  float effective=m+footprint;
  float q=max(0.,(1.-rDot)/effective);
  float e=(.80*(1.-smoothstep(.18,2.24,q))+.20*exp(-.516*q))*m/effective;
  if(e>.00005){
   float vis=luminaire(-d*inversesqrt(l),sqrt(l),bulb[2*i+1].w);
   shine+=env.w*e*bulb[2*i+1].rgb*(25.73*vis/sq(c.w));
  }
 }
 return shine;
}
#endif

// Both projection planes come from the scene, including their metric scale.
uniform sampler2D receivers;
uniform vec3 table,rug;
float furniture(vec3 at,vec3 n){
 if(table.x==0.||n.z<.45)return 1.;
 vec2 u=(at.xy-rug.xy)*table.xy;
 if(any(lessThan(u,vec2(0)))||any(greaterThan(u,vec2(1))))return 1.;
 if(rug.z>6.59&&rug.z<6.61){
  vec2 bend=max(vec2(0.),vec2(130.-at.x,at.x-140.)/vec2(130.,129.));
  at.z-=dot(vec2(3.1,1.8),bend*bend);
 }
 if(abs(rug.z-6.788673)<.001){
  float y=at.x-97.93;
  at.z-=(3.1*sq(max(0.,130.-at.x)/130.)-.188657)*smoothstep(1.84,7.3,abs(y))*smoothstep(6.4,12.,y);
 }
 vec2 d=abs(at.z-vec2(rug.z,table.z));
 if(min(d.x,d.y)>.023)return 1.;
 vec2 value=textureLod(receivers,u,0.).rg;
 return mix(1.,d.x<d.y?value.r:value.g,(1.-smoothstep(.009,.023,min(d.x,d.y)))*smoothstep(.45,.917,n.z));
}
