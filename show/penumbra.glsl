// Articulated finger, thenar and cuff contact on the writing plane.
// Each pair is packed from the posed skeleton for this exact frame.
// The lamp is a disk behind the pleated shade at the starboard end.
uniform vec4 fingers[28];
uniform bool atDesk;
uniform vec3 dinnerDish,dinnerSpoon;
uniform vec4 carver[3];
float creamware(int kind,int aux,vec3 p,vec3 base,inout float ao){
 // A milk-white cavity returns part of the light hidden from it by
 // the rim or a fold. Use the same geometric series as saloon.inc.
 float ivory=0.;
 if(dinnerDish.z>0.&&p.z>7.285&&p.z<7.633){
  bool folds=kind==kLinen&&aux>=224&&aux<=227;
  bool chinaDish=kind==kPorcelain&&base.x>.58&&length(p-dinnerDish)>.15;
  if(folds||chinaDish){
   float escape=sat(1.47*(ao-.30));
   float seat=smoothstep(7.285,7.357,p.z)*(1.-smoothstep(7.567,7.633,p.z));
   ivory=.69*seat*smoothstep(.0,.482,escape)*(folds?.783:1.);
   ao/=1.-ivory*(1.-ao);
  }
 }
 return ivory;
}
vec3 whiteReturn(float ivory,vec3 n,vec3 diffuse,vec3 ambient,float ao){
 if(ivory>0.){
  float h=sat(.31+.69*n.z);
  float fill=ivory*(1.-ao+.117*h);
  return diffuse*vec3(.96,.948,.913)*fill*(ambient+keyPower*(.026*h)+skyIrradiance*(.146*h));
 }
 return vec3(0.);
}
bool servedBowl(vec3 p){
 vec3 d=p-dinnerDish;
 return dinnerDish.z!=0.&&abs(d.z-.032)<.006&&dot(d.xy,d.xy)<.00677;
}
// Occlusion of the reflected room along a finite, spread-out bundle
// of rays. The waiter, cuff and arm follow the pose used for the mesh.
float reflectedCaster(vec3 p,vec3 ray,vec4 a,vec4 b,float spread){
 vec3 x=a.xyz-p,u=b.xyz-a.xyz;
 vec3 offset=x-ray*dot(ray,x),side=u-ray*dot(ray,u);
 float t=sat(-dot(offset,side)/max(dot(side,side),.0000001));
 float h=dot(ray,x+t*u);
 float radius=mix(a.w,b.w,t),blur=.005+spread*max(0.,h);
 float coverage=1.-smoothstep(max(.001,radius-blur),radius+blur,length(offset+t*side));
 return coverage*smoothstep(.001,.026,h)*min(1.,radius/blur)*(1.-smoothstep(1.3,2.48,h));
}
vec3 servedMirror(vec3 p,vec3 r,float rough,vec3 base){
 // Glints from the windows are present in the actual probe. Omit the
 // additional, very broad sash return used on the curve of a tea cup.
 vec3 source=base/(1.+.474*max(base.x,max(base.y,base.z)));
 float size=.052+.186*rough;
 float jacket=0.,cuff=0.;
 if(atDesk){
  jacket=reflectedCaster(p,r,carver[0],carver[1],size);
  jacket=max(jacket,reflectedCaster(p,r,carver[1],carver[2],size));
  for(int k=0;k<2;k++){
   vec4 a=fingers[k*14],b=fingers[k*14+1];
   a.w*=1.25;b.w*=1.456;
   jacket=max(jacket,reflectedCaster(p,r,a,b,size));
   cuff=max(cuff,reflectedCaster(p,r,fingers[k*14+2],fingers[k*14+3],size));
  }
 }
 source=mix(source,vec3(.013,.018,.028),.893*jacket);
 source=mix(source,vec3(.184,.099,.058),.865*cuff);
 return source*vec3(.867,.819,.801);
}
// Consommé. The moving plate already carries the broad displacement of
// the liquid and wake. Perturb the optical normal by capillary modes
// anchored to that same plate. Keep the glazed edge and oil drops intact.
float bowlFloor(float r){
 float x=r*1000.;
 if(x<54.)return .0117+max(0.,x-42.)*.00005;
 if(x<59.)return .0123+(x-54.)*.0002;
 if(x<64.)return .0133+(x-59.)*.000468;
 if(x<69.)return .01564+(x-64.)*.00068;
 if(x<73.)return .01904+(x-69.)*.0009525;
 if(x<78.3)return .02285+(x-73.)*.0011981132;
 return min(.03405,.0292+(x-78.3)*.001127907);
}
void soupOptics(vec3 p,vec3 v,inout vec3 n,inout vec3 base,inout float rough){
 vec3 d=p-dinnerDish;
 float radius=length(d.xy);
 if(dinnerDish.z==0.||abs(d.z-.032)>.006||radius>.08228)return;
 float settle=max(0.,tick-14.86);
 float carried=1.-smoothstep(13.238,14.967,tick)+smoothstep(58.759,60.593,tick);
 float amp=.43+.32*carried+.64*exp(-3.4*settle);
 vec3 phi=vec3(dot(vec2(163.,43.),d.xy),dot(vec2(-71.,203.),d.xy),dot(vec2(-217.,-137.),d.xy));
 vec3 modes=vec3(.0123,.0092,.0065)*cos(phi-vec3(43.786,51.5439,58.7118)*tick+vec3(0.,.739,-.57));
 vec2 slope=vec2(dot(modes,vec3(.967,-.33,-.846)),dot(modes,vec3(.255,.944,-.534)));
 n=normalize(n-vec3(slope,0.)*amp*(1.-smoothstep(.066,.08042,radius)));
 if(base.x>.788&&radius<.0769){rough=.154;return;}
 rough=.146+.052*amp;
 vec3 ray=refract(-v,n,.7502);
 if(ray.z>-.19)return;
 float straight=max(0.,d.z-bowlFloor(radius));
 float lo=0.,hi=.0475;
 for(int i=0;i<7;i++){
  float at=(lo+hi)*.5;
  vec3 x=d+ray*at;
  if(x.z>bowlFloor(length(x.xy)))lo=at;else hi=at;
 }
 float shift=clamp((lo+hi)*.5-straight,-.0135,.016);
 base*=vec3(1.054,1.114,1.046)*mix(vec3(1.),exp(-shift*vec3(22.,46.,88.)),.84);
}
uniform vec4 tumbler[16],compass[16];
uniform int places;
vec3 crystalReturn(sampler2D lut,vec2 offset,vec2 axis,int i){
 vec2 a=vec2(dot(axis,offset),dot(vec2(-axis.y,axis.x),offset))*1000.+vec2(368.,96.);
 if(any(lessThan(a,vec2(.5)))||any(greaterThan(a,vec2(479.5,191.5))))return vec3(0.);
 vec2 start=vec2(i/6,i%6)*vec2(480.,192.);
 return textureLod(lut,(start+a)/vec2(960.,1152.),0.).rgb*(255./96.)-1.;
}
vec3 groundGlass(sampler2D lut,vec3 p){
 vec3 change=vec3(0.);
 for(int j=0;j<16;++j){
  if(j>=places)break;
  vec3 d=p-tumbler[j].xyz;
  if(abs(d.z)>.00331||dot(d,d)>.145)continue;
  int i=int(tumbler[j].w+.5);
  float r=length(d.xy),w=i<2?.02951:.02571;
  float leg=.53*exp(-sq((r-w*.922)/.00221))+.318*(1.-smoothstep(w*.32,w+.006,r));
  vec3 a=crystalReturn(lut,d.xy,vec2(.2782,sign(p.y)*.96056),i*2);
  vec3 b=crystalReturn(lut,d.xy,compass[j].xy,i*2+1);
  change+=compass[j].w*(a*vec3(.573,.661,.801)*(.68+.32*smoothstep(5.,12.,abs(p.y)))
    +b*vec3(1.14,.817,.543)*compass[j].z-vec3(.972,.913,.811)*leg);
 }
 return max(vec3(.097),1.+change);
}
// The brass bar and lip of the plate shelf partially cover the two
// ceiling globes. Filter the width of their projected shadows, rather
// than resolving a five-millimetre silhouette against a room-wide map.
float serviceBar(vec3 p,vec3 d,float slope){
 float distance=.135-p.x;
 if(distance<=.0003||d.x<.001)return 1.;
 float k=distance/d.x;
 float z=p.z+k*d.z;
 float y=abs(p.y+k*d.y);
 if(y<.583||y>1.91)return 1.;
 float blur=max(.0005,k*slope+.0006);
 float axis=dot(vec2(d.x,d.z),vec2(d.x,d.z));
 float c=d.x*inversesqrt(max(.00001,axis));
 float r=min(abs(z-1.432),abs(z-1.677))*c;
 float rail=smoothstep(-blur,blur,r-.0059);
 float block=smoothstep(-blur,blur,min(abs(z-1.373),abs(z-1.618))*c-.022);
 float span=smoothstep(.584,.703,y)*(1.-smoothstep(1.716,1.826,y));
 return mix(1.,.102+.898*min(rail,block),span);
}
vec3 serviceGlobe(vec3 point,vec3 v,vec3 n,vec3 color,vec3 f0,float rough,vec3 path,float width,float intensity,vec3 tint,vec3 q){
 vec3 u=normalize(path),h=normalize(v+u);
 float nl=sat(dot(n,u));
 if(nl<.001)return vec3(0.);
 float visible=serviceBar(point,vec3(u.x*q.x,u.yz),width);
 vec3 sheen=ggx(f0,rough,width,sat(dot(n,v)),nl,sat(dot(n,h)),sat(dot(u,h)));
 return tint*(intensity*visible)*(color*nl+sheen);
}
vec3 cupboard(vec3 p,vec3 n,vec3 v,vec3 albedo,vec3 f0,float rough,float ao,vec3 lit){
 if(abs(p.y)>2.145||p.z>9.283||p.z<6.609)return lit;
 bool forward=p.x<130.;
 float x=forward?p.x-120.643:139.347-p.x;
 if(x<-.27||x>.417)return lit;
 vec3 q=vec3(forward?1.:-1.,forward?6.616076:6.600016,0.);
 vec3 shelf=vec3(x,p.y,p.z-q.y);
 float fall=(1.-smoothstep(.25,.413,x))*(1.-smoothstep(1.816,2.107,abs(p.y)))*smoothstep(-.266,-.119,x);
 vec3 key=forward?vec3(122.601,-2.016,9.065):vec3(138.055,-2.016,9.055);
 vec3 cool=forward?vec3(125.39,13.51,8.69):vec3(134.13,13.51,8.69);
 vec3 first=key-p,second=key*vec3(1.,-1.,1.)-p;
 vec3 globe=vec3(1.23,.855,.546);
 vec3 wash=serviceGlobe(shelf,v,n,albedo,f0,rough,first,.085,1.375/(1.49+dot(first,first)),globe,q);
 wash+=serviceGlobe(shelf,v,n,albedo,f0,rough,second,.099,.828/(1.49+dot(second,second)),globe,q);
 wash+=serviceGlobe(shelf,v,n,albedo,f0,rough,cool-p,.144,.265,vec3(.683,.844,1.178),q);
 return lit+wash*fall*(.146+.854*ao*ao);
}
// Reduced integral under the bone china. The underside, the approaching
// hand and the separate shadow of the silver spoon share the same clock.
vec3 serviceSaloon(vec3 p,vec3 n,vec3 v,vec3 albedo,vec3 f0,float rough,float ao,int kind,vec3 lit){
 if(!inSaloon(p)||kind==kLamp||kind==kLampShade)return lit;
 float back=sat((13.51-abs(p.y))*.19);
 float sill=smoothstep(6.88,8.337,p.z);
 float upper=smoothstep(9.044,9.431,p.z);
 lit*=1.-.36*(.553+.267*back+.122*upper-.12*sill);
 lit=cupboard(p,n,v,albedo,f0,rough,ao,lit);
 float a=atService(p);
 if(a<=.001||dinnerDish.z<1.||p.z<7.337||p.z>8.03)return lit;
 vec3 delta=p-dinnerDish;
 bool dish=(kind==kPorcelain||kind==kGilt||kind==kLiquid||kind==kLeaf)&&dot(delta.xy,delta.xy)<.01935&&delta.z>-.0003&&delta.z<.051;
 float gain=ao*a*(dish?(kind==kLiquid?.043:.343):(kind==kSilver||kind==kGilt?.535:.166));
 vec3 d=saloonSash-p,w=normalize(d),l=saloonLamp-p,r=normalize(l);
 float q=sat(dot(n,v)),nw=sat(dot(n,w)),nl=sat(dot(n,r));
 vec3 h=normalize(v+w),hr=normalize(v+r);
 vec3 window=nw*albedo+ggx(f0,rough,clamp(.546*inversesqrt(max(2.83,dot(d,d))),.087,.291),q,nw,sat(dot(n,h)),sat(dot(w,h)));
 vec3 glow=nl*albedo+ggx(f0,rough,.207,q,nl,sat(dot(n,hr)),sat(dot(r,hr)));
 lit+=window*vec3(.694,.901,1.13)*(.541*gain);
 lit+=albedo*vec3(1.134,.973,.791)*(.217*gain*sat(dot(n,normalize(vec3(132.83,9.89,8.944)-p))));
 lit+=glow*vec3(1.36,.79,.457)*(.0635*gain/(.135+dot(l,l)));
 return lit;
}
// Close crystal. The welt, foot, stem and double wall subtend different
// angles as the eye moves. The box lights make two long vertical returns.
vec3 sashSpec(vec3 p,vec3 r,vec2 mm,vec3 reflected){
 float strength=1.-smoothstep(4.62,8.76,distance(eye,p));
 if(strength<.001)return reflected;
 float footprint=clamp(fwidth(r.x)+fwidth(r.z),.006,.35);
 float mask=dCatch(p,r,.018+.149*footprint);
 float top=smoothstep(.032,.131,r.z);
 float sill=exp(-6.84*sq(r.z-.204));
 float moon=(.36+.64*top)*sill*pow(abs(r.y),4.);
 vec3 shade=normalize(saloonLamp-p);
 float wick=pow(sat(dot(r,shade)),89.);
 float sparkle=pow(sat(dot(r,normalize(vec3(130.372,8.09,9.103)-p))),133.);
 float fin=1.-smoothstep(7.9,18.,mm.x);
 vec3 cool=vec3(1.31,1.56,2.073)*(1.761*mask+.96*moon);
 vec3 warm=vec3(1.,.625,.291)*(4.721*wick+6.635*sparkle);
 return reflected+strength*(cool+warm)*(1.+.523*fin);
}
// Fit r^2 = a*h-b*h^2, in millimetres, to each of the three actual
// turned meridians in studio/covers.py. Trace the refracted ray up to
// the cap, which can act as a mirror from below the critical angle.
float wineChord(vec2 conic,vec3 q,vec3 d){
 float A=dot(d.xy,d.xy)+conic.y*d.z*d.z;
 float B=2.*dot(q.xy,d.xy)+(2.*conic.y*q.z-conic.x)*d.z;
 float C=min(-.011,dot(q.xy,q.xy)+(conic.y*q.z-conic.x)*q.z);
 float r=sqrt(max(0.,B*B-4.*A*C));
 return B>0.?-2.*C/max(.0001,B+r):.5*(r-B)/A;
}
// For light leaving the liquid the Fresnel curve has a steep edge near
// 47.75 degrees. A binary test (refract()==0) draws a polygon there as
// the high curvature of the stem crosses the view. Resolve both rays over
// the small angular footprint of the polished surface. k is cos^2(theta_t).
float glassSplit(vec3 d, vec3 wall, out vec3 outside){
 const float eta=1.351;
 float u=clamp(dot(d,wall),.001,1.);
 float k=1.-eta*eta*(1.-u*u);
 float x=.052;
 float r=sqrt(max(.000001,.5*(k+sqrt(k*k+x*x))));
 float Rs=sq((eta*u-r)/(eta*u+r));
 float Rp=sq((eta*r-u)/(eta*r+u));
 outside=normalize(eta*(d-u*wall)+r*wall);
 return smoothstep(-1.78*x,1.83*x,k)*(1.-.5*(Rs+Rp));
}
vec3 lightInBowl(vec3 p,vec3 outside,vec3 incoming){
 float side=max(0.,dot(outside.xy,normalize(saloonSash.xy-p.xy+vec2(.001))));
 float flash=dCatch(p,outside,.015);
 return vec3(.283,.221,.158)+.086*incoming+
        vec3(.588,.763,1.132)*(.019+.255*side*side+flash*.79);
}
vec3 wineWall(vec2 conic,vec3 q){
 return normalize(vec3(2.*q.xy,2.*conic.y*q.z-conic.x));
}
vec3 claret(int aux,vec3 p,vec2 mm,vec2 xy,vec3 n,vec3 v,vec3 incoming,vec3 env,vec3 old){
 bool wine=aux==235;
 float top=wine?71.227:aux==236?126.916:90.72;
 float bottom=wine?56.867:aux==236?80.789:65.34;
 float rim=wine?24.69:aux==236?21.83:30.4;
 vec2 conic=wine?vec2(64.161,1.54417):aux==236?vec2(27.548,.38192):vec2(72.153,1.43302);
 vec3 q=vec3(xy,clamp(mm.y-bottom,.02,top-bottom-.016));
 // Interpolate positions on the turned meridian, then differentiate
 // the fitted wall in millimetres. Keep the upturned meniscus intact.
 vec3 slope=wineWall(conic,q);
 float follow=(1.-smoothstep(top-.26,top+.12,mm.y))*smoothstep(.88,.98,dot(n,slope));
 n=normalize(mix(n,slope,follow*.81));
 float mu=sat(dot(n,v));
 vec3 d=refract(-v,n,1./1.351);
 float run=wineChord(conic,q,d),depth=run;
 float edge=smoothstep(.69,1.015,mm.x/rim);
 float low=1.-smoothstep(.18,.83,n.z);
 float margin=.647*edge+.924*low;
 vec3 loss=wine?vec3(28.31,146.61,123.67):aux==234?vec3(2.41,1.082,.918):vec3(3.3,8.17,26.44);
 vec3 capLight=vec3(0.);
 float through=0.;
 if(d.z>.001){
  float cap=(top-bottom-q.z)/d.z;
  if(cap<run+.42){
   vec3 up;
   float seen=smoothstep(-.4,.4,run-cap);
   through=glassSplit(d,vec3(0.,0.,1.),up)*seen;
   capLight=lightInBowl(p,up,incoming)*exp(-loss*max(1.35,cap+margin)*.001);
   if(cap<run){
    q+=cap*d;
    d.z=-d.z;
    depth=wineChord(conic,q,d);
    q+=depth*d;
    depth+=cap;
   }else q+=d*run;
  }else q+=d*run;
 }else q+=d*run;
 vec3 wall=wineWall(conic,q);
 vec3 outside;
 float pass=glassSplit(d,wall,outside);
 vec3 back=reflect(d,wall);
 vec3 trans=exp(-loss*clamp(depth+margin,1.35,rim*2.367)*.001);
 vec3 forward=lightInBowl(p,outside,incoming);
 vec3 rear=lightInBowl(p,back,incoming)*.587*exp(-loss*depth*.00032);
 vec3 color=mix(trans*mix(rear,forward,pass),capLight,through);
 if(wine)color+=(1.-trans)*vec3(.02751,.00068,.00249);
 float fres=.0214+.9786*fifth(1.-mu);
 vec3 r=reflect(-v,n);
 vec3 box=vec3(1.304,1.56,2.1)*dCatch(p,r,.021);
 float book=smoothstep(.45,.934,n.z);
 float lamp=pow(sat(dot(r,normalize(saloonLamp-p))),71.);
 float peak=max(.001,max(max(env.x,env.y),env.z));
 vec3 mirror=env/(1.+peak*3.617)+box*.259+vec3(2.153,1.281,.708)*lamp;
 vec3 lit=mix(color,mirror,fres*(.084+.679*book));
 return mix(lit,min(vec3(.463),old),.009+.018*edge);
}
// Tumbler centres come from the same instancing records as the caustics.
// Trace the first millimetres through the outer shell. A full goblet
// refracts the wine at the inner wall, before the ray crosses the room.
vec2 wineWallDepth(int index,vec3 q,vec3 d,float flank){
 vec2 conic=index==3?vec2(64.161,1.54417):index==5?vec2(27.548,.38192):vec2(72.153,1.43302);
 float top=index==3?71.227:index==5?126.916:90.72;
 float baseZ=index==3?56.867:index==5?80.789:65.34;
 float z=q.z-baseZ;
 float A=dot(d.xy,d.xy)+conic.y*d.z*d.z;
 float B=2.*dot(q.xy,d.xy)+(2.*conic.y*z-conic.x)*d.z;
 float C=dot(q.xy,q.xy)+(conic.y*z-conic.x)*z;
 float disc=B*B-4.*A*C;
 float entry=max(0.,2.*C/max(.001,-B+sqrt(max(.0,disc))));
 float layer=mix(1.49,2.96,1.-flank);
 float depth=mix(layer,clamp(entry,.94,6.23),smoothstep(.0,424.,disc)*.91);
 float hit=q.z+d.z*depth;
 float wet=smoothstep(baseZ-3.47,baseZ+.45,hit)*(1.-smoothstep(top-.61,top+3.63,hit));
 return vec2(depth*.001,wet);
}
vec2 flintPass(vec3 p,vec2 xy,float height,vec3 dir,float flank,float foot,float stem,float edge){
 float run=mix(.0147,.0046,foot+.58*stem)*(.91+.458*edge);
 vec2 info=vec2(run,0.);
 if(height<48.||height>144.||places<=0)return info;
 vec3 model=vec3(xy,height);
 vec3 O=p-.001*model;
 for(int j=0;j<16;j++){
  if(j>=places)break;
  vec3 delta=tumbler[j].xyz-O;
  if(dot(delta,delta)>.00000225)continue;
  int index=int(tumbler[j].w+.5);
  if((index&1)==0)return info;
  vec2 layer=wineWallDepth(index,model,dir,flank);
  float wet=layer.y*compass[j].w;
  return vec2(mix(run,layer.x,wet),wet);
 }
 return info;
}
float dinnerShade(vec3 p,int kind){
 if(dinnerDish.z!=0.&&(kind==kLiquid||kind==kPorcelain||kind==kLeaf)&&abs(p.z-7.4)<.035&&length(p-dinnerDish)<.15){
  vec3 u=dinnerSpoon-p;
  float height=max(0.,u.z-.005),blur=.012+.407*height,radius=.0236+.178*height;
  float shadow=1.-smoothstep(max(0.,radius-blur),radius+blur,length(u.xy));
  return 1.-.362*shadow/(1.+sq(height*19.87));
 }
 if(dinnerDish.z==0.||abs(p.z-7.3618)>.004||abs(p.x-131.923)>.617||abs(p.y-9.229)>.62)return 1.;
 vec3 s=dinnerDish-p;
 float h=max(0.,s.z),d=length(s.xy);
 float pinch=exp(-88.*h)*(1.-smoothstep(.048,.087,d));
 float lip=sat(.5+.5*(.1321-d)*inversesqrt(sq(.1321-d)+sq(.038+h)));
 float pen=.792*lip/(1.+sq(7.4*h));
 float glove=0.;
 if(atDesk&&kind==kLinen&&h<.285&&d<.393){
  for(int i=14;i<28;i+=2){
   float shade=reflectedCaster(p,vec3(0.,0.,1.),fingers[i],fingers[i+1],.623);
   glove=max(glove,shade);
  }
 }
 return (1.-max(.968*pinch,pen))*(1.-.691*glove);
}
float writingShade(vec3 p){
 if(!atDesk)return 1.;
 bool ledger=dinnerDish.z!=0.;
 if(ledger){
  if(p.z<7.565||p.z>7.61||p.x<125.646||p.x>126.331||p.y<7.09||p.y>8.3)return 1.;
 }else if(p.z<13.188||p.z>13.209||p.y<11.37||p.y>13.021||p.x<90.198||p.x>90.963)return 1.;
 vec3 source=ledger?vec3(125.968,7.284,7.944):vec3(90.625,12.742,13.59067);
 vec3 beam=normalize(source-p);
 float penumbra=.116/max(.153,length(source-p));
 float direct=0.,ambient=0.,field=0.;
 for(int j=0;j<16;j++){
  vec4 a,b;
  if(j>=14){
   if(ledger||carver[0].w<=0.)break;
   a=carver[j-14];b=carver[j-13];
  }else{
   a=fingers[j*2];b=fingers[j*2+1];
  }
  vec3 d=a.xyz-p,u=b.xyz-a.xyz;
  float along=clamp(-dot(d,u)/max(dot(u,u),1.e-7),0.,1.);
  vec3 q=d+u*along;
  float r=mix(a.w,b.w,along),len2=max(.000001,dot(q,q));
  float cover=min(1.,r*r/len2)*sat(.15+q.z*inversesqrt(len2));
  ambient=max(ambient,cover);
  field+=cover;
  vec3 lateral=d-beam*dot(beam,d),side=u-beam*dot(beam,u);
  float t=clamp(-dot(lateral,side)/max(dot(side,side),1.e-7),0.,1.);
  float g=dot(beam,d+t*u),limit=mix(a.w,b.w,t);
  float tail=(j<14?.00221:.00068)+penumbra*max(0.,g);
  float contact=1.-smoothstep(max(0.,limit-tail),limit+tail,length(lateral+side*t));
  direct=max(direct,contact*min(1.,limit/tail)*smoothstep(-.004,.004,g));
 }
 if(ledger)return (1.-.543*ambient)*(1.-.384*direct);
 // Accumulate the solid angle of the palm, not just its closest joint.
 // Limit overlap to avoid multiple black outlines on the same finger.
 float blocker=1.-exp(-.779*field);
 return (1.-.361*ambient-.348*blocker)*(1.-.465*direct);
}
vec3 writingPaper(vec3 p,vec3 n,vec3 base,vec3 incoming,float mask){
 if(!atDesk||dinnerDish.z!=0.||p.x<90.198||p.x>90.963||p.y<11.37||p.y>13.021||p.z<13.188||p.z>13.209||n.z<.07)return incoming;
 vec3 to=vec3(90.625,12.742,13.59067)-p;
 vec3 bulb=vec3(1.35,1.01,.671)*sat(dot(n,normalize(to)))*(.187/(.127+dot(to,to)));
 vec3 air=vec3(.065,.113,.187)*(.42+sat(dot(n,vec3(.143,.823,.537))));
 float local=smoothstep(.0,.33,n.z);
 // Warm key, cool diffuser from the port, contact under the pen tip.
 return mix(incoming,incoming*(.752+.127*mask)+base*(bulb+air)*mask,local);
}

