// Localised water vapour above the separating decks. Store the optical
// transfer separately from the colour plate so the steel stays full-res.
varying vec2 film;
uniform highp sampler3D eddies;
uniform highp sampler2D surfaceZ;
uniform vec3 eye;
uniform mat3 axes;
uniform vec4 gate;
uniform float elapsed;
uniform float energy;

float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
float jitter(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}

float density(vec3 world){
 float t=elapsed;
 // Roll out from the separated lips and rise in the slipstream. The
 // stretched toroidal head and the low wake have different velocities.
 vec3 p=world-vec3(-18.52+3.91*t,-1.8-.86*t,3.);
 float h=3.3+44.*(1.-exp(-.616*t));
 float k=p.z/h;
 float sweep=smoothstep(.0,.83,k);
 p.x+=2.71*(1.-sweep)-.151*p.z-1.88*sin(.31*p.z-.89*t);
 p.y+=2.1*cos(.21*p.z+.93*t);
 float r=(3.53+3.18*t)*(1.+.33*sweep);
 float cap=1.03+1.33*exp(-sq((k-.79)*3.26));
 vec2 collar=p.xy/vec2(r*cap,9.15+.61*r*cap);
 float ring=length(collar);
 float warmRise=exp(-1.34*sq(ring)-3.1*sq(k-.46));
 float stem=exp(-sq(p.x/(r*.54))-sq(p.y/15.)-4.7*sq(k-.11));
 float wake=exp(-sq((p.x+2.15)/(13.6+r))-sq(p.y/(14.+r))-sq(p.z/(2.73+1.21*t)));
 float primary=(.95*warmRise+.68*stem+.48*wake);
 if(primary<.004)return 0.;
 vec3 drift=vec3(t*2.46,-3.18*t,5.92*t+.217*p.z);
 vec3 coord=(p-drift)*vec3(.018,.016,.019);
 vec4 broad=textureLod(eddies,coord,0.);
 vec3 twist=vec3(broad.g-broad.b,broad.r-broad.g,broad.r+broad.g-1.);
 vec4 fine=textureLod(eddies,coord*2.281+twist*.167,0.);
 float edge=dot(broad,vec4(.47,.24,.18,.11))-.5;
 float grain=dot(fine,vec4(.245,.381,.263,.111))-.5;
 float boil=(edge*1.52+grain*.966)*(.71+.33*sweep);
 float volume=max(.0,primary*(.88+boil*1.39)+.33*boil-.097);
 float detail=smoothstep(.21,.79,.812*fine.g+.38*fine.a);
 return volume*(.68+.65*detail)*smoothstep(.02,1.73,world.z);
}

void main(){
 vec3 v=axes*vec3((2.*film-1.)*gate.xy,-1.);
 float unit=length(v);
 vec3 ray=v/unit;
 float surface=texture(surfaceZ,film).r;
 float wall=gate.z/(1.-surface*(1.-gate.z/gate.w));
 float tag=min(.999,log2(1.+wall)*.101);
 gl_FragColor=vec4(.0,.0,.0,tag);
 vec3 low=vec3(-61.,-47.,.0),high=vec3(46.,43.,61.);
 vec3 inv=sign(ray+1.e-18)/max(vec3(1.e-7),abs(ray));
 vec3 a=(low-eye)*inv,b=(high-eye)*inv;
 vec3 left=min(a,b),right=max(a,b);
 float start=max(.0,max(max(left.x,left.y),left.z));
 float end=min(wall*unit,min(min(right.x,right.y),right.z));
 if(end<=start)return;
 float march=(end-start)/float(CELLS);
 float at=start+march*(.23+.54*jitter(gl_FragCoord.xy));
 float clear=1.,blue=.0,red=.0;
 vec3 key=normalize(vec3(-.319,-.907,.275));
 float back=pow(sat(dot(ray,key)),4.);
 float flash=smoothstep(.0,.056,elapsed)*(1.-smoothstep(.117,.681,elapsed));
 float cloud=.119*energy;
 for(int i=0;i<CELLS;i++){
  vec3 p=eye+ray*at;
  float n=density(p);
  if(n>.003){
   float shade=density(p+key*4.25);
   float occlusion=exp(-.86*shade-.296*n);
   float dissipation=.52+.48*smoothstep(1.,21.,p.z);
   float source=(.094+(.313+.211*back)*sq(.19+1.073*occlusion))*dissipation;
   float heated=flash*exp(-sq((p.x+18.5)*.067)-sq((p.z-6.)*.144)-sq(p.y*.082));
   float trans=exp(-n*cloud*march);
   float absorbed=clear*(1.-trans);
   blue+=absorbed*source;
   red+=absorbed*heated*(.62+.28*occlusion);
   clear*=trans;
   if(clear<.012)break;
  }
  at+=march;
 }
 gl_FragColor=vec4(1.-clear,blue*2.54,red,tag);
}
