// Mobile and software path. Preserve directional irradiance, geometry detail,
// contact, and sun visibility. Reduce BRDF and probe reflection taps first.
in vec3 p,normal;
in vec4 pigment;
in vec2 blade,meridian;
flat in vec4 mtl;
out vec4 frag;
uniform highp sampler2DArray panels;
uniform bool wire,wet,translucent,hasRunner;
uniform sampler2D madderMap;
void main(){
 if(wire){frag=vec4(.32+.61*pigment.r,.684+.24*pigment.g,.75+.23*pigment.b,1.);return;}
 int kind=int(mtl.x+.5);
 vec3 v=eye-p;
 float distanceSquared=dot(v,v);
 v*=inversesqrt(max(.000001,distanceSquared));
 vec3 n=normalize(normal);
 float variance=footprintVariance(n);
 if(translucent&&dot(n,v)<0.)discard;
 if(dot(n,v)<0.)n=-n;
 vec3 a=abs(n),base=lin(pigment.rgb);
 float ao=pigment.w,rough=mtl.y,metal=mtl.z;
 float ivory=creamware(kind,int(mtl.w+.5),p,base,ao);
 bool hedera=kind==kLeaf&&int(mtl.w+.5)==211;
 if(kind==kRug&&int(mtl.w+.5)==219&&hasRunner){
  vec2 scale=vec2(1./3.133,-1./2.168);
  vec2 at=clamp(.5+(p.yx-vec2(10.742,93.546))*scale,vec2(.003),vec2(.997));
  base=lin(textureGrad(madderMap,at,dFdx(p.yx)*scale,dFdy(p.yx)*scale).rgb);
  rough=.844;metal=0.;
 }
 if(kind==kTile&&int(mtl.w+.5)==177&&abs(n.z)>.86){
  vec2 tile=(p.xy-vec2(.22,0.))/.8128;
  base=textureGrad(panels,vec3(tile,13.),dFdx(tile),dFdy(tile)).rgb;
 }
 if(kind==kLinen&&int(mtl.w+.5)==209){base=verdure(panels,blade);rough=.71;metal=0.;}
 if(kind==kReed&&int(mtl.w+.5)==207){
  vec2 st=blade*vec2(2.55,1.02);
  float detail=1.-smoothstep(.00098,.0061,length(fwidth(st)));
  float u=st.x*291.9696,z=st.y*480.3659;
  float over=sin(u)*sin(z);
  base*=1.213+detail*(.218*over+.096*sin(1.173*u+.273*z)+.66*(.247-sq(sq(.5+.5*cos(2.*z+.398*over)))));
  rough=.514;metal=0.;
 }
 if(hedera){
  vec2 st=vec2(blade.x,1.-blade.y);
  float detail=textureGrad(panels,vec3(st,12.),dFdx(st),dFdy(st)).b-.5;
  base*=1.+1.288*detail+.167*smoothstep(.224,.38,blade.y);
  base+=vec3(.096,.114,.051)*smoothstep(.082,.448,detail);
  rough=.419;metal=0.;
 }
 if(kind==kLiquid)soupOptics(p,v,n,base,rough);
 float ndv=max(.001,dot(n,v));
 vec3 q=(p-fieldMin)*fieldInv;
 float hit=inclusion(q);
 q=clamp(q+n*fieldInv*.124,fieldPad,1.-fieldPad);
 q.z*=.25;
 vec4 L=textureLod(irradiance,q,0.);
 hit*=smoothstep(.025,.32,L.a);
 vec3 c=calibrated(2.*L.rgb*L.rgb);
 vec3 axes=n.y*(textureLod(irradiance,q+vec3(0,0,.50),0.).rgb-.5)
          +n.z*(textureLod(irradiance,q+vec3(0,0,.75),0.).rgb-.5)
          +n.x*(textureLod(irradiance,q+vec3(0,0,.25),0.).rgb-.5);
 vec3 env=c*max(vec3(.192),.921+axes*4.982);
 if(inSaloon(p)){
  float d=13.515-abs(p.y);
  vec3 r=vec3(0.,sign(p.y)*d,8.212-p.z);
  env+=dDay()*((.154+.93*sat(dot(n,normalize(r))+.09))*1.052/(1.18+length(r)));
 }
 if(parisRoom(p)){
  // A wider, single-lobe integral while moving.
  float d=max(.02,13.864-p.y);
  vec3 r=vec3(0.,d,sashZ(p.x)+.082-p.z);
  env+=sashSky()*((.067+.906*sat(dot(n,normalize(r))+.092))*.293/(.429+length(r)));
  if(hedera)env+=c*vec3(.32,.531,.193);
 }
 if(hit<.999)env=mix(ambientLight(n),env,hit);
 float fres=fifth(1.-ndv);
 vec3 R=reflect(-v,n);
 if(translucent){
  vec3 room=glassLight(volumeLight(p,n,.05),p,R,.092);
  if(kind==kGlazing){frag=windowReturn(p,R,base,room,fres);return;}
  if(kind==kGlassWood){
   frag=vec4(display(.692*base+room*(.148+.21*base)),.41+.477*fres);return;
  }
  if(kind==kFrosted&&inSaloon(p)&&abs(abs(p.y)-13.518)<.024){
   frag=vec4(display(castGlass(p,base)),.713);return;
  }
  if(kind==kGlass&&(int(mtl.w+.5)==231||int(mtl.w+.5)==232)){
   vec3 spec=sashSpec(p,R,blade,room);
   float stem=1.-smoothstep(6.,12.,blade.x);
   float f=.143+.114*stem+.67*fres;
   frag=vec4(display(.672*spec+.034*base),sat(f));return;
  }
  float alpha=kind==kFrosted?.297:.089;
  frag=vec4(display(room*base+.025*base),alpha+.693*fres+.077*smoothstep(.4,1.7,bright(room)));
  return;
 }
 bool wood=kind==kTeak||kind==kMahogany||kind==kOak||kind==kPlank||kind==kInlay||kind==kFrame||kind==kCarving;
 vec3 plank=p-vec3(0.,0.,carPlane);
 vec2 uv=a.z>max(a.x,a.y)?plank.xy:a.x>a.y?plank.zy:plank.zx;
 if(wood&&mtl.w>=240.){
  vec3 t=vec3(0.,0.,1.),b=vec3(1.,0.,0.);
  woodAxis(plank,n,int(mtl.w+.5),t,b);
  uv=vec2(dot(t,plank),dot(b,plank));
 }
 if(kind==kCarving)uv=vec2(dot(p,vec3(.057,-.032,1.)),dot(p,vec3(.291,1.,.017)));
 bool brocade=kind==kVelvet&&int(mtl.w+.5)==216;
 if(brocade)uv=blade;
 vec2 scale=wood?vec2(.85,2.71):vec2(1.39);
 int layer=wood?(kind==kMahogany?4:kind==kTeak?5:kind==kPlank?0:1):kind==kCanvas?7:3;
 bool linen=int(mtl.w+.5)==183&&(kind==kRope||kind==kBraid||kind==kCanvas);
 if(linen){layer=7;scale=vec2(kind==kRope?4.63:2.693);}
 vec4 sampleValue=texture(panels,vec3(uv*scale,float(layer)))-.5;
 if(linen)base*=clamp(1.+.72*sampleValue.b,.54,1.291);
 base*=clamp(1.+(wood?(kind==kCarving?.661:1.27):.158)*sampleValue.b,.46,1.69);
 rough+=.152*sampleValue.a;
 if(kind==kLinen&&int(mtl.w+.5)==22){
  vec2 st=a.z>max(a.x,a.y)?uv:uv.yx;
  float motif=texture(panels,vec3(st*vec2(2.036,2.152),11.)).b-.5;
  base*=max(vec3(.36),1.-vec3(.827,.634,.812)*motif);
 }
 if(brocade||(kind==kVelvet&&int(mtl.w+.5)==20)||(kind==kCarpet&&int(mtl.w+.5)==21)){
  bool seat=kind==kVelvet;
  vec2 st=brocade||a.z>max(a.x,a.y)?uv:uv.yx;
  float ink=texture(panels,vec3(st*(brocade?3.105:seat?2.74:1.181),seat?9.:10.)).b-.5;
  if(brocade){ink*=.854;base*=1.156;}
  base*=max(vec3(.26),1.+(seat?vec3(3.22,2.26,1.69):vec3(1.356,1.02,.79))*ink);
 }
 if(rough<.67)rough=filterGGX(max(.109,rough),variance);
 vec3 f0=mix(vec3(kind==kLiquid?.022:.038),base,metal);
 float directK=visibility(p,n).x;
 vec3 lambert=base*(1.-.93*metal);
 float contact=1.;
 if(n.z>.39&&feet>0&&distanceSquared<124.)contact=footlight(p);
 contact*=handleShade(p,n,kind);
 float scriptShade=n.z>.13?writingShade(p):1.;
 if(n.z>.13)contact*=scriptShade*dinnerShade(p,kind);
 vec3 h=normalize(v+keyLight);
 float nl=sat(dot(n,keyLight));
 vec3 mainLit=directK*keyPower*(lambert*nl+ggx(f0,clamp(rough,.125,.849),.075,ndv,nl,sat(dot(n,h)),sat(dot(keyLight,h))));
 vec3 incoming=env;
 vec3 mirror=c*(.755+.533*R.z);
 for(int i=0;i<5;i++){
  if(i==bulbs)break;
  vec4 source=bulb[2*i];
  vec3 d=source.xyz-p;
  float r2=dot(d,d),inv=inversesqrt(.001+r2);
  vec3 light=bulb[2*i+1].rgb*(max(.0,1.-r2*.101)/(r2+sq(source.w)*2.));
  incoming+=light*vec3(1.46,1.313,1.09)*sat(dot(n,d)*inv);
  float spread=1.+27.*variance;
  mirror+=light*(.7+(11.8/spread)*pow(sat(dot(R,d)*inv),23./spread));
 }
 if(kind==kSilver||kind==kMirror||kind==kGilt||kind==kLiquid){
  Chamber env=volumeLight(p,n,.083);
  vec3 glint=probeReflection(env,p,R,rough,mirror);
  if(kind==kSilver)glint=silverAt(p,R,glint,env.light);
  mirror=glint*.822+mirror*.178;
  if(kind==kLiquid&&servedBowl(p))mirror=servedMirror(p,R,rough,mirror);
 }
 float block=ao*ao;
 incoming+=whiteReturn(ivory,n,vec3(1.),incoming,ao);
 vec3 radiance=(incoming*lambert+mirror*(f0+.442*fres))*(.413+.587*block);
 if(kind==kLiquid)radiance=infusion(p,n,v,incoming,mirror*(f0+.442*fres),radiance);

 radiance=(radiance+mainLit)*(.525+.475*ao)*contact;
 if(kind!=kLamp&&kind!=kLampShade)radiance=transmitWindow(p,n,v,lambert,f0,rough,ao*contact,.814,hit,-1.,0.,radiance);
 if(carPlane>0.)radiance=lampInCar(plank,v,n,lambert,f0,rough,ao);
 radiance*=furniture(p,n);
 if(kind==kPaper||kind==kPaperEdge||kind==kLeather)radiance=writingPaper(p,n,base,radiance,scriptShade);
 if(kind==kLamp)radiance=opaline(base,n,v,p,radiance);
 if(kind==kLampShade){
  vec3 diffuseLight=vec3(1.236,.656,.296);
  if(int(mtl.w+.5)==31){
   float centre=7.708816+3.1*sq(max(0.,1.-p.x/130.))+1.8*sq(max(0.,(p.x-140.)/129.));
   float bulb=exp(-sq((p.z-centre)*18.91));
   float side=.367+.633*sat(abs(dot(normalize(normal),v)));
   float grain=.584+.416*sat(abs(normalize(normal).z)*2.828);
   diffuseLight=vec3(.853,.834,.429)*((.643+1.868*bulb)*side*grain);
  }
  radiance+=base*diffuseLight;
 }
 if(kind!=kLamp&&kind!=kLampShade)radiance=plinth(p,n,radiance,base,v,lambert,f0,rough,ao*block);
 radiance=serviceSaloon(p,n,v,lambert,f0,rough,ao*contact,kind,radiance);
 if(places>0&&(kind==kLinen||kind==kTablecloth)&&n.z>.46&&p.z>7.275&&p.z<7.496)radiance*=groundGlass(madderMap,p);
 if(kind==kLiquid&&mtl.w>233.5&&mtl.w<236.5)
  radiance=claret(int(mtl.w+.5),p,blade,meridian,n,v,incoming,mirror,radiance);
 radiance=cabinLight(p,n,v,kind,base,rough,metal,ao*contact,radiance);
 vec3 result=display(radiance);
 if(kind==kMirror)result=planarGlass(p,virtualMirror(p,R,result,ao),ao);
 frag=vec4(result,1.);
}
