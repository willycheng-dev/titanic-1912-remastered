attribute vec4 local;
uniform float take,lens,rootX,scaleCover;
uniform vec3 fwd,aft,prevBow,prevStern;
varying float age,grain,weight,phase;
varying vec3 tint;
const float BED=3800.;
const float TAU=6.2831853;
float gap(vec3 keel,float x){
 vec2 c=vec2(cos(keel.z),sin(keel.z));
 vec2 root=keel.xy+vec2(c.y,-c.x)*10.51;
 return max(0.,root.y+BED+(x-root.x)*c.y/max(.52,c.x));
}
void main(){
 float u=position.x,v=position.y,type=position.z;
 float h=local.x,k=local.y,g=local.z,r=local.w;
 vec3 p;
 float size,alpha;
 float theta=u*TAU;
 phase=5.71*v+1.63*h+g*.218;
 grain=float(type==1.);
 float elapsed=max(0.,take-238.936);
 if(type<1.5){
  // A crest rolls back on itself in the radial section of a torus.
  float dt=max(0.,elapsed-1.32*h*h);
  vec2 direction=vec2(cos(theta),sin(theta));
  float lobe=1.+.163*sin(3.*theta+.19*dt)+.17*cos(7.*theta-1.)+.086*sin(15.*theta-.36*dt);
  float impulse=1.-exp(-dt*2.1);
  float power=sqrt(dt+.033)-.181;
  float radius=(15.81*power+3.47*impulse)*lobe;
  float head=(7.43*power+4.14*impulse)*(1.-.37*smoothstep(2.73,12.,dt));
  float height,reach;
  age=dt;
  if(type==1.){
   // The heavier grains follow a short jet, outlive the spray for a
   // few seconds, and fall back into the suspended clay.
   reach=(13.+29.*v+6.*sin(theta*7.))*(1.-exp(-.77*dt));
   height=dt*(9.1+26.*g)*exp(-.87*dt);
   size=.08+.32*k*k*k*k;
   alpha=.79*smoothstep(.03,.27,dt)*(1.-smoothstep(1.2,5.8,dt));
  } else {
   float spin=(2.41+.71*r)*sqrt(dt+.09)+v*TAU;
   float crest=smoothstep(.12,.34,k);
   float rad=radius*mix(.27+.66*k,.902+.126*g,crest);
   reach=max(0.,rad+.41*head*sin(spin)*g+2.8*cos(theta*33.));
   height=head*mix(.11+.33*g,.55+.34*cos(spin)*g+.33*r,crest)*(.46+.41*lobe+.16*sin(theta*9.+.37*dt));
   size=(4.71+6.29*power)*(.66+.53*g);
   alpha=.31*smoothstep(.0,.37,dt)*(1.-smoothstep(6.81,14.78,dt))*(.41+.66*k);
  }
  p=vec3(rootX-.9*impulse+.78*dt,1.17*sin(.36*dt),-BED+.44+height);
  p.xy+=reach*direction*vec2(.85,1.);
 } else {
  // The moving pressure front is governed by local clearance and
  // descent speed, independent of camera orientation and frame rate.
  bool bow=type<2.5;
  float x=bow?mix(-247.,-118.,u):mix(-103.,26.,u);
  float range=bow?sqrt(u):u;
  float origin=bow?243.34+7.15*range:251.49+2.32*range;
  float dt=max(0.,take-origin-.93*v);
  float height=gap(bow?fwd:aft,x);
  float closing=clamp((gap(bow?prevBow:prevStern,x)-height)/2.81,0.,1.);
  float load=smoothstep(0.,.56,dt)*(1.-smoothstep(6.31,15.8,dt))*(1.-smoothstep(1.2,16.2,height));
  float side=k<.5?-1.:1.;
  float column=(2.18+8.84*sqrt(load)+3.87*closing)*(bow?1.:.78);
  float beam=(bow?mix(3.45,14.23,smoothstep(.0,.31,u)):mix(14.23,4.,smoothstep(.68,1.,u)));
  float edge=beam*.72+7.89*sqrt(dt)+3.8*sin(.15*x+side+.31*dt)+1.98*sin(.101*x+1.13*side);
  float spin=6.*g+.71*dt;
  float along=x+.71*dt+(h-.5)*8.11;
  float across=side*(edge*(.21+.78*sqrt(r))+column*.29*sin(spin));
  float high=column*(.13+.52*r+.42*g*cos(spin));
  p=vec3(along,across,-BED+.71+max(0.,high));
  age=dt;
  size=(5.38+.77*column+2.08*sqrt(dt))*(.66+.68*v);
  alpha=.246*load*(.72+.48*h);
 }
 vec4 clip=projectionMatrix*viewMatrix*vec4(p,1.);
 float wide=size*lens/max(1.,clip.w);
 float sizePx=clamp(wide,1.33,147.);
 float optical=clamp(wide/sizePx,.0,1.);
 float face=smoothstep(2.1,32.,clip.w)*(1.-smoothstep(488.,908.,clip.w));
 float decay=exp(-max(0.,clip.w-107.)*.0024);
 float beam=shadowAt(p,vec3(0.,0.,1.),3.11);
 float ridge= .51+.23*k+.42*smoothstep(.7,17.8,p.z+BED);
 float phosphor=(.31+.69*beam)*ridge*(.74+.29*cos(.14*p.x+.36*p.y-.43*age))*decay;
 tint=vec3(.003,.009,.013)+vec3(.054,.116,.153)*phosphor*(.67+.47*g+.5*grain);
 weight=alpha*scaleCover*optical*face;
 gl_PointSize=sizePx;
 gl_Position=weight>.00015?clip:vec4(4.,4.,4.,1.);
}
