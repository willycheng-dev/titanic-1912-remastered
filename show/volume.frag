// Screen-space contact shadows and a world-space single scattering integral.
// This pass only runs on real depth. Quantities along the camera ray are metres.
in vec2 uv;
out vec4 frag;
uniform highp sampler2D plateDepth;
uniform highp sampler2DShadow town,salon;
uniform mat4 invCamera,wide,tight;
uniform vec3 cameraPos,sunDir;
uniform vec2 px;
uniform float focal,inside,afternoon;
uniform int shadows;
float jitter(vec2 p){
 return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));
}
vec3 unproject(vec2 st,float z){
 vec4 v=invCamera*vec4(st*2.-1.,z*2.-1.,1.);
 return v.xyz/max(.00001,v.w)-cameraPos;
}
vec3 place(vec2 st){return unproject(st,texture(plateDepth,st).r);}
vec3 closest(vec3 a,vec3 b){return dot(a,a)<dot(b,b)?a:b;}
float contact(vec3 pos,float dist,float seed){
 vec3 x=closest(place(uv+vec2(px.x,0.))-pos,pos-place(uv-vec2(px.x,0.)));
 vec3 y=closest(place(uv+vec2(0.,px.y))-pos,pos-place(uv-vec2(0.,px.y)));
 vec3 norm=cross(x,y);
 norm*=inversesqrt(max(1.e-19,dot(norm,norm)));
 float ao=0.;
 float radius=clamp(dist*.052,.037,.37);
 float scale=clamp(radius*focal/dist,3.,47.);
 vec2 d=vec2(cos(seed*6.283),sin(seed*6.283));
 for(int i=0;i<10;i++){
  d=mat2(-.73737,.67549,-.67549,-.73737)*d;
  float f=(float(i)+1.)*.1;
  vec3 v=place(uv+d*(1.25+scale*f*f)*px)-pos;
  float r2=dot(v,v)+.000001;
  float height=dot(norm,v)*inversesqrt(r2);
  ao+=max(.0,height-.121)*(1.-smoothstep(.03,1.,r2/(radius*radius)));
 }
 return min(.72,ao*.193)*(1.-smoothstep(7.6,31.,dist));
}
float lightAt(vec3 p){
 vec3 coord=(tight*vec4(p,1.)).xyz*.5+.5;
 float edge=max(abs(coord.x-.5),abs(coord.y-.5));
 if(shadows>1&&edge<.496)return textureLod(salon,coord-vec3(0.,0.,.00011),0.);
 coord=(wide*vec4(p,1.)).xyz*.5+.5;
 if(any(greaterThan(abs(coord-.5),vec3(.497))))return 1.;
 return textureLod(town,coord-vec3(0.,0.,.00014),0.);
}
// Find where the ray can actually receive sun from either porthole.
// This is the real-time counterpart of the two apertures in motes.inc.
// Integrate within each interval, then let the room shadows subtract the
// silhouette of the trim, the mullions, cloth and furniture.
float aperture(vec3 dir,float depth,float seed,float centre){
 vec3 slope=sunDir/sunDir.y;
 float h=13.439-cameraPos.y;
 vec2 o=cameraPos.xz+h*slope.xz-vec2(centre,13.968673);
 vec2 d=dir.xz-dir.y*slope.xz;
 float a=dot(d,d),b=dot(d,o),c=dot(o,o)-.494*.494;
 float t0=0.,t1=dir.y>.0001?min(depth,h/dir.y):depth;
 if(a>1.e-7){
  float q=b*b-a*c;
  if(q<=0.)return 0.;
  float root=sqrt(q);
  t0=max(t0,(-b-root)/a);
  t1=min(t1,(-b+root)/a);
 }else if(c>0.)return 0.;
 if(t1<=t0)return 0.;
 float delta=(t1-t0)/11.;
 float t=t0+(.09+.82*seed)*delta;
 float light=0.;
 for(int i=0;i<11;i++){
  vec3 p=cameraPos+dir*t;
  vec2 bevel=o+t*d;
  float soften=clamp((13.439-p.y)*.019,.014,.087);
  float iris=1.-smoothstep(.404-soften,.404+soften,length(bevel));
  light+=iris*lightAt(p);
  t+=delta;
 }
 return light*delta;
}
void main(){
 vec3 p=place(uv);
 float d=length(p);
 vec3 dir=p/max(d,.00001);
 float seed=jitter(gl_FragCoord.xy);
 float ao=d<31.?contact(p,d,seed):0.;
 float extinction=.0,ray=.0;
 float angle=max(.0,dot(sunDir,dir));
 float forward=angle*angle*angle*angle;
 if(inside>.5&&shadows>0){
  // Transmittance of the lantern and window light through room dust.
  // Sample a portion of each ray against both ship and bay shadow maps.
  float measure=min(d,15.4);
  vec3 location=abs(cameraPos-vec3(92.911,10.859,13.774));
  bool suite=sunDir.y>.31&&all(lessThan(location,vec3(2.879,2.609,1.416)));
  if(suite){
   float air=aperture(dir,measure,seed,91.951)+aperture(dir,measure,seed,94.091);
   ray=air*(.12+.31*forward);
  }else{
  const float count=18.;
  float stepSize=measure/count;
  vec3 inc=dir*stepSize;
  vec3 q=cameraPos+inc*(.06+.9*seed);
  float sum=0.,entry=0.;
  float past=max(0.,dot(dir,normalize(fanAxis)));
  float side=max(0.,dot(dir,normalize(sillAxis)));
  for(int k=0;k<18;++k){
   float vis=lightAt(q);
   // Only air between the decks contributes. Exclude distant open sky.
   float through=1.-smoothstep(13.1,15.7,abs(q.y));
   vec3 a=(q-vec3(97.456,0.,21.42))/vec3(3.2,4.1,6.08);
   float well=1.-smoothstep(.08,1.1,dot(a.xy,a.xy)+abs(a.z)*.6);
   sum+=through*(.85*vis+.42*well);
   if(fanlight){
    if(abs(q.y)<3.911)entry+=ellipseLight(q)*(.264+.711*past*past);
    if(q.y>8.531)entry+=sideLight(q)*(.204+.661*side*side);
   }
   q+=inc;
  }
  ray=stepSize*(sum*(.039+.105*forward)*(1.+1.08*afternoon)+.166*entry);
  }
  extinction=measure*.008;
 }else{
  extinction=smoothstep(12.,486.,d)*(.13+.18*forward);
  ray=extinction*(.33+1.26*forward);
 }
 frag=vec4(ray,extinction,ao,clamp(.092*log2(d+1.),0.,1.));
}
