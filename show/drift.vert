attribute vec4 mass;
attribute vec3 drift;
uniform float tm;
uniform float opacity;
uniform vec3 stackTops[4];
uniform vec4 splash;
uniform vec4 sprayLine[5];
uniform float lens,rise;
uniform vec3 watch;
uniform vec3 hinge;
uniform vec3 fwd;
uniform vec3 aft;
uniform vec3 launchedBow[STOPS],launchedStern[STOPS];
uniform int type;
uniform float plumb;
varying vec2 streak;
varying float weight,colour,rnd;
float ramp(float a,float b,float v){return smoothstep(a,b,v);}
vec3 point(vec3 part,float offset,float transverse,float z){
 vec2 side=vec2(cos(part.z),sin(part.z));
 vec2 p=part.xy+offset*side+z*vec2(-side.y,side.x);
 return vec3(p.x,transverse,p.y);
}
vec3 atBirth(float dt,bool fore){
 float slot=dt*2.5;
 int i=int(clamp(floor(slot),0.,float(STOPS-2)));
 vec3 left=fore?launchedBow[i]:launchedStern[i];
 vec3 right=fore?launchedBow[i+1]:launchedStern[i+1];
 return mix(left,right,slot-float(i));
}
void main(){
 float x=mass.x,y=mass.y,z=mass.z,k=mass.w;
 float size=1.,vis=1.;
 vec3 pos;
 // World-space shutter displacement. Only individual drops can streak.
 // Diffuse veils have already been integrated across a volume.
 vec3 arc=vec3(0.);
 if(type==0){
  // Gases escaping from each half, advected up in Z, not ship space.
  bool side=z>.5;
  float age=fract(x+tm*(.153+.167*k));
  float along=28.+(side?98.:-154.)*(drift.x<.48?(floor(y*7.)*20.+3.+3.*drift.y)/126.:y);
  along+=.73*cos(17.*age+k*4.32);

  float h=drift.x*24.-5.;
  pos=point(side?aft:fwd,along,(drift.z-.5)*27.,h);
  pos+=vec3((1.27+5.*age)*cos(13.*z+age*4.),(z-.5)*age*27.,age*(43.+drift.z*27.));
  size=(.097+.66*k*k)*(.712+age)*(.93-.51*ramp(100.,460.,plumb));
  vis=(1.-ramp(-5.,-.31,pos.z))*ramp(.0,.21,age)*(1.-ramp(.71,1.,age));
 }else if(type==1){
  // Two nested cells, tiled in world space. The points only
  // wrap behind the far fade. A changing focal distance cannot drag
  // a whole cloud of suspended particles across the deck.
  bool nearCell=drift.x<.63;
  float span=nearCell?634.:1901.;
  vec3 centre=vec3(x,y,z)*span+vec3(.047*tm,-.12*tm,-tm*(.36+k*.13));
  vec3 local=mod(centre-cameraPosition+.5*span,span)-.5*span;
  pos=local+cameraPosition;
  size=(nearCell?.106:.344)+(nearCell?.52:1.05)*k*k;
  float dist=length(local);
  vis=(1.-ramp(.31,.495,dist/span))*ramp(14.,58.,dist);
  if(!nearCell)vis*=ramp(164.,280.,dist)*.704;
  vis*=ramp(-3802.,-3795.,pos.z)*(1.-ramp(-41.,-.2,pos.z));
 }else if(type==2){
  // Steam venting from funnels while the vessel is above the surface.
  int funnel=int(3.*z);
  float age=fract(x+tm*.047);
  pos=stackTops[min(3,funnel)];
  vis=ramp(0.,4.,pos.z)*(1.-ramp(16.,34.,tm))*ramp(.0,.07,age)*(1.-ramp(.27,1.,age));
  pos+=vec3(56.*age+(k-.5)*(age*35.+4.),(y-.5)*(age*19.+6.),age*(15.+22.*drift.x)+5.*sin(age*3.14));
  size=4.+age*33.;
 }else if(type==3){
  // Impact-lifted sediment from the landing point and the settling hull.
  float bow=z>.41?1.:0.;
  float born=bow>0.?134.9+drift.x*9.:147.4+drift.x*4.1;
  float age=max(0.,tm-born);
  float radius=sqrt(age);
  float centre=bow>.5?-246.+drift.x*111.:-119.+129.*y;
  pos=vec3(centre+(x-.5)*radius*19.,(k-.5)*(14.+radius*25.),-3798.+(z+.048)*radius*5.);
  size=3.6+radius*(6.+drift.y*7.);
  vis=ramp(0.,1.,age)*(1.-ramp(9.,32.,age));
 }else if(type==4){
  // Follow the moving intersection at the instant of release. After
  // emission each parcel owns its momentum, even when the stern pitches.
  float life=2.51+.69*k;
  float age=life*fract(x+take/life);
  float born=take-age;
  bool fore=y<.35&&born<185.73;
  float signHalf=fore?-1.:1.;
  vec3 ship=atBirth(age,fore);
  float c=cos(ship.z),s=sin(ship.z);
  float peak=ramp(181.92,182.95,born)*(1.-ramp(184.94,188.64,born));
  float tail=ramp(193.92,197.5,born)*(1.-ramp(202.5,204.67,born));
  float h=-6.66+drift.x*25.37;
  float along=(-ship.y-h*c)/max(.087,s);
  float u=along*signHalf;
  float edge=ramp(-6.,2.31,u-signHalf*28.)*(1.-ramp(130.,138.,u));
  float beam=(1.-ramp(67.,136.,u))*8.+6.;
  beam*=1.-.94*ramp(113.,135.,u);
  if(!fore)beam+=2.9*ramp(113.,123.,u);
  float side=z<.5?-1.:1.;
  vec3 root=point(ship,along,side*beam,h);
  float variation=sin(u*.742+1.66*born+side);
  float pulse=.68+.27*variation+.11*sin(3.81*u-2.15*born);
  float force=(.31+.84*drift.z)*(.73+.42*pulse);
  float launch=(3.72+peak*7.82+tail*6.21)*force;
  float speed=(1.+drift.y*7.96)*(.446+peak*.691+tail*.593);
  float fan=fract(y*6.173+drift.z*.184);
  bool veil=fan<.214;
  float base=.07+.76*k+.27*variation;
  pos=vec3(root.x+(k-.5)*2.84+(.55+2.21*drift.z)*age+age*age*.61,
           side*(beam+.23+drift.y+speed*age),base+age*(launch-4.905*age));
  if(!veil)arc=.017*vec3(.55+2.21*drift.z+1.22*age,side*speed,launch-9.81*age);
  size=veil?(1.32+1.66*drift.y+2.6*age)*(1.-.28*tail):.141+.45*k*k+.137*age;
  vis=edge*(.4+.81*peak+.555*tail)*ramp(.0,.12,age)*
      (1.-ramp(1.75,2.51,age))*ramp(-.18,.37,pos.z);
  vis*=veil?.446*(1.-.45*tail):1.21;
 }else if(type==7){
  // The fracture releases a low sheet of steam. Start at the torn
  // boat deck, spread over the water, then let the vapour lift clear.
  bool mainLine=x<.48;
  int i=mainLine?0:1+int(y*5.);
  float u=fract(z+take*.22);
  float delta=mainLine?28.:54.+26.*float(i)-134.55;
  vec3 root=point(delta<28.?fwd:aft,delta,i%2==1?6.45:-4.91,mainLine?23.61:24.23);
  float impulse=mainLine?ramp(182.02,184.87,take):1.;
  float gain=mainLine?ramp(182.,182.24,take)*(1.-ramp(183.34,186.81,take)):1.-ramp(181.4,184.1,take);
  float scale=mainLine?1.617:1.09;
  vec3 plume=vec3((6.+3.43*drift.x)*u,(drift.y*16.-8.)*u,sqrt(u)*(16.63+drift.z*8.29));
  pos=root+plume*(scale*impulse)+vec3((k-.5)*24.*impulse,(fract(k*7.)-.5)*32.,7.3*fract(k*4.9))*u;
  if(mainLine){
   pos.x+=13.5*(y-.5)+8.4*u;
   pos.z=max(.43,.85*pos.z+4.1*(fract(11.91*y)-.5));
  }
  vis=gain*ramp(-3.,-.81,root.z)*ramp(.0,.052,u)*(1.-ramp(.16,1.,u));
  size=scale*(1.64+9.36*u);
  if(mainLine)vis*=.22;
  if(!mainLine){
   vis*=.43*(.87+.27*sin(4.31*delta+take*.96));
   pos.x-=1.31*sin(.22*delta+u*3.4);
  }
 }else if(type==6){
  // Sheet impacts along the measured line. Eject fluid to both sides
  // of the falling tube, then let the crown collapse under gravity.
  float station=4.*drift.x;
  int j=int(min(3.,floor(station)));
  vec4 hit=mix(sprayLine[j],sprayLine[j+1],station-float(j));
  float age=max(0.,splash.z-hit.z-.346*x*x);
  vec2 axis=normalize(sprayLine[4].xy-sprayLine[0].xy+vec2(.0001,.0));
  vec2 side=vec2(axis.y,-axis.x)*(z<.5?1.:-1.);
  float fan=(fract(z*2.)-.5)*1.76-1.71*exp(-drift.x*11.);
  vec2 dir=normalize(side+fan*axis);
  float speed=clamp(.24+.039*hit.w,.37,1.12);
  float pulse=.76+.21*cos(station*4.72+2.*y)+.1*sin(station*13.65);
  float vy=(3.3+12.2*k)*pulse*speed;
  float horizontal=2.9+drift.y*9.72+2.41*pulse;
  float radius=.75+2.47*y+age*horizontal;
  vec2 gust=vec2(1.34+.73*y,.69*splash.w)*age*age;
  pos=vec3(hit.xy+dir*radius+gust,.14+age*(vy-4.905*age));
  bool mist=drift.z<.195;
  if(!mist)arc=.017*vec3(dir*horizontal+vec2(2.68+1.46*y,1.38*splash.w)*age,vy-9.81*age);
  size=mist?1.45+age*1.81:.112+.32*y;
  vis=ramp(.0,.077,age)*(1.-ramp(.041*vy+.013,.196*vy+.211,age))*ramp(-.18,.26,pos.z);
  vis*=mist?.172:.842;
  vis*=.62+.43*speed;
 }else{
  // The stern falling back into its displaced water forms two sheets.
  // Roots fan out along the rim of the tear. No screen-centred radial disc.
  float age=3.05*fract(x+take/3.05);
  float birth=take-age;
  float side=z>.5?1.:-1.;
  float strength=ramp(181.97,182.31,birth)*(1.-ramp(184.81,186.91,birth));
  vec3 key=atBirth(age,false);
  float station=-2.1+19.6*y;
  vec3 centre=point(key,station,0.,15.62);
  float pulse=.83+.19*sin(17.5*y+1.22*side+birth*3.825)+.16*sin(y*37.32+birth*9.17);
  float launch=(4.1+9.43*drift.x)*pulse;
  float jet=drift.z*11.5+1.77;
  pos=vec3(centre.x+age*(.54+jet*.43+5.69*(drift.y-.5)),side*(8.6+6.81*k+age*jet),
           .37+age*(launch-4.905*age));
  if(drift.y>=.45)arc=.017*vec3(.54+jet*.43+5.69*(drift.y-.5),side*jet,launch-9.81*age);
  size=drift.y<.45?.516+2.17*k+age*3.23:.33+.62*k;
  vis=strength*ramp(.0,.114,age)*(1.-ramp(1.67,2.96,age))*ramp(-.21,.61,pos.z);
 }
 vec4 clip=projectionMatrix*viewMatrix*vec4(apparent(pos),1.);
 float pixel=size*lens/max(1.,clip.w);
 weight=opacity*vis*min(pixel,1.);
 colour=type==7?x:y;
 rnd=z;
 gl_Position=clip;
 streak=vec2(0.);
 float extent=clamp(pixel,1.,188.);
 if(type==1)arc.z=rise;
 if(dot(arc,arc)>1.e-9&&clip.w>1.){
  vec3 axis=mat3(viewMatrix)*arc;
  vec3 eye=(viewMatrix*vec4(pos,1.)).xyz;
  vec2 v=(axis.xy+eye.xy*axis.z/clip.w)*(lens/clip.w)*vec2(1.,-1.);
  float len=length(v);
  float trail=min(4.*extent,len);
  extent=max(type==1?1.32:1.07,extent);
  weight*=min(1.,(type==1?1.47:1.05)*extent/(extent+trail));
  extent+=trail;
  streak=v*(trail/(extent*max(len,.001)));
 }
 gl_PointSize=extent;
 if(weight<.0001)gl_Position=vec4(7.,7.,2.,1.);
}
