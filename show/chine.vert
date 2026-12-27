// Parametric ballistic sheets and their drops. Particle age comes from
// the cut clock, so a seek and an uninterrupted pass give the same spray.
uniform mat4 vp;
uniform vec2 size;
uniform float focusPx,gain,tick;
uniform vec3 rangeGate;
uniform int grains;
uniform vec3 keyLight,keyPower,skyIrradiance,eye;
out vec2 offset;
flat out vec4 ink;
flat out float vein;
flat out vec2 chord;
float sample1(inout uint seed){
 seed=1664525u*seed+1013904223u;
 uint i=seed^(seed>>16u);
 i*=2246822519u;
 return float(i^(i>>13u))*(1./4294967296.);
}
void main(){
 int k=gl_InstanceID/grains;
 int flake=gl_InstanceID-k*grains;
 uint seed=uint(k)*1242633u+9359u;
 float period=1.712;
 float age=period*fract(tick/period+sample1(seed));
 float side=(k%2)==0?1.:-1.;
 float span=sample1(seed);
 // One pair in ten fans out behind the shoulder to form low spindrift.
 bool rail=(k%10)<2;
 float station=rail?14.1+222.5*span*span:span*span*46.8-.77;
 vec2 birth=vec2(station,side*breadth(station));
 float phase=tick-age;
 vec2 where=birth-vec2(10.87*phase,0.);
 // The atlas describes the current time, so back-advect wave groups
 // to the parcel's earlier launch before evaluating the impact.
 vec3 sea=longSwell(where+vec2(3.41,-1.877)*age,phase,.59).xyz;
 float wind=.5+.29*sin(phase*2.21+.173*station)+.21*cos((station-1.94*phase)*.921);
 float impact=smoothstep(-.39,.99,sea.z-.91*sea.x+.44*(wind-.49));
 float kick=.208+.614*impact+.287*wind;
 float energy=(.269+.72*bell((station-7.81)*.053))*kick;
 float radius=(.302+sample1(seed)*.608)*(.459+age*1.21);
 float vx=3.76+sample1(seed)*5.93;
 float vy=1.24+sample1(seed)*2.93;
 float vz=(4.786+sample1(seed)*3.81)*(.396+.604*energy);
 vec3 speed=vec3(vx,side*vy,vz);
 float launch=max(-.471,sea.z*.84)+.51+.503*kick;
 float w=gain*smoothstep(.009,.123,age)*(1.-smoothstep(1.031,period-.005,age))*(.052+.591*energy);
 float strength=.651+.843*sample1(seed);
 float life=age;
 vein=0.;
 vec3 p=vec3(birth,launch);
 if(flake==1){
  p+=vec3(.57,.46*side,.249)*age;
  radius*=2.61;w*=.113;
 }else if(flake==2){
  // At the foot of the breaker, a dense mixture of air and water
  // remains in contact after the lighter drops leave the crest.
  life*=.964;
  p.y+=side*(.133+.647*sample1(seed));
  speed.xy*=vec2(1.32,.88);
  strength*=.92+.34*sample1(seed);
  radius=(.684+.779*sample1(seed))*(.56+1.02*age);
  w*=.695;
  vein=.75;
 }else if(flake>2){
  seed+=uint(flake)*18511u;
  life+=.198*(sample1(seed)-.464);
  float j=sample1(seed), h=sample1(seed);
  speed+=vec3(2.79*(j-.5),side*2.32*(h-.257),2.42*(sample1(seed)-.473));
  p.x+=.65*(sample1(seed)-.5);p.y+=.68*(sample1(seed)-.46);p.z+=.5*(sample1(seed)-.5);
  float a=sample1(seed);radius=.014+.071*a*a;
  strength*=1.26+2.55*pow(sample1(seed),8.);
  w*=.68+sample1(seed)*.9;
 }else vein=1.;
 if(rail){
  // The laminar side wash keeps contact well aft of the jet.
  float lift=clamp(.554*kick+.162*sea.z,.12,.71);
  speed.xy*=vec2(1.43,.596);
  speed.z=1.67+2.18*lift+1.615*sample1(seed);
  p.z=mix(.07+.251*lift,p.z,.427);
  float rate=(.146+.79*lift)*(.64+.36*wind);
  w*=rate*(flake==1?.612:flake==2?.996:.275);
  radius*=flake==1?2.8:flake==0?1.18:.578;
  if(flake==1) p.z+=.373*age;
 }
 p+=speed*life;
 p.z-=4.905*life*life;
 p.y=side*max(abs(p.y),breadth(p.x)+.287*life+.063);
 float z=longSwell(p.xy-vec2(tick*10.87,.0),tick,.5).z;
 if(flake==2){
  vec3 ridge=breaker(p.xy);
  float shoulder=dot(ridge,vec3(.174+.108*cos(p.x*.19),.638,.251));
  float load=clamp(ridge.y+.65*ridge.x,.0,1.);
  float up=.133+.319*energy+.11*wind;
  float curl=.71+.29*cos(.37*p.x-3.93*tick+.329*p.y+z*1.35);
  p.z=.51*z+shoulder+up*(curl+.64*sin(life*4.18));
  strength*=mix(.722,1.02,curl)*(.69+.35*wind);
  // Keep just the submerged fringe of the cloud on the water.
  radius*=mix(.72,1.087,load);
  w*=mix(.183,.946,curl)*(.338+.571*load)*(rail?1.73:1.);
  speed.z=9.81*life+up*cos(life*4.18)*2.67;
 }
 w*=smoothstep(-.58,.36,p.z-.56*z);
 vec4 pos=vp*vec4(p,1.);
 if(pos.w<.24||w<.0008){
  gl_Position=vec4(-2,-2,0,1);offset=vec2(0);ink=vec4(0);return;
 }
 speed.z-=9.81*life;
 vec4 tail=vp*vec4(speed*.0178,.0);
 vec2 axis=.5*size*(tail.xy-pos.xy*(tail.w/pos.w))/pos.w;
 float l=length(axis),r=focusPx/pos.w*radius;
 float a=sqrt(.57+r*r),b=sqrt(a*a+.326*l*l);
 axis=l<.0001?vec2(1,0):axis/l;
 float alpha=w*min(1.,(r*r+r*.39*l)/(a*b))*smoothstep(.23,.66,pos.w);
 float backed=pow(clamp(dot(normalize(p-eye),keyLight),.0,1.),4.);
 float lum=strength*(.52+.304*clamp(p.z*.713,0.,1.))*(.76+.31*wind);
 // Sun-facing droplets briefly clear the denser spindrift below.
 lum*=mix(.88,1.21,clamp(speed.z*.134+.33,.0,1.));
 vec3 fill=skyIrradiance*1.181+keyPower*(.77+1.34*backed);
 ink=vec4(fill*vec3(1.1,1.199,1.217)*lum,alpha);
 offset=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
 vec2 spread=axis*(b*offset.x)+vec2(-axis.y,axis.x)*(a*offset.y);
 // Convert radial extent to distance along the optical axis.
 chord=vec2(pos.w,max(.024,radius*pos.w/max(.1,length(p-eye))));
 if(rangeGate.z>.5){
  // Reject covered samples against the *front* of the parcel. The
  // pixel shader integrates through it up to the nearest real surface.
  float front=max(rangeGate.x,pos.w-chord.y);
  pos.z=pos.w*(2.*(1.-rangeGate.x/front)/(1.-rangeGate.y)-1.);
 }
 gl_Position=vec4(pos.xy+2.*pos.w*spread/size,pos.zw);
}