uniform bool cupGrip;
float handleShade(vec3 p,vec3 normal,int tag){
 if(!cupGrip||tag!=kPorcelain)return 1.;
 vec3 local=(china*vec4(p,1.)).xyz-vec3(.057,0.,.039);
 if(dot(local,local)>.004761)return 1.;
 // The service shader has a fixed budget of 14 articulated capsules.
 // During the grip concentrate them on the right hand. No planar
 // projection onto the curved ear of the china.
 float d=0.;
 for(int i=0;i<14;i++){
  vec4 a=fingers[2*i],b=fingers[2*i+1];
  vec3 ap=p-a.xyz,ab=b.xyz-a.xyz;
  float u=sat(dot(ap,ab)/max(.000001,dot(ab,ab)));
  vec3 w=u*ab-ap;
  float r=mix(a.w,b.w,u);
  float lengthToAxis=length(w);
  float facing=sat((dot(normal,w)+.58*r)/max(.002,lengthToAxis));
  float gap=max(0.,lengthToAxis-r);
  d=max(d,facing/(1.+sq(153.*gap)));
 }
 return 1.-.631*d*(1.-smoothstep(.046,.069,length(local)));
}

// Analytical form of the floor bounce missing under the cast. For a
// distant pair we exit once, before calculating either shoe. The sign
// of the heel width distinguishes a long hem from trousers. All
// radii and heights below are in the ship's metre coordinate system.
uniform vec4 outsole[32];
uniform int feet;
float bootFill(vec3 p,vec4 h,vec4 t){
 vec3 a=t.xyz-h.xyz,b=p-h.xyz;
 float u=sat(dot(a,b)/max(1.e-6,dot(a,a)));
 vec3 r=b-u*a;
 r.z*=1.91;
 float k=dot(r,r)/sq(mix(abs(h.w),t.w,u));
 return 1.-.692*exp(-.841*k)-.207*exp(-.126*k);
}
float footlight(vec3 at){
 float light=1.;
 for(int i=0;i<16;i+=2){
  if(i>=feet)break;
  vec4 a=outsole[2*i],b=outsole[2*i+1];
  vec4 c=outsole[2*i+2],d=outsole[2*i+3];
  vec3 left=mix(a.xyz,b.xyz,.246),right=mix(c.xyz,d.xyz,.246);
  vec3 r=at-(left+right)*.5;
  if(dot(r,r)>1.96)continue;
  vec2 axis=right.xy-left.xy;
  float dz=at.z-min(min(a.z,b.z),min(c.z,d.z));
  float support=smoothstep(-.49,-.096,dz)*(1.-smoothstep(.031,.278,dz));
  vec2 nearHem=r.xy-axis*clamp(dot(r.xy,axis)/max(.0001,dot(axis,axis)),-.343,.343);
  float f=dot(nearHem,nearHem)/(b.w*b.w);
  float shade=.132/sq(1.+.012*f);
  if(a.w<0.){
   float radius=dot(axis,axis)*.13+.052;
   float k=dot(nearHem,nearHem)/radius;
   shade+=.501/sq(1.+sq(k)*.386);
  }
  light*=bootFill(at,a,b)*bootFill(at,c,d)*(1.-support*shade);
 }
 return max(.071,light);
}
