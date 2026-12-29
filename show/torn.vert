varying vec3 raw,v,n;
varying vec4 c;
flat varying float alloy;
attribute vec4 tint;
attribute vec4 steel;
attribute vec2 code;
uniform float span;
uniform float tm;
uniform float part;
// Long wireless aerials run above the funnels. Keep the end nearest
// each mast anchored as the fracture releases the tension. The broken
// tails first sag and then stream outboard in the upward flow.
vec3 cable(vec3 x){
 if(x.z<47.7||tm<=29.03)return x;
 float r=clamp(1.-abs(x.x-28.)/(part<0.?111.1:62.2),0.,1.);
 if(r<=0.)return x;
 float arm=x.y<0.?-1.:1.;
 float wave=.077*x.y+.079*arm;
 float delay=tm-29.26-.62*(1.-r)-wave;
 float released=smoothstep(0.,1.62,delay);
 float slack=smoothstep(.16,4.62,delay);
 float drag=smoothstep(34.,56.,tm)*(1.-smoothstep(127.,149.,tm));
 float landed=smoothstep(131.,151.,tm);
 float wavelet=sin(14.*r-2.94*delay+wave)+.54*sin(22.*r-1.66*delay);
 float trail=sin(3.42*r+.018*x.y);
 float shape=r*sqrt(r);
 // Tip recoil decays at the trailing end. Shift occurs after the CPU
 // triangle split. Fragment clipping still uses the original plate x.
 vec3 deflect;
 deflect.x=part*(4.24*released+6.48*slack+6.08*drag)*shape;
 deflect.y=arm*released*(.42+r*.58)*(13.1*trail+3.3*r+7.64*drag*r+2.1*wavelet*(1.-landed));
 deflect.z=-(slack*30.7+released*1.11)*r+drag*(4.7*r+6.53*trail);
 deflect.z+=released*(1.-landed)*wavelet*r*1.31;
 return x+deflect*smoothstep(0.,.122,r);
}
vec3 weave(float dist,float luff,float heading,float sag,float wet,float phase,float shift){
 float d=dist*luff-phase;
 float yaw=heading+(.24+.26*clamp(dist*.58,0.,1.))*(1.-.26*wet)*sin(d)+.105*sin(1.61*d+.84*shift);
 float pitch=sag+.104*sin(.74*d+shift);
 return vec3(cos(yaw)*cos(pitch),sin(yaw)*cos(pitch),sin(pitch));
}
// Integrate the cloth's unit tangents. Hold the sewn edge against its
// pole. The fly twists into the relative current below the surface.
vec3 ensign(vec3 x,inout vec3 N){
 bool large=x.z<30.;
 float edge=large?133.798+.45*(x.z-18.038):(part>0.?95.86:-90.22)+.104*(x.z-(part>0.?58.37:58.56));
 float u=max(0.,x.x-edge);
 float wet=1.-smoothstep(-3.,.68,(modelMatrix*vec4(x,1.)).z);
 float time=min(131.,tm)+6.*(1.-exp(-max(0.,tm-131.)/6.));
 float shift=(x.z-(large?19.:59.))*.75+(large?1.47:part>0.?3.4:0.);
 float fold=sin(time*1.66+.43*shift),gust=sin(time*2.4+shift*.1);
 float heading=mix(.26+.41*modelMatrix[0].z+.16*fold,.17+.051*fold,wet);
 float sag=mix(-.21-.79*modelMatrix[0].z+.089*gust,.42*modelMatrix[2].z,wet);
 float phase=time*(large?5.4:6.2)+shift;
 float luff=large?1.79:2.29;
 vec3 low=weave(.1127016654*u,luff,heading,sag,wet,phase,shift);
 vec3 mid=weave(.5*u,luff,heading,sag,wet,phase,shift);
 vec3 high=weave(.8872983346*u,luff,heading,sag,wet,phase,shift);
 vec3 endDir=weave(u,luff,heading,sag,wet,phase,shift);
 N=normalize(vec3(-endDir.y,endDir.x,0.))*(N.y<0.?-1.:1.);
 return x+((low+high)*(5./18.)+mid*(8./18.)-vec3(1.,0.,0.))*u;
}
// Rigid turn of a spar about the heel. In the depth pass and the
// reflection pass the ship is drawn with exactly this same pose.
mat3 sway(float yaw,float cant){
 float x=cos(yaw),y=sin(yaw),a=cos(cant),b=sin(cant);
 return mat3(x,0.,-y, y*b,a,x*b, y*a,-b,x*a);
}
float loss(bool aft){
 float u=(tm-(aft?108.18:80.17))/(aft?6.67:8.02);
 float swing=smoothstep(.219,.97,u)*.65+.35*smoothstep(.57,1.,u);
 float late=max(0.,u-.83);
 return .118*smoothstep(-.85,.34,u)+.882*swing+.044*sin(19.7*late)*exp(-3.42*late);
}
vec3 rig(vec3 x,inout vec3 N){
 bool aft=part>0.;
 vec3 rest=x;
 if(steel.x==29.){
  x=ensign(x,N);
  if(rest.z<30.)return x;
 }else if(steel.x==87.)x=cable(x);
 else if(aft&&rest.x>34.1&&rest.x<35.88&&rest.z>49.){
  vec3 eye=vec3(35.17,2.73,51.25);
  float spin=smoothstep(29.52,36.,tm);
  mat3 axis=sway(spin*.56,spin*(1.29+.26*sin(tm*.78)*(1.-smoothstep(131.,149.,tm))));
  x=cable(eye)+axis*(rest-eye);
  N=axis*N;
  rest=eye;
 }
 if(tm<73.||rest.z<=20.5)return x;
 vec3 base=vec3((aft?226.156:40.076)-span,0.,21.8),d=rest-base;
 float offset=abs(d.x-.112*d.z);
 if(steel.x!=87.&&rest.z<=47.7&&
    !(d.z>0.&&((offset<1.08&&abs(rest.y)<1.18)||(d.z>1.84&&abs(d.x)<10.7&&abs(rest.y)<5.31))))return x;
 float k=loss(aft);
 if(k<=0.)return x;
 mat3 turn=sway((aft?1.378:1.3)*k,(aft?-.147:.103)*k);
 if(rest.z>=47.7&&(aft?d.x<2.89:d.x>4.13)&&
    (steel.x==87.||(aft&&d.x < -49.)||(rest.z>54.9&&rest.z<56.1&&d.x>9.5))){
  float reach=aft?-d.x:d.x;
  vec3 head=vec3(3.79,0.,33.93);
  float m=smoothstep(2.1,7.8,reach),freeTail=smoothstep(11.3,72.,reach);
  vec3 move=turn*head-head;
  vec3 tip=move*(1.-.89*freeTail)+vec3(1.65,rest.y<0.?-4.1:4.1,2.7)*(sin(3.14159265*freeTail)*k);
  return x+mix(turn*d-d,tip,m);
 }
 float weight=smoothstep(0.,2.46,d.z);
 if(steel.x==87.){
  float line=smoothstep(1.86,7.93,offset+abs(d.y));
  vec3 taper=vec3(.112*d.z,0.,d.z);
  float g=smoothstep(.83,8.,offset);
  float kick=smoothstep(0.,9.,d.z)*(1.-smoothstep(19.,32.,d.z))*k;
  return x+mix(turn*d-d,turn*taper-taper,g)*weight+vec3(2.24,d.y<0.?-2.71:2.71,1.73)*(line*kick);
 }
 N=normalize(mix(N,turn*N,weight));
 return mix(x,base+turn*(x-base),weight);
}
void main(){
 raw=position;
 #ifdef JOINERY
 vec3 N=normal;
 #else
 raw.x-=span;
 vec3 N=vec3(code,1.-abs(code.x)-abs(code.y));
 N.xy-=sign(N.xy)*max(-N.z,0.);
 #endif
 vec3 pt=raw;
 #ifndef JOINERY
 // Fair the short transverse chords under the raised brass lettering.
 // Apply the same displacement to the shell, trim and individual letters.
 float across=abs(raw.y);
 if(raw.x>128.25&&raw.z>5.3&&raw.z<16.04&&across<5.82){
  float chords=max(0.,across-.15)*.272727+max(0.,across-2.35)*.584416+max(0.,across-4.10)*.721805;
  float y2=across*across;
  float fit=smoothstep(128.25,130.44,raw.x)*(1.-smoothstep(5.1,5.82,across))
           *smoothstep(5.3,8.2,raw.z)*(1.-smoothstep(14.41,16.04,raw.z));
  pt.x+=(chords-y2*(.102+.00134*y2))*fit;
 }
 if(raw.z>20.5||steel.x==29.)pt=rig(pt,N);
 if(pt.y>.12&&pt.x< -36.&&pt.x> -127.&&pt.z<3.9&&pt.z> -9.35) {
  float d=depression(pt);
  if(d>.00001){
   vec3 x=vec3(.09,0.,0.),z=vec3(0.,0.,.09);
   vec2 slope=vec2(depression(pt+x)-depression(pt-x),depression(pt+z)-depression(pt-z))/.18;
   N=normalize(vec3(N.x+N.y*slope.x,N.y,N.z+N.y*slope.y));
   pt.y-=d;
  }
 }
 #endif
 n=normalize(mat3(modelMatrix)*N);
 c=tint;alloy=steel.x;
 v=(modelMatrix*vec4(pt,1.)).xyz;
 vec3 image=v;
 #ifdef REFRACT_KEEL
 image=apparent(v);
 #endif
 gl_Position=projectionMatrix*viewMatrix*vec4(image,1.);
}
