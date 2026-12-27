in vec3 p,normal;
in vec4 pigment;
in vec2 blade,meridian;
flat in vec4 mtl;
out vec4 frag;
uniform highp sampler2DArray panels;
uniform bool wire,wet,translucent;
uniform sampler2D hawseShade;
uniform highp sampler2DArray roomWeave;
uniform bool useRoomWeave,hasRunner;
uniform sampler2D madderMap;
vec4 closet(vec2 st,vec2 u,vec2 v,float tile){
 // Keep the coordinates continuous across panels. At grazing incidence
 // a projected axis may collapse entirely. In that case skip the tap.
 if(max(dot(u,u),dot(v,v))<1.e-17)return vec4(0.);
 return textureGrad(roomWeave,vec3(st,tile),u,v)-.498;
}
uniform mat4 vp;
// Continuous random colour in three dimensions. Same integer hash as
// the offline shader. Fade the smaller pores away beyond the pixel scale.
float caramel(uint x){
 x=(x^(x>>16))*0x7feb352du;x=(x^(x>>15))*0x846ca68bu;
 return float((x^(x>>16))>>8)*(1./16777216.);
}
float mottling(vec3 coord,out vec3 slope){
 ivec3 a=ivec3(floor(coord));
 vec3 u=fract(coord),f=u*u*(3.-2.*u);
 uint h=uint(a.x*9811+a.y*16411+a.z*503);
 vec4 l=vec4(caramel(h),caramel(h+16411u),caramel(h+503u),caramel(h+16914u));
 h+=9811u;
 vec4 r=vec4(caramel(h),caramel(h+16411u),caramel(h+503u),caramel(h+16914u));
 vec4 rows=mix(l,r,f.x),dx=r-l;
 vec2 cols=mix(rows.xz,rows.yw,f.y),mixx=mix(dx.xz,dx.yw,f.y);
 slope=(6.*u*(1.-u))*vec3(mix(mixx.x,mixx.y,f.z),mix(rows.y-rows.x,rows.w-rows.z,f.z),cols.y-cols.x);
 return mix(cols.x,cols.y,f.z)-.5;
}
float hash(vec2 a){
 vec3 p3=fract(a.xyx*vec3(.1411,.1733,.1573));
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z)-.5;
}
vec4 samplePanel(int id,vec2 coord,vec2 dx,vec2 dy){
 return textureGrad(panels,vec3(coord,float(id)),dx,dy)-.5;
}
float strip(float x,float r,float width){
 float w=width*.57+.00003;
 return (1.-smoothstep(r-w,r+w,x))*min(1.,1.94*r/w);
}
float caulk(float d,float r,float width,float pitch){
 float w=max(.00005,1.277*width);
 float covered=sat(min(2.*r,min(w,.5*w+r-d))/w);
 return mix(covered,2.*r/pitch,smoothstep(.53*pitch,pitch,w));
}
float sheer(float x){return 3.1*sq(max(0.,1.-x/130.))+1.8*sq(max(0.,(x-140.)/129.));}
vec3 directional(vec3 v,vec3 n,vec3 l,vec3 energy,float width,float ndv,vec3 f0,vec3 diffuse,float rough){
 float ndl=max(0.,dot(n,l));
 vec3 h=normalize(v+l);
 return energy*(ndl*diffuse+ggx(f0,rough,width,ndv,ndl,sat(dot(n,h)),sat(dot(l,h))));
}
void main(){
 if(wire){
  frag=vec4(.32+.61*pigment.r,.684+.24*pigment.g,.75+.23*pigment.b,1.);return;
 }
 vec3 v=eye-p;
 float dist=length(v);
 v/=max(.0001,dist);
 vec3 N=normalize(normal);
 float variance=footprintVariance(N);
 if(dot(N,v)<0.)N=-N;
 vec3 n=N,base=lin(pigment.rgb);
 int kind=int(mtl.x+.5),aux=int(mtl.w+.5);
 if(onDeck && (kind==kPlate||kind==kRed)){
  N=platedNormal(p,N);
  if(dot(N,v)<.0)N=-N;
 }
 float funnel=onDeck?funnelEnamel(p,v,kind,dist/max(focusPx,1.),N):.0;
 n=N;
 if(kind==kCord&&dist>mtl.w*.0002*focusPx)discard;
 if(translucent){
  if(dot(normal,v)<.0)discard;
  vec3 R=reflect(-v,N);
  float edge=fifth(1.-sat(dot(N,v)));
  float mask=.046+.843*edge;
  Chamber glassRoom=volumeLight(p,N,.101);
  vec3 lamp=glassLight(glassRoom,p,R,.048);
  vec3 reflected=lamp*(1.-.34*edge);
  if(kind==kGlazing){
   frag=windowReturn(p,R,base,lamp,edge);
   if(onDeck&&p.z>9.82){
    float section=hash(floor(vec2(p.x*1.19,p.z*.53+1.07*p.y)));
    float warmth=weather==0?.023:weather==1?.28:1.22;
    vec3 light=mix(vec3(1.,.346,.083),vec3(1.,.701,.382),section);
    float lit=smoothstep(.16,.32,section);
    frag.rgb+=display(light*(warmth*(1.12+1.17*section)*lit));
    frag.a=max(frag.a,lit*mix(.041,.71,min(1.,warmth)));
   }
   return;
  }
  if(kind==kFrosted){
   if(inSaloon(p)&&abs(abs(p.y)-13.518)<.024){
    frag=vec4(display(castGlass(p,base)+.08*lamp),.713);return;
   }
   vec3 frost=mix(ambientLight(vec3(0,0,1)),vault(normalize(vec3(-N.xy,1.1)),4.5),.65);
   float relief=.017*sin(p.x*1927.67)*sin(p.y*941.31);
   float scatter=.519+relief+.058*float(aux%3);
   reflected=mix(lamp,vec3(1.5,1.421,1.21)*frost,.83);
   frag=vec4(display(reflected*base),sat(scatter+.39*edge));return;
  }
  if(kind==kGlassWood){
   vec3 tint=mix(base,reflected*base, .288);
   float scatter=.31+.19*(1.-bright(base));
   frag=vec4(display(tint+.117*reflected),sat(scatter+.52*edge));return;
  }
  if(kind==kGlass&&(aux==231||aux==232)&&textureSize(opaqueFrame,0).x>2){
   // Approximate the inner return of the curved wall in image space.
   // Keep the eye-dependent Fresnel rim provided by the probe volume.
   vec2 frame=vec2(textureSize(opaqueFrame,0));
   vec2 tc=gl_FragCoord.xy/frame;
   vec3 dir=refract(-v,N,1./1.519);
   float foot=1.-smoothstep(4.8,12.9,blade.y);
   float stem=(1.-smoothstep(6.1,13.,blade.x))*(1.-foot);
   float bead=aux==232?1.:0.;
   reflected=sashSpec(p,R,blade,reflected);
   float cosI=sat(dot(N,v));
   float cosT=sqrt(1.-(1.-cosI*cosI)*.43341);
   float flint=.5*(sq((cosI-1.519*cosT)/(cosI+1.519*cosT))+sq((1.519*cosI-cosT)/(1.519*cosI+cosT)));
   vec2 travel=flintPass(p,meridian,blade.y,dir,cosI,foot,stem,edge);
   vec3 stepP=p+dir*travel.x;
   vec4 screenP=vp*vec4(stepP,1.);
   vec2 bend=.5*(screenP.xy/max(.0001,screenP.w)+1.)-tc;
   vec2 lookup=clamp(tc+bend,vec2(0.),vec2(1.));
   vec3 dye=mix(vec3(1),base,.19+.13*edge);
   vec3 thru=texture(opaqueFrame,lookup).rgb*dye;
   thru*=exp(-vec3(6.33,2.63,3.15)*(.007+.019*stem+.007*foot+.094*edge));
   thru*=1.-(.26*stem+.157*foot+.148*bead)*(.54+.46*edge);
   thru+=vec3(.019,.033,.038)*stem;
   // Dielectric Fresnel for flint glass. Account for the unshaded
   // punctual bulb proxy before applying the shared exposure and bloom.
   if(linearPlate==1){
    float peak=max(reflected.r,max(reflected.g,reflected.b));
    reflected*=1./(1.+.127*max(.0,peak-1.));
   }
   float spec=sat(.036+flint*.87+.079*stem+.057*foot+.091*bead);
   if(linearPlate!=1)spec=sat(spec+.071+.117*smoothstep(.48,2.1,bright(reflected)));
   vec3 result=mix(thru,display(reflected),spec);
   frag=vec4(result,aux==232?.61:min(.966,.681+.156*stem+.197*edge+.221*travel.y));return;
  }
  float alpha=sat(mask+.048+.133*smoothstep(.71,2.,bright(reflected)));
  frag=vec4(display(reflected*base+.025*base),alpha);
  return;
 }
 float rough=mtl.y,metal=mtl.z,ao=pigment.w;
 // The cavities at the rolled seams have extreme per-vertex contrast.
 // A narrow rim exposing a single fully open vertex must not become a
 // lamp in the distance. Average the measured coverage of this enamel.
 if(funnel>.001){
  float occlusion=kind==kLap?.534:kind==kBuff?.57:.52;
  ao=mix(ao,occlusion,smoothstep(.0,.91,funnel)*.969);
 }
 float ivory=creamware(kind,aux,p,base,ao);
 vec3 a=abs(N);
 vec3 T=a.x>a.y&&a.x>a.z?vec3(0,1,0):vec3(1,0,0);
 vec3 B=a.z>max(a.x,a.y)?vec3(0,1,0):vec3(0,0,1);
 bool wood=kind==kDeck||kind==kTeak||kind==kMahogany||kind==kOak||kind==kPlank||kind==kInlay||kind==kFrame||kind==kCarving;
 bool paint=kind==kPlate||kind==kRed||kind==kWhite||kind==kBuff||kind==kPaint||kind==kLap||kind==kRivet;
 if(wood&&B.z>.5&&kind!=kDeck&&kind!=kPlank&&abs(N.z)<.45){
  vec3 temp=T;T=B;B=temp;
 }
 vec3 plank=p-vec3(0.,0.,carPlane);
 if(wood)woodAxis(plank,N,aux,T,B);
 if(kind==kCarving){T=vec3(.057,-.032,1.);B=vec3(.291,1.,.017);}
 bool brocade=kind==kVelvet&&aux==216;
 vec2 q=brocade?blade:vec2(dot(plank,T),dot(plank,B));
 vec2 dx=dFdx(q),dy=dFdy(q),foot=abs(dx)+abs(dy);
 vec3 dp=dFdx(p),ds=dFdy(p);
 if(brocade){
  float hand=sign(dx.x*dy.y-dx.y*dy.x);
  vec3 t=hand*(dp*dy.y-ds*dx.y),b=hand*(ds*dx.x-dp*dy.x);
  if(dot(t,t)>1e-18&&dot(b,b)>1e-18){
   T=normalize(t);B=cross(N,T)*sign(dot(cross(N,T),b));
  }
 }
 float px=max(foot.x,foot.y);
 float occlude=1.;
 if(N.z>.4&&dist<19.&&feet>0)occlude=footlight(p);
 occlude*=handleShade(p,N,kind);
 float scriptShade=N.z>.13?writingShade(p):1.;
 if(N.z>.13)occlude*=scriptShade*dinnerShade(p,kind);
 if(kind==kDeck&&p.x>.0&&p.x<30.&&abs(p.y)<10.&&abs(p.z-12.2-sheer(p.x))<.023){
  float shade=textureLod(hawseShade,vec2(p.x/30.,.5+p.y/20.),max(0.,log2(px*39.))).r;
  occlude*=mix(.188+.812*shade,1.,smoothstep(28.,30.,p.x));
 }
 vec2 gradient=vec2(0.);
 bool hedera=kind==kLeaf&&aux==211;
 bool rose=kind==kPetal&&aux==193,leaflet=kind==kLeaf&&aux==194;
 if(rose||leaflet){
  vec2 sx=dFdx(blade),sy=dFdy(blade);
  vec3 x=dFdx(p),y=dFdy(p);
  vec3 along=x*sy.y-y*sx.y;
  if(dot(along,along)>1.e-19){
   T=normalize(along)*(sx.x*sy.y>sx.y*sy.x?1.:-1.);
   B=cross(N,T);
  }
  float u=blade.x,f=blade.y;
  float detail=1.-smoothstep(.00016,.00153,px);
  vec4 grit=samplePanel(3,q*vec2(42.1,39.793),dx*42.1,dy*39.793);
  if(rose){
   float t=163.3*u+4.04*sin(22.25*u+f)+7.47*f+1.92*sin(15.*f*u);
   float vein=(.63*sin(t)+.37*sin(t*1.713+3.*f))*detail;
   base*=1.+.034*vein+.166*grit.b;
   gradient+=vec2(.024*vein,0.)+.048*grit.rg;
   rough=.631+.093*(1.-f)+.076*grit.r;
  }else{
   float u2=2.*u-1.;
   float rib=pow(.5+.5*cos(63.*f-5.8*abs(u2)),7.)*(1.-sq(u2))*detail;
   base*=1.+.212*rib+.21*grit.b;
   gradient+=grit.rg*.117-vec2(0.,rib*.078);
   rough=.383+.109*rib+.115*grit.r;
  }
  metal=0.;
 }else if(kind==kReed&&aux==207){
  vec2 st=blade*vec2(2.55,1.02);
  vec2 sx=dFdx(st),sy=dFdy(st);
  vec3 x=dFdx(p),y=dFdy(p);
  vec3 along=x*sy.y-y*sx.y,up=y*sx.x-x*sy.x;
  if(dot(along,along)>1.e-19&&dot(up,up)>1.e-19){
   float sense=sx.x*sy.y>sx.y*sy.x?1.:-1.;
   T=normalize(along)*sense;
   B=normalize(up)*sense;
  }
  float u=st.x*291.9696,z=st.y*480.3659;
  float over=sin(u)*sin(z),cord=cos(2.*z+.398*over);
  float pocket=sq(sq(.5+.5*cord));
  float detail=1.-smoothstep(.00124,.0061,px);
  float fibre=1.-smoothstep(.00074,.00291,px);
  vec4 grit=samplePanel(3,q*vec2(19.131,25.611),dx*19.131,dy*25.611);
  base*=1.213+detail*(.218*over+.102*sin(1.173*u+.273*z))+.69*fibre*(.247-pocket)+.176*grit.b;
  gradient+=vec2(-.104*cos(u)*sin(z),-.147*sin(u)*cos(z))*detail+
   vec2(.013,.227*sin(2.*z+.398*over))*fibre+.106*grit.rg;
  metal=0.;rough=.493-.051*over+.173*pocket*detail;
 }else if(hedera){
  vec2 st=vec2(blade.x,1.-blade.y);
  vec2 sx=dFdx(st),sy=dFdy(st);
  vec3 x=dFdx(p),y=dFdy(p);
  // Build the local material tangent on the curved surface.
  vec3 tangent=y*sx.y-x*sy.y;
  if(dot(tangent,tangent)>1.e-19){
   T=normalize(tangent);B=cross(N,T);
   if(dot(T,x)*sx.x+dot(T,y)*sy.x<0.)T=-T;
   if(dot(B,x)*sx.y+dot(B,y)*sy.y>0.)B=-B;
  }
  vec4 leaf=samplePanel(12,st,sx,sy);
  vec4 grit=samplePanel(3,q*vec2(19.722,17.51),dx*19.722,dy*17.51);
  float ribs=smoothstep(.082,.448,leaf.b);
  base*=1.+1.288*leaf.b+.133*grit.b+.167*smoothstep(.224,.38,blade.y);
  base+=vec3(.114,.133,.058)*(.734*ribs);
  gradient=leaf.xy*.756+grit.xy*.143;
  metal=0.;rough=.385+.126*grit.x+.095*ribs+.126*leaf.a;
 }else if(wood){
  bool board=kind==kDeck&&abs(N.z)>.76;
  vec2 scale=board?vec2(.58,1.163):vec2(.762,2.122);
  int id=kind==kMahogany?4:(kind==kOak||kind==kInlay||kind==kFrame||kind==kCarving)?1:kind==kTeak?5:0;
  vec2 offset=vec2(0.);
  if(board){
   float stepY=q.y/.11765;
   vec2 joint=vec2(q.x/5.93+.243*floor(stepY),stepY);
   vec2 f=floor(joint);
   float variation=hash(f);
   offset=vec2(hash(f.yx+1.33),variation);
   vec2 local=(fract(joint+.5)-.5)*vec2(5.93,.11765);
   vec2 r=abs(local);
   vec2 projected=sqrt(dx*dx+dy*dy);
   float seam=max(caulk(r.y,.00256,projected.y,.11765),caulk(r.x,.00193,projected.x,5.93));
   float plug=strip(length(r-vec2(.0365,.025)),.0071,px)*(1.-smoothstep(.009,.051,px));
   gradient+=vec2(-sign(local.x)*strip(abs(r.x-.0025),.002,foot.x),-sign(local.y)*strip(abs(r.y-.0029),.0014,foot.y))*.281;
   base*=(.88+variation*.25)*(1.-.784*seam)*(1.-.27*plug)*vec3(1.03+.13*variation,1.05,.998-.085*variation);
   rough=.557+variation*.108-.114*seam;
   if(onDeck&&dist<32.){
    float close=1.-smoothstep(8.,32.,dist);
    vec2 t=vec2(.241,1.709);
    vec4 salt=samplePanel(2,q*t+offset,dx*t,dy*t);
    float pale=clamp(.413+.96*salt.b+.434*salt.g,.0,1.);
    base*=mix(vec3(1.),vec3(1.411,1.291,1.264)*(.884+.338*pale),close);
    rough+=close*(.047-.141*pale);
    gradient+=.062*salt.rg*close;
   }
  }
  vec4 grain=samplePanel(id,q*scale+offset,dx*scale,dy*scale);
  vec4 pores=samplePanel(1,q*vec2(3.,4.)-offset,dx*vec2(3.,4.),dy*vec2(3.,4.));
  base*=max(.28,1.+grain.b*(board?.67:kind==kCarving?.621:1.11)+pores.b*.275);
  rough+=.258*grain.a+.176*pores.a;
  gradient+=(grain.rg*.28+pores.rg*.167)*(board?1.06:kind==kCarving?.341:.56);
 }else if(kind==kTile||kind==kMarble||kind==kPlaster){
  if(kind==kTile&&aux==177&&abs(N.z)>.86){
   base=textureGrad(panels,vec3((q-vec2(.22,0.))/.8128,13.),dx/.8128,dy/.8128).rgb;
   rough=.419;
  }
  vec4 plaster=samplePanel(3,q*1.491,dx*1.491,dy*1.491);
  vec4 chalk=samplePanel(6,q*.7481,dx*.7481,dy*.7481);
  float strong=kind==kMarble?1.:.267;
  base*=1.+strong*(.737*chalk.b+.36*plaster.b);
  rough+=.124*plaster.a+.051*chalk.a;
  gradient+=plaster.rg*.082+chalk.rg*.023;
 }else if(kind==kCeramics&&aux>=184&&aux<=187){
  float fade=1.-smoothstep(.00131,.00519,px),micro=1.-smoothstep(.000385,.00122,px);
  vec3 broad,fine,crystal,sweep;
  float bloom=mottling(p*129.41,broad),grain=mottling(p*525.79,fine);
  float crumb=mottling(p*1291.71,crystal);
  float sill=1.-smoothstep(.000224,.00079,px);
  if(aux==184){
   float pit=smoothstep(.091,.331,grain+.51*crumb)*micro;
   float tint=bloom*(.567+.146*fade)+grain*.338*micro;
   base*=(1.+vec3(.639,1.369,1.579)*tint)*(1.+.231*sill*crumb-.599*pit);
   base+=vec3(.25,.202,.113)*(sill*smoothstep(.218,.431,crumb-.312*grain));
   sweep=broad*(.123*fade)+fine*(micro*(.203+.098*pit))+crystal*(sill*.158);
   rough+=.17*grain*micro-.101*bloom*fade;
  }else{
   bool fruit=aux==186;
   base*=1.+bloom*(fruit?.473:.089)+.138*micro*grain;
   if(aux==185)base*=1.09;
   sweep=broad*(fade*(fruit?.026:.037))+fine*(micro*.049)+crystal*(sill*.046);
   rough+=grain*.136*micro;
  }
  T=sweep-N*dot(N,sweep);gradient=vec2(1.,0.);
 }else if(aux==183&&(kind==kRope||kind==kCanvas||kind==kBraid)){
  bool twine=kind==kRope;
  float w=twine?4.63:2.693;
  vec4 twill=samplePanel(7,q*w,dx*w,dy*w);
  vec2 coarse=vec2(1.83,1.96);
  vec4 wear=samplePanel(3,q*coarse,dx*coarse,dy*coarse);
  float nap=twine?.915:.833;
  base*=clamp(1.+nap*twill.b+.312*wear.b,.54,1.291);
  gradient+=twill.rg*(twine?.81:.583)+.112*wear.rg;
  rough+=.24*twill.g;
 }else if(kind==kRug&&aux==219&&hasRunner){
  vec2 scale=vec2(1./3.133,-1./2.168);
  vec2 at=clamp(.5+(p.yx-vec2(10.742,93.546))*scale,vec2(.003),vec2(.997));
  vec3 dye=lin(textureGrad(madderMap,at,dp.yx*scale,ds.yx*scale).rgb);
  vec2 warp=vec2(2.188,2.651),weft=vec2(.952,.73);
  vec4 wool=samplePanel(7,q*warp,dx*warp,dy*warp);
  vec4 worn=samplePanel(3,q*weft,dx*weft,dy*weft);
  base=dye*(1.+.622*wool.b+.143*worn.b+.148*pow(1.-sat(dot(v,N)),2.));
  rough=.844+.079*wool.x;metal=0.;
  gradient+=.515*wool.rg+.157*worn.rg;
 }else if(kind==kFlag||kind==kCanvas||kind==kLeather||kind==kVelvet||kind==kLinen||kind==kCarpet||kind==kCurtain){
  if(kind==kLinen&&aux==209){base=verdure(panels,blade);metal=0.;rough=.71;}
  float stretch=kind==kCarpet?2.31:3.76;
  vec4 fabric=samplePanel(7,q*stretch,dx*stretch,dy*stretch);
  float nap=kind==kVelvet?.557:kind==kLeather?.17:kind==kFlag?.68:.319;
  base*=1.+nap*(fabric.b+.33*pow(1.-sat(dot(N,v)),3.));
  gradient+=fabric.rg*nap;
  rough+=.21*fabric.a;
  if(kind==kLinen&&aux==22){
   vec2 tile=vec2(2.036,2.152);
   vec4 motif=samplePanel(11,q*tile,dx*tile,dy*tile);
   base*=max(vec3(.36),1.-vec3(.827,.634,.812)*motif.b);
   rough+=.091*motif.a+.179*motif.b;
   gradient+=.171*motif.rg;
  }
  if(brocade||(kind==kVelvet&&aux==20)||(kind==kCarpet&&aux==21)){
   bool seat=kind==kVelvet;
   float density=brocade?3.105:seat?2.74:1.181;
   vec4 damask=samplePanel(seat?9:10,q*density,dx*density,dy*density);
   if(brocade){
    // Warp/weft are resolvable in a macro shot but alias at a distance.
    float pile=1.-smoothstep(.00029,.00131,max(length(dx),length(dy)));
    float raised=smoothstep(-.072,.141,damask.z);
    vec4 fibre=samplePanel(7,q*vec2(13.37,8.62),dx*vec2(13.37,8.62),dy*vec2(13.37,8.62));
    vec4 cut=samplePanel(3,q*vec2(.717,1.99),dx*vec2(.717,1.99),dy*vec2(.717,1.99));
    float warp=(q.y*417.+q.x*51.+.078*damask.g+.137*cut.b)*6.283185;
    float weft=(q.x*473.-q.y*87.+.11*cut.g)*6.283185;
    float rip=pile*mix(sin(weft),sin(warp)*cos(.5*weft),raised);
    damask.z*=.793;
    base*=vec3(.976,.964,1.097)*(1.03+.162*cut.b+.258*fibre.b+.095*rip);
    gradient+=.212*fibre.rg+vec2(.071*rip,.118*pile*cos(warp));
    rough+=.123*fibre.r-.081*raised;
   }
   base*=max(vec3(.26),1.+(seat?vec3(3.22,2.26,1.69):vec3(1.356,1.02,.79))*damask.z);
   rough+=.082*damask.a-.131*damask.z;
   gradient+=.387*damask.rg;
  }
 }else if(paint){
  vec4 enamel=samplePanel(2,q*1.72,dx*1.72,dy*1.72);
  vec4 salt=samplePanel(2,q*vec2(4.,.64),dx*vec2(4.,.64),dy*vec2(4.,.64));
  vec4 roll=samplePanel(3,q*.21,dx*.21,dy*.21);
  float wetness=wet?exp(-abs(p.z-.58-.21*roll.g)*1.45):0.;
  gradient+=enamel.rg*.127+salt.rg*.083+roll.rg*.077;
  rough+=.111*salt.a+.071*enamel.a+.094*roll.a-.167*wetness;
  float wear=.14*enamel.b+.062*salt.b+.096*roll.b;
  if((kind==kPlate||kind==kRed||kind==kRivet||kind==kLap)&&dist<18.){
   // Thin, uneven brush film on the steelwork. The fine scale is in metres.
   float near=1.-smoothstep(6.,18.,dist);
   vec2 scratch=vec2(3.248,2.991);
   const mat2 rotate=mat2(.718,-.695,.695,.718);
   vec4 stroke=samplePanel(8,q*scratch,dx*scratch,dy*scratch);
   vec4 stipple=samplePanel(8,rotate*q*7.95,rotate*dx*7.95,rotate*dy*7.95);
   float coat=smoothstep(.098,.383,stipple.b-.19*salt.b+.55*stroke.b-.21*enamel.b);
   float dent=kind==kRivet?.746:1.;
   gradient+=dent*near*(stroke.rg*.221+stipple.rg*(.127+.276*coat));
   base*=1.+near*(.258*stipple.b+.286*stroke.b+.379*coat);
   rough+=near*(.141*stipple.a+.146*stroke.a-.106*coat-.058*enamel.b);
   if(kind==kRivet)rough+=.057;
  }
  if(kind==kPlate||kind==kRed){
   float h=p.z/(1.+sheer(p.x)*(.106383*step(.0,p.z)));
   float station=p.x-.27*(1.-smoothstep(.0,66.,p.x))*(1.-smoothstep(-.9,8.65,h));
   vec2 xy=vec2(station,h);
   float line=(xy.y-.55)/1.44;
   vec2 course=vec2((station-2.85*(floor(line)+5.))/11.35,line);
   float value=hash(floor(course));
   vec2 distance=(fract(course+.5)-.5)*vec2(11.35,1.44);
   float edge=max(strip(abs(distance.x),.008,foot.x),strip(abs(distance.y),.0116,foot.y))*smoothstep(16.,38.,dist);
   const float stride=(266.05-.17-.032)/1371.;
   vec2 bolt=vec2((fract((xy.x-.186-.094*step(.0,distance.y))/stride+.5)-.5)*stride,abs(distance.y)-.059);
   if(kind==kPlate&&h<8.4&&station<221.){
    // Paint rises at the foot of the driven head and naturally collects along the lap.
    float ring=length(bolt*vec2(1./max(.67,abs(N.y)),1.+sheer(p.x)*.106383));
    float fall=1.-smoothstep(.003,.016,px);
    float dark=exp(-sq((ring-.0185)/.0079));
    float tide=exp(-sq(bolt.x/.0097))*(1.-smoothstep(.0,.124,abs(bolt.y)));
    ao*=1.-fall*(.34*dark+.263*exp(-sq(distance.y/.021)));
    base*=1.-.19*fall*tide;
    rough+=fall*(.088*tide-.097*dark);
    gradient+=fall*vec2(bolt.x,bolt.y*sign(distance.y))*4.*exp(-sq((ring-.027)/.0041));
    vec2 compression=vec2(sin(xy.x*8.3642),sin(6.4*distance.y));
    gradient+=compression*.015*min(1.,abs(distance.y)*8.)*(.8+roll.r);
   }
   vec2 side=vec2(abs(distance.x)-.055,(fract(xy.y/.156)-.5)*.156);
   vec2 rivet=length(bolt)<length(side)?bolt*vec2(1.,sign(distance.y)):side*vec2(sign(distance.x),1.);
   float head=strip(length(rivet),.0173,px)*smoothstep(10.,18.,dist);
   gradient+=rivet*head*42.;
   gradient+=vec2(sign(distance.x)*strip(abs(abs(distance.x)-.008),.005,foot.x),sign(distance.y)*strip(abs(abs(distance.y)-.012),.006,foot.y))*.32*smoothstep(16.,38.,dist);
   base*=max(.32,1.+.24*value+wear*1.64-.45*edge+.17*head);
   base+=vec3(.0027,.0044,.0056)*wetness*(.9+.68*salt.g);
   rough+=.096*value-.085*head;
  }else base*=1.+wear;
 }else if(kind==kPaper||kind==kPaperEdge){
  vec2 pScale=vec2(13.231,18.648),fScale=vec2(28.871,11.197);
  vec4 pulp=samplePanel(3,q*pScale,dx*pScale,dy*pScale);
  vec4 fibre=samplePanel(8,q*fScale,dx*fScale,dy*fScale);
  float line=1.-smoothstep(.00021,.00135,px);
  float phase=5196.*(q.x-90.)+1.367143+.29*pulp.g;
  float chain=exp(-sq((fract(q.y*39.37+.5)-.5)*57.));
  base*=1.+.115*pulp.b+.267*fibre.b+line*(.021*sin(phase)+.046*chain);
  gradient+=.158*fibre.rg+.116*pulp.rg+vec2(.013*line*cos(phase),0.);
  rough+=.127*pulp.a+.15*fibre.a;
 }else{
  vec4 micro=samplePanel(kind==kCanvas?7:2,q*4.7,dx*4.7,dy*4.7);
  if(kind==kChain||kind==kIron||kind==kSteel){
   vec4 oxide=samplePanel(2,q*2.128,dx*2.128,dy*2.128);
   vec4 pores=samplePanel(3,q*15.921,dx*15.921,dy*15.921);
   float k=kind==kChain?1.17:.82;
   base*=1.+k*(.4*oxide.b+.72*pores.b+.28*micro.b);
   base+=k*vec3(.021,.008,.003)*smoothstep(.16,.45,-oxide.b-.447*pores.g);
   rough+=k*(.21*pores.a+.094*oxide.a);
   gradient+=k*(.255*pores.rg+.152*oxide.rg);
  }
  if(kind==kLiquid)micro=vec4(0.);
  else if(kind==kSilver||kind==kPorcelain)micro*=.34;
  else if(kind==kMirror)micro*=.087;
  gradient+=.118*micro.rg;
  rough+=.11*micro.a;base*=1.+.1*micro.b;
 }
 vec3 fine=vec3(0.);
 if(useRoomWeave&&((kind==kLinen&&aux==217)||(kind==kLeather&&aux==218))){
  bool hide=aux==218;
  float rate=hide?2.913:4.369;
  float tile=hide?0.:1.;
  vec3 t=plank*rate,u=dp*rate,j=ds*rate;
  vec3 w=N*N;w*=w;w/=max(dot(w,vec3(1.)),.001);
  vec4 X=closet(t.yz,u.yz,j.yz,tile);
  vec4 Y=closet(t.xz,u.xz,j.xz,tile);
  vec4 Z=closet(t.xy,u.xy,j.xy,tile);
  vec4 silk=X*w.x+Y*w.y+Z*w.z;
  float distFade=1.-smoothstep(.069,.314,max(length(u),length(j)));
  base*=clamp(1.+(hide?2.46:1.114)*silk.z*distFade,.361,1.758);
  rough+=.346*silk.w*distFade;
  fine=(vec3(0.,X.xy)*w.x+vec3(Y.x,0.,Y.y)*w.y+vec3(Z.xy,0.)*w.z)*
    ((hide?.905:.794)*distFade);
  gradient*=.36;
 }
 n=normalize(N+T*gradient.x+B*gradient.y+fine);
 bool darjeeling=kind==kLiquid&&aux==195;
 if(darjeeling){base=vec3(.094,.0155,.0024);rough=.066;metal=0.;}
 else if(kind==kLiquid)soupOptics(p,v,n,base,rough);
 // White enamel, dark strakes and brass gather different amounts of
 // spray. Break up the clear layer along runoff lines and lap seams.
 bool strake=kind==kPlate||kind==kLap||kind==kRivet||kind==kRed;
 bool hardware=kind==kIron||kind==kChain||kind==kSteel||kind==kBrass||kind==kBronze;
 float waterFilm=.0;
 if(onDeck&&(paint||hardware||kind==kDeck||kind==kTeak)){
  float tide=exp(-max(.0,p.z-.31)*.33);
  vec2 st=vec2(p.x+.291*p.y,p.z+.173*p.y)*vec2(.81,.069);
  vec4 stains=samplePanel(3,st,vec2(dp.x+.291*dp.y,dp.z+.173*dp.y)*vec2(.81,.069),vec2(ds.x+.291*ds.y,ds.z+.173*ds.y)*vec2(.81,.069));
  float fresh=.54+.61*stains.g-.21*stains.b;
  waterFilm=clamp((strake?.21+.82*tide:hardware?.72:.3+.37*N.z)*(.66+fresh),.0,.994);
  base*=mix(1.,strake?.697:.849,waterFilm);
  rough=mix(rough,max(.136,.51*rough),waterFilm);
  n=normalize(n+waterFilm*(T*stains.r+B*stains.g)*.033);
 }
 if(funnel>.001){
  variance=mix(variance,min(variance,.0014),funnel);
  rough=max(rough,mix(.17,kind==kLap?.434:.359,funnel));
  if(kind==kLap)base=mix(base,vec3(.534,.251,.083),.566*funnel);
 }
 vec4 metalLayer=vec4(0.);
 if(onDeck&&dist<35.&&(kind==kChain||kind==kSteel||kind==kIron||kind==kBlack||kind==kRivet)){
  float mm=min(length(dp),length(ds));
  float spread=min(max(length(dp),length(ds)),mm/max(.193,dot(v,N)));
  metalLayer=ironWork(p,mm,spread,n,base,rough,metal);
 }
 float ndv=max(.019,dot(n,v));
 rough=clamp(rough,.09,.945);
 vec2 vis=visibility(p,N);
 if(kind==kWindow||kind==kGlazing||kind==kSkylight){
  rough=.119+.054*float(aux%4);
  metal=.053;
 }
 if(rough<.67)rough=filterGGX(rough,variance);
 vec3 f0=mix(vec3(kind==kLiquid?.022:hedera?.027:.036),base,metal);
 vec3 diffuse=base*(1.-metal*.935);
 vec3 r=reflect(-v,n);
 Chamber room=volumeLight(p,n,.116);
 vec3 amb=room.light*diffuse;
 amb+=whiteReturn(ivory,n,diffuse,room.light,ao);
 vec3 f=f0+(max(f0,vec3(1.-rough))-f0)*fifth(sat(1.-ndv));
 vec3 polished=probeReflection(room,p,r,rough,specularSky(r,rough));
 if(kind==kSilver)polished=silverAt(p,r,polished,room.light);
 if(kind==kPorcelain||kind==kSilver||kind==kLiquid||kind==kGilt){
  vec3 z=portraitSource(p);
  float nl=sat(dot(z,n)),ndh=sat(dot(n,normalize(z+v)));
  float broadening=1.+66.*variance;
  float spec=pow(ndh,137./broadening)/broadening+.14*pow(ndh,18.);
  amb+=portraitColour(p)*room.w*(diffuse*nl*.44+spec*mix(.37,.72,metal));
  // Broad sash return along the lip. Keep one coherent reflection when
  // turning through grazing incidence over the rim and its handle.
  float normalSpread=inversesqrt(1.+variance*129.);
  float wall=smoothstep(.66,.97,abs(r.y))*exp(-sq((r.z-.21)*6.32*normalSpread))*normalSpread;
  if(kind==kLiquid&&servedBowl(p))polished=servedMirror(p,r,rough,polished);
  else polished+=vec3(1.451,1.73,2.26)*wall;
 }
 amb+=polished*f*(1.-.53*rough);
 if(darjeeling)amb=blackTea(blade,n,v,room.light,polished);
 else if(kind==kLiquid)amb=infusion(p,n,v,room.light,polished*f,amb);

 amb*=1.-morning*(.077+.087*smoothstep(-12.2,-8.,p.y));
 vec3 radiance=amb*mix(ao*ao,.39+.61*ao*ao,room.w)*occlude;
 if(rose){
  vec3 other=room.mean+fromSideLights(p,-n);
  radiance+=base*other*vec3(.471,.248,.142)*ao*.619;
  radiance+=base*room.light*(ao*.193*sq(1.-ndv));
  radiance+=keyPower*base*vec3(.34,.161,.09)*(sat(-dot(keyLight,n))*ao*room.w*vis.x*(.34+.606*blade.y));
 }
 if(hedera||leaflet){
  vec3 other=room.mean+fromSideLights(p,-n);
  radiance+=base*other*vec3(.29,.476,.172)*ao*.972;
  radiance+=keyPower*base*(.284*sq(sat(-dot(keyLight,n)))*ao*ao*room.w*vis.x);
 }
 if(kind==kFlag){
  radiance*=.612+.412*ndv+.327*n.z;
  radiance+=base*keyPower*(.388*sq(sat(-dot(keyLight,n)))*ao*ao);
 }
 float well=room.w*wellSpace(p);
 radiance+=directional(v,n,keyLight,veil(p,room),keyWidth,ndv,f0,diffuse,rough)*vis.x;
 if(well>.001)radiance+=well*directional(v,n,wellWindow(p),glassFlux(),.562,ndv,f0,diffuse,rough)*occlude*(.296+.704*vis.y);
 radiance+=directional(v,n,edgeLight,edgePower,edgeWidth,ndv,f0,diffuse,rough)*vis.y*(1.-room.w);
 radiance+=localLights(room,p,n,v,rough,diffuse,f0)*occlude;
 if(kind!=kLamp&&kind!=kLampShade)radiance=transmitWindow(p,n,v,diffuse,f0,rough,ao*occlude,vis.y,room.w,-1.,0.,radiance);
 if(carPlane>0.)radiance=lampInCar(plank,v,n,diffuse,f0,rough,ao);
 radiance*=furniture(p,N);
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
 radiance*=mix(.534,1.,occlude)*mix(.484,1.,ao);
 if(onDeck){
  if(dot(metalLayer,vec4(1.))>.006)radiance+=glistening(metalLayer,r,ndv,ao*occlude,vis.x);
  if(waterFilm>.023){
   float facing=fifth(1.-sat(ndv));
   float white=smoothstep(.081,.493,r.z);
   float contact=smoothstep(-.082,.083,r.z);
   vec3 ls=vault(r,2.67+rough*2.7);
   float lobe=.47+1.16*facing+.26*max(.0,n.z);
   float streak=pow(sat(dot(normalize(r+vec3(.0,.0,.052)),keyLight)),57.);
   vec3 coating=mix(floorIrradiance*.614,ls,contact*(.48+.52*white));
   float edge=.048+.481*facing;
   radiance+=ao*occlude*waterFilm*lobe*edge*(coating+keyPower*.248*streak)*(.48+.52*vis.x);
  }
  float sunDown=weather==0?.037:weather==1?.184:.784;
  float row=p.z-sheer(p.x);
  float promenade=smoothstep(37.,61.,p.x)*(1.-smoothstep(198.,242.,p.x));
  float sash=exp(-sq((row-15.85)*.28))*promenade;
  float lantern=exp(-sq((row-21.6)*.425))*promenade;
  float stepGlow=.5+.5*cos(p.x*1.31+floor(p.z*.338)*1.3);
  float footlight=(.021+.277*stepGlow*stepGlow)*(sash*.97+lantern*1.55);
  radiance+=(base+.066)*vec3(1.,.551,.219)*(footlight+.149*sash+.209*lantern)*(.39+.82*ao)*sunDown;
  if(p.z>19.&&p.x>61.&&p.x<195.){
   float behind=(fract((p.x-76.-(p.z-23.)*.158)/35.6+.5)-.5)*35.6;
   float stack=exp(-sq(behind*.148)-sq(p.y*.14))*smoothstep(20.,22.,p.z)*(1.-smoothstep(33.,41.,p.z));
   radiance+=vec3(1.,.55,.16)*stack*(base+.043)*(.374+.162*ao)*sunDown;
  }
  if(kind==kWindow||kind==kGlazing){
   float roomSeed=hash(floor(vec2((p.x+.7*p.y)/3.2,p.z/2.6)));
   float lit=smoothstep(.10,.59,roomSeed)*(.62+.51*roomSeed);
   float lamp=weather==0?.063:weather==1?.661:3.67;
   radiance+=lamp*lit*vec3(1.34,.667,.234)*(.32+.68*sat(ndv));
  }
  radiance=seaAir(radiance,-v,dist,p);
  // Forward-lit spindrift is strongest in the metre just above the
  // moving waterline. The film carries a taller, windblown tail aft.
  if(p.z<5.91 && p.z>-.55){
    float f=smoothstep(.31,1.97,eye.z)*(1.-smoothstep(9.,41.,eye.z));
    float fog=exp(-max(.0,p.z)*.494)*f*sat(dist*.0051);
    float veil=.32+.82*cloudCell(vec2(p.x*.115-tick*1.215,p.z*.455+.31*tick));
    float train=.53+.71*cloudCell(vec2(.057*p.x-.61*tick,1.61*p.z-.15*tick));
    radiance+=skyIrradiance*(.236*fog*veil*train);
  }
 }else if(wet&&dist>29.){
  float air=1.-exp(-max(0.,dist-29.)*.000198);
  radiance=mix(radiance,mix(skyIrradiance,vec3(.574,.596,.627),.52),air);
 }
 if(kind!=kLamp&&kind!=kLampShade)radiance=plinth(p,n,radiance,base,v,diffuse,f0,rough,ao*occlude);
 radiance=serviceSaloon(p,n,v,diffuse,f0,rough,ao*occlude,kind,radiance);
 if(places>0&&(kind==kLinen||kind==kTablecloth)&&n.z>.46&&p.z>7.275&&p.z<7.496)radiance*=groundGlass(madderMap,p);
 if(kind==kLiquid&&aux>=234&&aux<=236)
  radiance=claret(aux,p,blade,meridian,n,v,room.light,polished,radiance);
 radiance=cabinLight(p,n,v,kind,base,rough,metal,ao*occlude,radiance);
 vec3 result=display(radiance);
 if(kind==kMirror)result=planarGlass(p,virtualMirror(p,r,result,ao),ao);
 frag=vec4(result,1.);
}
